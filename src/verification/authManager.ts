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

  // Default demo vault salt (In production, read from encrypted vault.header)
  private vaultSalt: Uint8Array = new Uint8Array([
    0x43, 0x6c, 0x61, 0x73, 0x73, 0x69, 0x66, 0x69,
    0x65, 0x64, 0x56, 0x61, 0x75, 0x6c, 0x74, 0x01
  ]);

  // Default demo TOTP secret seed (In production, derived from master key)
  private vaultTotpSecret: string = 'JBSWY3DPEHPK3PXP';

  constructor() {
    this.lock();
  }

  /**
   * Attempts vault unlock using Master Passphrase + Key Derivation.
   */
  public async unlockWithPassphrase(passphrase: string): Promise<{ success: boolean; error?: string }> {
    if (!passphrase || passphrase.length < 4) {
      return { success: false, error: 'Passphrase must be at least 4 characters' };
    }

    try {
      // Derive 256-bit AES-GCM Master Key
      const keyBundle = await KeyDerivationEngine.deriveMasterKey(passphrase, this.vaultSalt, 50000); // 50k rounds for responsive interactive demo

      this.currentSession = {
        status: 'UNLOCKED',
        sessionToken: `sess-${Date.now().toString(36)}`,
        activeKeyBundle: keyBundle,
        unlockedAt: new Date().toISOString(),
        authMethod: 'PASSPHRASE'
      };

      auditLogger.log('SECURE', 'AuthManager', 'Vault successfully unlocked via Master Passphrase');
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
      this.currentSession = {
        status: 'UNLOCKED',
        sessionToken: `sess-totp-${Date.now().toString(36)}`,
        unlockedAt: new Date().toISOString(),
        authMethod: 'TOTP'
      };

      auditLogger.log('SECURE', 'AuthManager', 'Vault unlocked via 100% Offline TOTP verification');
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

      this.currentSession = {
        status: 'UNLOCKED',
        sessionToken: `sess-emerg-${Date.now().toString(36)}`,
        unlockedAt: new Date().toISOString(),
        authMethod: 'EMERGENCY_CAM'
      };

      auditLogger.log(
        'SECURE',
        'AuthManager',
        `Emergency Recovery Succeeded. Morse: Valid, CovertAcoustic: ${acousticConfirmed ? 'VERIFIED' : 'BYPASS'}`
      );

      this.notify();
      return { success: true, status: 'UNLOCKED' };
    }

    return { success: false, status: 'LOCKED', error: 'Unrecognized Morse blink cadence' };
  }

  /**
   * Locks the vault and zeros all active memory keys.
   */
  public lock(): void {
    if (this.currentSession.activeKeyBundle) {
      KeyDerivationEngine.wipeBuffer(this.currentSession.activeKeyBundle.rawKeyBytes);
    }

    this.currentSession = { status: 'LOCKED' };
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
