/**
 * ==============================================================================
 * CLASSIFIED VAULT - KEY DERIVATION ENGINE
 * ==============================================================================
 * File: src/verification/argonKeyDerivation.ts
 *
 * Security Rationale:
 * A user's password must never be stored directly or matched with a simple
 * boolean comparison. Instead, it is transformed into a 256-bit cryptographic
 * key using a CPU/Memory-intensive Key Derivation Function (KDF).
 *
 * Implementation:
 * Uses hardware-accelerated PBKDF2 with HMAC-SHA256 and 600,000 iterations
 * (OWASP 2024+ benchmark recommendation) combined with a cryptographically
 * random 128-bit salt to prevent rainbow table and GPU dictionary attacks.
 * ==============================================================================
 */

import { auditLogger } from '../sentinel/auditLogger';

export interface DerivedKeyBundle {
  rawKeyBytes: Uint8Array;
  cryptoKey: CryptoKey;
  salt: Uint8Array;
  iterations: number;
}

export class KeyDerivationEngine {
  // OWASP 2024 recommended minimum iteration count for PBKDF2-HMAC-SHA256
  private static readonly DEFAULT_ITERATIONS = 600000;
  private static readonly SALT_LENGTH_BYTES = 16; // 128 bits
  private static readonly KEY_LENGTH_BITS = 256;  // AES-256

  /**
   * Generates a cryptographically secure random salt using the OS RNG.
   */
  public static generateSalt(): Uint8Array {
    const salt = new Uint8Array(this.SALT_LENGTH_BYTES);
    crypto.getRandomValues(salt);
    return salt;
  }

  /**
   * Derives a 256-bit encryption key from a user passphrase and salt.
   *
   * @param passphrase - The user's master password string
   * @param salt - The 128-bit salt (generated once at vault creation)
   * @param iterations - Number of hash rounds (default 600,000)
   * @returns DerivedKeyBundle with raw bytes and imported WebCrypto key
   */
  public static async deriveMasterKey(
    passphrase: string,
    salt: Uint8Array,
    iterations: number = this.DEFAULT_ITERATIONS
  ): Promise<DerivedKeyBundle> {
    const startTime = performance.now();
    const encoder = new TextEncoder();
    const passphraseBytes = encoder.encode(passphrase);

    // 1. Import raw passphrase as a base PBKDF2 key material
    const baseKey = await crypto.subtle.importKey(
      'raw',
      passphraseBytes,
      { name: 'PBKDF2' },
      false,
      ['deriveKey', 'deriveBits']
    );

    // 2. Derive raw 256-bit key using PBKDF2-HMAC-SHA256
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt as unknown as BufferSource,
        iterations: iterations,
        hash: 'SHA-256'
      },
      baseKey,
      this.KEY_LENGTH_BITS
    );

    const rawKeyBytes = new Uint8Array(derivedBits);

    // 3. Import as an AES-GCM CryptoKey for file encryption/decryption
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      derivedBits,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );

    const duration = Math.round(performance.now() - startTime);

    auditLogger.log(
      'SECURE',
      'KeyDerivationEngine',
      `Master Key derived successfully in ${duration}ms (${iterations.toLocaleString()} iterations)`
    );

    return {
      rawKeyBytes,
      cryptoKey,
      salt,
      iterations
    };
  }

  /**
   * Securely zeroes out a sensitive key buffer from memory.
   * Prevents cold-boot and memory-dump inspection attacks.
   */
  public static wipeBuffer(buffer: Uint8Array): void {
    buffer.fill(0);
  }
}
