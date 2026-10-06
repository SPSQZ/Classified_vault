/**
 * ==============================================================================
 * CLASSIFIED VAULT - OFFLINE TOTP ENGINE (RFC 6238)
 * ==============================================================================
 * File: src/verification/totpEngine.ts
 *
 * Security Rationale:
 * Demonstrates mathematically that 2FA via Google Authenticator, Aegis,
 * or 1Password requires 0% internet and 0% cloud communication.
 *
 * Technical Implementation:
 * - Base32 secret seed generation and decoding.
 * - Dynamic HMAC-SHA1 calculation on 30-second Unix epoch timestamps.
 * - Anti-Replay Cache: Prevents reusing the same 6-digit code within its 30s window.
 * - Clock drift tolerance: Validates current step and ±1 step (±30 seconds).
 * ==============================================================================
 */

import { auditLogger } from '../sentinel/auditLogger';

export class TotpEngine {
  private static readonly TIME_STEP_SECONDS = 30;
  private static readonly DIGITS = 6;
  private static readonly BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

  // Anti-Replay Cache: stores timestamps of successfully verified codes
  private static usedTimeSteps: Set<number> = new Set();

  /**
   * Generates a cryptographically random Base32 secret (160 bits / 20 bytes).
   * Compatible with Google Authenticator, Aegis, and Microsoft Authenticator.
   */
  public static generateSecret(byteLength: number = 20): string {
    const randomBytes = new Uint8Array(byteLength);
    crypto.getRandomValues(randomBytes);
    return this.encodeBase32(randomBytes);
  }

  /**
   * Encodes raw binary bytes to a standard Base32 string (RFC 4648).
   */
  public static encodeBase32(bytes: Uint8Array): string {
    let bits = 0;
    let value = 0;
    let output = '';

    for (let i = 0; i < bytes.length; i++) {
      value = (value << 8) | bytes[i];
      bits += 8;

      while (bits >= 5) {
        output += this.BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }

    if (bits > 0) {
      output += this.BASE32_ALPHABET[(value << (5 - bits)) & 31];
    }

    return output;
  }

  /**
   * Decodes a Base32 string back to raw binary bytes.
   */
  public static decodeBase32(base32Str: string): Uint8Array {
    const cleanStr = base32Str.toUpperCase().replace(/[\s=-]/g, '');
    let bits = 0;
    let value = 0;
    const bytes: number[] = [];

    for (let i = 0; i < cleanStr.length; i++) {
      const idx = this.BASE32_ALPHABET.indexOf(cleanStr[i]);
      if (idx === -1) continue;

      value = (value << 5) | idx;
      bits += 5;

      if (bits >= 8) {
        bytes.push((value >>> (bits - 8)) & 255);
        bits -= 8;
      }
    }

    return new Uint8Array(bytes);
  }

  /**
   * Computes the 6-digit TOTP code for a given secret at a specific Unix timestamp.
   * Runs 100% locally using WebCrypto HMAC-SHA1.
   *
   * @param secretBase32 - The shared Base32 secret
   * @param epochSeconds - Unix time in seconds (defaults to current time)
   */
  public static async generateCode(
    secretBase32: string,
    epochSeconds: number = Math.floor(Date.now() / 1000)
  ): Promise<{ code: string; secondsRemaining: number }> {
    const timeStep = Math.floor(epochSeconds / this.TIME_STEP_SECONDS);
    const secondsRemaining = this.TIME_STEP_SECONDS - (epochSeconds % this.TIME_STEP_SECONDS);

    // 1. Pack 64-bit integer (timeStep) in Big-Endian format
    const counterBuffer = new ArrayBuffer(8);
    const counterView = new DataView(counterBuffer);
    counterView.setUint32(4, timeStep, false); // Lower 32 bits

    // 2. Import Base32 secret as HMAC-SHA1 key
    const secretBytes = this.decodeBase32(secretBase32);
    const key = await crypto.subtle.importKey(
      'raw',
      secretBytes as unknown as BufferSource,
      { name: 'HMAC', hash: 'SHA-1' },
      false,
      ['sign']
    );

    // 3. Compute HMAC-SHA1
    const hmacSignature = await crypto.subtle.sign('HMAC', key, counterBuffer);
    const hmacBytes = new Uint8Array(hmacSignature);

    // 4. Dynamic Truncation (RFC 4226 / RFC 6238)
    const offset = hmacBytes[hmacBytes.length - 1] & 0x0f;
    const binary =
      ((hmacBytes[offset] & 0x7f) << 24) |
      ((hmacBytes[offset + 1] & 0xff) << 16) |
      ((hmacBytes[offset + 2] & 0xff) << 8) |
      (hmacBytes[offset + 3] & 0xff);

    const otp = binary % Math.pow(10, this.DIGITS);
    const code = otp.toString().padStart(this.DIGITS, '0');

    return { code, secondsRemaining };
  }

  /**
   * Validates a user-entered 6-digit TOTP code.
   * Tolerates a drift window of ±1 step (±30s) and enforces replay protection.
   */
  public static async verifyCode(
    userCode: string,
    secretBase32: string,
    epochSeconds: number = Math.floor(Date.now() / 1000)
  ): Promise<{ valid: boolean; reason?: string }> {
    const cleanUserCode = userCode.trim().replace(/\s/g, '');
    if (cleanUserCode.length !== this.DIGITS || !/^\d+$/.test(cleanUserCode)) {
      return { valid: false, reason: 'Invalid format: must be 6 digits' };
    }

    const currentStep = Math.floor(epochSeconds / this.TIME_STEP_SECONDS);

    // Check steps: current, previous (-1), and next (+1) to account for slight clock drift
    for (let stepDelta of [0, -1, 1]) {
      const checkStep = currentStep + stepDelta;

      // Anti-Replay check: has this code already been used for this step?
      if (this.usedTimeSteps.has(checkStep)) {
        continue;
      }

      const checkTime = checkStep * this.TIME_STEP_SECONDS;
      const { code } = await this.generateCode(secretBase32, checkTime);

      if (code === cleanUserCode) {
        // Mark step as consumed
        this.usedTimeSteps.add(checkStep);

        auditLogger.log('SECURE', 'TotpEngine', 'Offline 2FA token verified successfully');
        return { valid: true };
      }
    }

    auditLogger.log('ALERT', 'TotpEngine', 'Failed 2FA token verification attempt');
    return { valid: false, reason: 'Incorrect code or expired timestamp' };
  }

  /**
   * Generates a standard otpauth:// URI for scanning with any authenticator app.
   */
  public static getOtpAuthUri(secretBase32: string, accountName: string = 'User', issuer: string = 'ClassifiedVault'): string {
    return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
  }
}
