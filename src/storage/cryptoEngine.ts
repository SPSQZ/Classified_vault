/**
 * ==============================================================================
 * CLASSIFIED VAULT - CRYPTOGRAPHIC ENGINE (AES-256-GCM AEAD)
 * ==============================================================================
 * File: src/storage/cryptoEngine.ts
 *
 * Security Rationale:
 * Guarantees both Confidentiality and Authenticated Integrity (AEAD).
 * If malware, ransomware, or an attacker flips even a single bit of an encrypted
 * file on disk, AES-GCM verification fails immediately, aborting decryption
 * rather than loading corrupted or malicious payload.
 *
 * Technical Specifications:
 * - Cipher: AES-256-GCM (Galois/Counter Mode)
 * - Initialization Vector (IV): Unique 96-bit (12 bytes) cryptographically random per chunk
 * - Authentication Tag: 128-bit integrity tag
 * - Data Layout: [IV (12 bytes) | Encrypted Ciphertext + Auth Tag (N bytes)]
 * ==============================================================================
 */

import { auditLogger } from '../sentinel/auditLogger';

export interface EncryptedPayload {
  combinedBuffer: ArrayBuffer; // [12-byte IV | Ciphertext + Tag]
  iv: Uint8Array;
  byteLength: number;
}

export class CryptoEngine {
  private static readonly IV_LENGTH_BYTES = 12; // 96 bits recommended for AES-GCM
  private static readonly TAG_LENGTH_BITS = 128; // Standard 128-bit authentication tag

  /**
   * Encrypts plaintext data using AES-256-GCM with a fresh random IV.
   *
   * @param plaintext - The raw binary data or string to encrypt
   * @param key - The 256-bit AES-GCM CryptoKey derived from Master Passphrase
   * @param associatedData - Optional metadata to cryptographically bind to the tag
   */
  public static async encrypt(
    plaintext: ArrayBuffer | Uint8Array | string,
    key: CryptoKey,
    associatedData?: Uint8Array
  ): Promise<EncryptedPayload> {
    // 1. Generate unique 96-bit random IV
    const iv = new Uint8Array(this.IV_LENGTH_BYTES);
    crypto.getRandomValues(iv);

    // 2. Prepare plaintext buffer
    let dataBuffer: ArrayBuffer;
    if (typeof plaintext === 'string') {
      dataBuffer = new TextEncoder().encode(plaintext).buffer;
    } else if (plaintext instanceof Uint8Array) {
      dataBuffer = plaintext.buffer as ArrayBuffer;
    } else {
      dataBuffer = plaintext;
    }

    // 3. Encrypt via native WebCrypto AES-GCM
    const aesParams: AesGcmParams = {
      name: 'AES-GCM',
      iv: iv,
      tagLength: this.TAG_LENGTH_BITS
    };
    if (associatedData) {
      aesParams.additionalData = associatedData as unknown as BufferSource;
    }

    const ciphertextBuffer = await crypto.subtle.encrypt(
      aesParams,
      key,
      dataBuffer
    );

    // 4. Combine: [IV (12 bytes) | Ciphertext + Tag]
    const combined = new Uint8Array(iv.length + ciphertextBuffer.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(ciphertextBuffer), iv.length);

    return {
      combinedBuffer: combined.buffer,
      iv,
      byteLength: combined.byteLength
    };
  }

  /**
   * Decrypts an AES-256-GCM encrypted payload and verifies its 128-bit authentication tag.
   * Throws an error if any byte was tampered with on disk.
   *
   * @param encryptedData - Combined [12-byte IV | Ciphertext + Tag] buffer
   * @param key - The 256-bit AES-GCM CryptoKey
   * @param associatedData - Optional bound metadata
   */
  public static async decrypt(
    encryptedData: ArrayBuffer | Uint8Array,
    key: CryptoKey,
    associatedData?: Uint8Array
  ): Promise<ArrayBuffer> {
    const rawBytes = encryptedData instanceof Uint8Array ? encryptedData : new Uint8Array(encryptedData);

    if (rawBytes.length < this.IV_LENGTH_BYTES) {
      throw new Error('[CryptoEngine] Ciphertext too short: missing 12-byte IV');
    }

    // 1. Extract the 12-byte IV from the front
    const iv = rawBytes.slice(0, this.IV_LENGTH_BYTES);
    const ciphertextWithTag = rawBytes.slice(this.IV_LENGTH_BYTES);

    try {
      // 2. Decrypt & authenticate
      const aesParams: AesGcmParams = {
        name: 'AES-GCM',
        iv: iv,
        tagLength: this.TAG_LENGTH_BITS
      };
      if (associatedData) {
        aesParams.additionalData = associatedData as unknown as BufferSource;
      }

      const decryptedBuffer = await crypto.subtle.decrypt(
        aesParams,
        key,
        ciphertextWithTag
      );

      return decryptedBuffer;
    } catch {
      auditLogger.log('ALERT', 'CryptoEngine', 'INTEGRITY BREACH: AES-GCM authentication tag mismatch or corrupted file');
      throw new Error('[CryptoEngine] Cryptographic authentication failed: Data has been tampered with or key is invalid.');
    }
  }

  /**
   * Helper to decrypt directly to a UTF-8 string (e.g. for Notes and JSON manifests).
   */
  public static async decryptToString(
    encryptedData: ArrayBuffer | Uint8Array,
    key: CryptoKey
  ): Promise<string> {
    const decryptedBuffer = await this.decrypt(encryptedData, key);
    return new TextDecoder().decode(decryptedBuffer);
  }
}
