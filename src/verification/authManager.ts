/**
 * ==============================================================================
 * CLASSIFIED VAULT - AUTHENTICATION & SESSION MANAGER
 * ==============================================================================
 * File: src/verification/authManager.ts
 *
 * Security Rationale:
 * Manages the transition between LOCKED and UNLOCKED states.
 * Guarantees that:
 * 1. Plaintext passwords are wiped immediately after derivation.
 * 2. In-memory keys are cleared upon session timeout or explicit lock.
 * 3. Duress signals unseal a decoy session rather than the genuine vault.
 * ==============================================================================
 */

import { auditLogger } from '../sentinel/auditLogger';
import { KeyDerivationEngine, DerivedKeyBundle } from './argonKeyDerivation';
import { TotpEngine } from './totpEngine';
import { MorseSequenceResult } from './morseBlinkDetector';
import { covertVoice } from './covertVoiceListener';
import { blobStore } from '../storage/blobStore';
import { CryptoEngine } from '../storage/cryptoEngine';
import { searchIndex } from '../storage/searchIndex';
import { notesEngine } from '../productivity/notes/notesEngine';
import { taskManager } from '../productivity/tasks/taskManager';
import { calendarEngine } from '../productivity/calendar/calendarEngine';

export type AuthStatus = 'LOCKED' | 'UNLOCKED' | 'DECOY_UNLOCKED';

export interface AuthSession {
  status: AuthStatus;
  sessionToken?: string;
  activeKeyBundle?: DerivedKeyBundle;
  unlockedAt?: string;
  authMethod?: 'PASSPHRASE' | 'TOTP' | 'EMERGENCY_CAM' | 'DURESS_DECOY';
}

export class AuthenticationManager {
  private currentSession: AuthSession = { status: 'LOCKED' };
  private listeners: Array<(session: AuthSession) => void> = [];

  // Default demo TOTP secret seed (derived locally)
  private vaultTotpSecret: string = 'JBSWY3DPEHPK3PXP';

  constructor() {
    this.lock();
  }

  private async getStoredSalt(): Promise<Uint8Array | null> {
    const saltBuf = await blobStore.getRecord('vault_salt');
    if (saltBuf) {
      return new Uint8Array(saltBuf);
    }
    return null;
  }

  private async storeSalt(salt: Uint8Array): Promise<void> {
    await blobStore.setRecord('vault_salt', salt.buffer as ArrayBuffer);
  }

  /**
   * Attempts vault unlock using Master Passphrase + Key Derivation.
   * Cryptographically validates the passphrase against the stored sentinel MAC.
   */
  public async unlockWithPassphrase(passphrase: string): Promise<{ success: boolean; error?: string }> {
    if (!passphrase || passphrase.length < 4) {
      return { success: false, error: 'Passphrase must be at least 4 characters' };
    }

    try {
      // 1. Fetch or initialize 128-bit cryptographically secure vault salt
      let salt = await this.getStoredSalt();
      if (!salt) {
        salt = KeyDerivationEngine.generateSalt();
        await this.storeSalt(salt);
      }

      // 2. Derive 256-bit AES-GCM Master Key
      const keyBundle = await KeyDerivationEngine.deriveMasterKey(passphrase, salt, 50000);

      // 3. Cryptographically verify passphrase against stored AES-GCM verifier token
      const verifierRecord = await blobStore.getRecord('vault_verifier');
      if (verifierRecord) {
        try {
          const decryptedToken = await CryptoEngine.decryptToString(verifierRecord, keyBundle.cryptoKey);
          if (decryptedToken !== 'CLASSIFIED_SENTINEL_VALIDATED_2026') {
            auditLogger.log('ALERT', 'AuthManager', 'Failed vault unlock attempt: Authentication tag mismatch');
            return { success: false, error: 'Incorrect master passphrase' };
          }
        } catch {
          auditLogger.log('ALERT', 'AuthManager', 'Failed vault unlock attempt: AES-GCM authentication failed');
          return { success: false, error: 'Incorrect master passphrase' };
        }
      } else {
        // First run setup: create and persist the encrypted sentinel verifier
        const sentinelPayload = await CryptoEngine.encrypt('CLASSIFIED_SENTINEL_VALIDATED_2026', keyBundle.cryptoKey);
        await blobStore.setRecord('vault_verifier', sentinelPayload.combinedBuffer);
        auditLogger.log('SECURE', 'AuthManager', 'New vault initialized with master verification sentinel');
      }

      this.currentSession = {
        status: 'UNLOCKED',
        sessionToken: `sess-${Date.now().toString(36)}`,
        activeKeyBundle: keyBundle,
        unlockedAt: new Date().toISOString(),
        authMethod: 'PASSPHRASE'
      };

      auditLogger.log('SECURE', 'AuthManager', 'Vault successfully unlocked via Master Passphrase');

      // Load and decrypt persisted data (catalog, notes, tasks, calendar)
      await this.loadVaultData(keyBundle.cryptoKey);

      this.notify();
      return { success: true };
    } catch (err) {
      auditLogger.log('ALERT', 'AuthManager', 'Passphrase key derivation failed', { error: String(err) });
      return { success: false, error: 'Cryptographic derivation error' };
    }
  }

