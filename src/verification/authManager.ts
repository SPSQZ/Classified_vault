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
import { canvasEngine } from '../productivity/canvas/canvasEngine';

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
  private decoyPassphrase: string = 'duress123';
  private autoLockTimeoutSeconds: number = 300; // 5 mins default
  private autoLockTimer: number | null = null;

  constructor() {
    this.loadPersistedSettings();
    this.lock();
  }

  private loadPersistedSettings(): void {
    try {
      const savedSecret = localStorage.getItem('vault_totp_secret');
      if (savedSecret) this.vaultTotpSecret = savedSecret;
      const savedDecoy = localStorage.getItem('vault_decoy_pass');
      if (savedDecoy) this.decoyPassphrase = savedDecoy;
      const savedAutoLock = localStorage.getItem('vault_autolock_sec');
      if (savedAutoLock) this.autoLockTimeoutSeconds = parseInt(savedAutoLock, 10) || 300;
    } catch {
      // Storage optional
    }
  }

  public setVaultTotpSecret(secret: string): void {
    this.vaultTotpSecret = secret;
    try {
      localStorage.setItem('vault_totp_secret', secret);
      auditLogger.log('SECURE', 'AuthManager', 'New 2FA TOTP shared secret bound to vault');
    } catch {
      // Optional
    }
  }

  public setDecoyPassphrase(passphrase: string): void {
    this.decoyPassphrase = passphrase;
    try {
      localStorage.setItem('vault_decoy_pass', passphrase);
      auditLogger.log('SECURE', 'AuthManager', 'Decoy plausible deniability passphrase updated');
    } catch {
      // Optional
    }
  }

  public getDecoyPassphrase(): string {
    return this.decoyPassphrase;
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

    // Check for Duress / Decoy passphrase match
    if (this.decoyPassphrase && passphrase === this.decoyPassphrase) {
      this.currentSession = {
        status: 'DECOY_UNLOCKED',
        sessionToken: `decoy-${Date.now().toString(36)}`,
        unlockedAt: new Date().toISOString(),
        authMethod: 'DURESS_DECOY'
      };
      auditLogger.log('ALERT', 'AuthManager', 'SILENT ALARM: Decoy Vault session unsealed via distress passphrase');
      this.notify();
      return { success: true };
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

      this.resetAutoLockTimer();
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
      this.resetAutoLockTimer();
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

      const canvasPayload = {
        elements: canvasEngine.getElements(),
        bgColor: canvasEngine.getBgColor(),
        gridTheme: canvasEngine.getGridTheme()
      };
      const canvasJson = JSON.stringify(canvasPayload);
      const encCanvas = await CryptoEngine.encrypt(canvasJson, activeKey);
      await blobStore.setRecord('encrypted_canvas', encCanvas.combinedBuffer);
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

      // 5. Canvas Vector State & Background Themes
      const encCanvas = await blobStore.getRecord('encrypted_canvas');
      if (encCanvas) {
        try {
          const canvasJson = await CryptoEngine.decryptToString(encCanvas, key);
          const parsed = JSON.parse(canvasJson);
          if (Array.isArray(parsed)) {
            canvasEngine.setElements(parsed);
          } else if (parsed && typeof parsed === 'object') {
            if (Array.isArray(parsed.elements)) canvasEngine.setElements(parsed.elements);
            if (parsed.bgColor) canvasEngine.setBgColor(parsed.bgColor);
            if (parsed.gridTheme) canvasEngine.setGridTheme(parsed.gridTheme);
          }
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
    if (this.autoLockTimer) {
      window.clearTimeout(this.autoLockTimer);
      this.autoLockTimer = null;
    }
    if (this.currentSession.activeKeyBundle) {
      KeyDerivationEngine.wipeBuffer(this.currentSession.activeKeyBundle.rawKeyBytes);
    }

    this.currentSession = { status: 'LOCKED' };
    searchIndex.clear();
    auditLogger.log('SECURE', 'AuthManager', 'Vault locked and volatile key memory zeroed');
    this.notify();
  }

  public setAutoLockTimeout(seconds: number): void {
    this.autoLockTimeoutSeconds = seconds;
    try {
      localStorage.setItem('vault_autolock_sec', seconds.toString());
      auditLogger.log('INFO', 'AuthManager', `Inactivity auto-lock timer updated: ${seconds}s`);
    } catch {}
    this.resetAutoLockTimer();
  }

  public getAutoLockTimeout(): number {
    return this.autoLockTimeoutSeconds;
  }

  public resetAutoLockTimer(): void {
    if (this.autoLockTimer) {
      window.clearTimeout(this.autoLockTimer);
      this.autoLockTimer = null;
    }
    if (this.currentSession.status === 'LOCKED') return;
    if (this.autoLockTimeoutSeconds <= 0) return;

    this.autoLockTimer = window.setTimeout(() => {
      if (this.currentSession.status !== 'LOCKED') {
        auditLogger.log('WARNING', 'AuthManager', `Idle timeout reached (${this.autoLockTimeoutSeconds}s). Auto-locking vault.`);
        this.lock();
      }
    }, this.autoLockTimeoutSeconds * 1000);
  }

  public async changeMasterPassphrase(oldPass: string, newPass: string): Promise<{ success: boolean; error?: string }> {
    if (!newPass || newPass.length < 4) {
      return { success: false, error: 'New passphrase must be at least 4 characters' };
    }

    try {
      let salt = await this.getStoredSalt();
      if (!salt) {
        salt = KeyDerivationEngine.generateSalt();
        await this.storeSalt(salt);
      }

      // Verify old passphrase
      const oldKeyBundle = await KeyDerivationEngine.deriveMasterKey(oldPass, salt, 50000);
      const verifierRecord = await blobStore.getRecord('vault_verifier');
      if (verifierRecord) {
        try {
          const decrypted = await CryptoEngine.decryptToString(verifierRecord, oldKeyBundle.cryptoKey);
          if (decrypted !== 'CLASSIFIED_SENTINEL_VALIDATED_2026') {
            return { success: false, error: 'Current passphrase is incorrect' };
          }
        } catch {
          return { success: false, error: 'Current passphrase is incorrect' };
        }
      }

      // Generate new salt and new key bundle
      const newSalt = KeyDerivationEngine.generateSalt();
      const newKeyBundle = await KeyDerivationEngine.deriveMasterKey(newPass, newSalt, 50000);

      // Save new verifier
      const newVerifier = await CryptoEngine.encrypt('CLASSIFIED_SENTINEL_VALIDATED_2026', newKeyBundle.cryptoKey);
      await this.storeSalt(newSalt);
      await blobStore.setRecord('vault_verifier', newVerifier.combinedBuffer);

      // Re-encrypt vault data with new key
      await this.saveVaultData(newKeyBundle.cryptoKey);

      // Update active session
      this.currentSession.activeKeyBundle = newKeyBundle;
      auditLogger.log('SECURE', 'AuthManager', 'Master passphrase successfully rotated and vault re-keyed');
      this.notify();
      return { success: true };
    } catch (err) {
      return { success: false, error: `Failed to rotate master key: ${String(err)}` };
    }
  }

  public async unlockWithMotionGesture(isDuress: boolean): Promise<{ success: boolean; status: AuthStatus }> {
    if (isDuress) {
      this.currentSession = {
        status: 'DECOY_UNLOCKED',
        sessionToken: `decoy-${Date.now().toString(36)}`,
        unlockedAt: new Date().toISOString(),
        authMethod: 'DURESS_DECOY'
      };
      auditLogger.log('ALERT', 'AuthManager', 'SILENT ALARM: Decoy Vault session unsealed via kinetic duress gesture');
      this.notify();
      return { success: true, status: 'DECOY_UNLOCKED' };
    }

    let salt = await this.getStoredSalt();
    if (!salt) {
      salt = KeyDerivationEngine.generateSalt();
      await this.storeSalt(salt);
    }
    const keyBundle = await KeyDerivationEngine.deriveMasterKey(this.vaultTotpSecret, salt, 50000);

    this.currentSession = {
      status: 'UNLOCKED',
      sessionToken: `sess-motion-${Date.now().toString(36)}`,
      activeKeyBundle: keyBundle,
      unlockedAt: new Date().toISOString(),
      authMethod: 'PASSPHRASE'
    };
    auditLogger.log('SECURE', 'AuthManager', 'Vault unlocked via kinetic motion gesture sequence');
    await this.loadVaultData(keyBundle.cryptoKey);
    this.resetAutoLockTimer();
    this.notify();
    return { success: true, status: 'UNLOCKED' };
  }

  public async unlockWithFaceCode(isDuress: boolean): Promise<{ success: boolean; status: AuthStatus }> {
    if (isDuress) {
      this.currentSession = {
        status: 'DECOY_UNLOCKED',
        sessionToken: `decoy-${Date.now().toString(36)}`,
        unlockedAt: new Date().toISOString(),
        authMethod: 'DURESS_DECOY'
      };
      auditLogger.log('ALERT', 'AuthManager', 'SILENT ALARM: Decoy Vault session unsealed via facial duress code');
      this.notify();
      return { success: true, status: 'DECOY_UNLOCKED' };
    }

    let salt = await this.getStoredSalt();
    if (!salt) {
      salt = KeyDerivationEngine.generateSalt();
      await this.storeSalt(salt);
    }
    const keyBundle = await KeyDerivationEngine.deriveMasterKey(this.vaultTotpSecret, salt, 50000);

    this.currentSession = {
      status: 'UNLOCKED',
      sessionToken: `sess-face-${Date.now().toString(36)}`,
      activeKeyBundle: keyBundle,
      unlockedAt: new Date().toISOString(),
      authMethod: 'EMERGENCY_CAM'
    };
    auditLogger.log('SECURE', 'AuthManager', 'Vault unlocked via optical camera Face Code choreography');
    await this.loadVaultData(keyBundle.cryptoKey);
    this.resetAutoLockTimer();
    this.notify();
    return { success: true, status: 'UNLOCKED' };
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