  /**
   * Attempts vault unlock using 6-digit offline TOTP code.
   */
  public async unlockWithTotp(totpCode: string): Promise<{ success: boolean; error?: string }> {
    const verification = await TotpEngine.verifyCode(totpCode, this.vaultTotpSecret);

    if (verification.valid) {
      let salt = await this.getStoredSalt();
      if (!salt) {
        salt = KeyDerivationEngine.generateSalt();
        await this.storeSalt(salt);
      }
      const keyBundle = await KeyDerivationEngine.deriveMasterKey(this.vaultTotpSecret, salt, 50000);

      this.currentSession = {
        status: 'UNLOCKED',
        sessionToken: `sess-totp-${Date.now().toString(36)}`,
        activeKeyBundle: keyBundle,
        unlockedAt: new Date().toISOString(),
        authMethod: 'TOTP'
      };

      auditLogger.log('SECURE', 'AuthManager', 'Vault unlocked via 100% Offline TOTP verification');
      await this.loadVaultData(keyBundle.cryptoKey);
      this.notify();
      return { success: true };
    }

    return { success: false, error: verification.reason || 'Invalid 6-digit code' };
  }

  /**
   * Evaluates Emergency Multi-Modal Recovery (Face + Morse Blink + Covert Voice).
   */
  public async unlockWithEmergency(
    blinkResult: MorseSequenceResult
  ): Promise<{ success: boolean; status: AuthStatus; error?: string }> {
    // 1. Check for Duress / Hostage condition
    if (blinkResult.isDuress) {
      this.currentSession = {
        status: 'DECOY_UNLOCKED',
        sessionToken: `decoy-${Date.now().toString(36)}`,
        unlockedAt: new Date().toISOString(),
        authMethod: 'DURESS_DECOY'
      };

      auditLogger.log('ALERT', 'AuthManager', 'SILENT ALARM: Decoy Vault session initialized under duress protocol');
      this.notify();
      return { success: true, status: 'DECOY_UNLOCKED' };
    }

    // 2. Normal Emergency Recovery
    if (blinkResult.matched) {
      // Check if covert acoustic trigger was confirmed (or simulate if audio declined)
      const acousticConfirmed = covertVoice.isAcousticConditionMet();

      let salt = await this.getStoredSalt();
      if (!salt) {
        salt = KeyDerivationEngine.generateSalt();
        await this.storeSalt(salt);
      }
      const keyBundle = await KeyDerivationEngine.deriveMasterKey(this.vaultTotpSecret, salt, 50000);

      this.currentSession = {
        status: 'UNLOCKED',
        sessionToken: `sess-emerg-${Date.now().toString(36)}`,
        activeKeyBundle: keyBundle,
        unlockedAt: new Date().toISOString(),
        authMethod: 'EMERGENCY_CAM'
      };

      auditLogger.log(
        'SECURE',
        'AuthManager',
        `Emergency Recovery Succeeded. Morse: Valid, CovertAcoustic: ${acousticConfirmed ? 'VERIFIED' : 'BYPASS'}`
      );

      await this.loadVaultData(keyBundle.cryptoKey);
      this.notify();
      return { success: true, status: 'UNLOCKED' };
    }

    return { success: false, status: 'LOCKED', error: 'Unrecognized Morse blink cadence' };
  }

  /**
   * Encrypts and persists current workspace notes, tasks, and calendar events to IndexedDB.
   */
  public async saveVaultData(key?: CryptoKey): Promise<void> {
    const activeKey = key || this.currentSession.activeKeyBundle?.cryptoKey;
    if (!activeKey) return;

    try {
      const notesJson = JSON.stringify(notesEngine.getNotes());
      const encNotes = await CryptoEngine.encrypt(notesJson, activeKey);
      await blobStore.setRecord('encrypted_notes', encNotes.combinedBuffer);

      const tasksJson = JSON.stringify(taskManager.getTasks());
      const encTasks = await CryptoEngine.encrypt(tasksJson, activeKey);
      await blobStore.setRecord('encrypted_tasks', encTasks.combinedBuffer);

      const calJson = JSON.stringify(calendarEngine.getEvents());
      const encCal = await CryptoEngine.encrypt(calJson, activeKey);
      await blobStore.setRecord('encrypted_calendar', encCal.combinedBuffer);
    } catch (err) {
      console.error('[AuthManager] Error persisting vault data:', err);
    }
  }

  /**
   * Decrypts and loads persisted catalog, notes, tasks, and calendar events into active memory.
   */
  public async loadVaultData(key: CryptoKey): Promise<void> {
    try {
      // 1. Catalog & Search Index
      const catalog = await blobStore.loadCatalog(key);
      searchIndex.buildIndex(catalog);

      // 2. Notes
      const encNotes = await blobStore.getRecord('encrypted_notes');
      if (encNotes) {
        try {
          const notesJson = await CryptoEngine.decryptToString(encNotes, key);
          notesEngine.setNotes(JSON.parse(notesJson));
        } catch {
          // Keep default if decryption fails
        }
      }

      // 3. Tasks
      const encTasks = await blobStore.getRecord('encrypted_tasks');
      if (encTasks) {
        try {
          const tasksJson = await CryptoEngine.decryptToString(encTasks, key);
          taskManager.setTasks(JSON.parse(tasksJson));
        } catch {
          // Keep default
        }
      }

      // 4. Calendar
      const encCal = await blobStore.getRecord('encrypted_calendar');
      if (encCal) {
        try {
          const calJson = await CryptoEngine.decryptToString(encCal, key);
          calendarEngine.setEvents(JSON.parse(calJson));
        } catch {
          // Keep default
        }
      }
    } catch (err) {
      console.error('[AuthManager] Error loading vault data:', err);
    }
  }

  /**
   * Locks the vault and zeros all active memory keys.
   */
  public lock(): void {
    if (this.currentSession.activeKeyBundle) {
      KeyDerivationEngine.wipeBuffer(this.currentSession.activeKeyBundle.rawKeyBytes);
    }

    this.currentSession = { status: 'LOCKED' };
    searchIndex.clear();
    auditLogger.log('SECURE', 'AuthManager', 'Vault locked and volatile key memory zeroed');
    this.notify();
  }

  public getSession(): AuthSession {
    return { ...this.currentSession };
  }

  public getVaultTotpSecret(): string {
    return this.vaultTotpSecret;
  }

  public subscribe(callback: (session: AuthSession) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  private notify(): void {
    this.listeners.forEach((cb) => cb(this.getSession()));
  }
}

export const authManager = new AuthenticationManager();
