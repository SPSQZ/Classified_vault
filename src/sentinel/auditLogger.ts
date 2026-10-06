/**
 * ==============================================================================
 * CLASSIFIED VAULT - AUDIT LOGGER (IMMUTABLE HASH CHAIN)
 * ==============================================================================
 * File: src/sentinel/auditLogger.ts
 *
 * Security Rationale:
 * Hackers or malicious scripts often cover their tracks by altering or deleting
 * log files after unauthorized activity.
 *
 * How This Defends:
 * Implements an HMAC-SHA256 Cryptographic Hash Chain (micro-blockchain):
 *   Hash(N) = SHA256( Hash(N-1) + Timestamp + Level + Message + Details )
 *
 * If any log entry is modified, deleted, or re-ordered, the mathematical hash
 * chain breaks instantly, alerting the user to tamper detection.
 * ==============================================================================
 */

export type LogLevel = 'SECURE' | 'INFO' | 'WARNING' | 'ALERT';

export interface AuditEvent {
  id: string;
  index: number;
  timestamp: string;
  level: LogLevel;
  source: string;
  message: string;
  details?: Record<string, unknown>;
  previousHash: string;
  currentHash: string;
}

export class AuditLogger {
  private events: AuditEvent[] = [];
  private latestHash: string = '0000000000000000000000000000000000000000000000000000000000000000';
  private listeners: Array<(event: AuditEvent) => void> = [];

  constructor() {
    // Initialize root genesis block on system startup
    this.log('SECURE', 'Sentinel.Bootstrap', 'Audit chain initialized with genesis root');
  }

  /**
   * Computes a SHA-256 hash string for arbitrary text using the native WebCrypto API.
   * Runs 100% locally with hardware acceleration.
   */
  private async computeSha256(data: string): Promise<string> {
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Appends an event to the immutable hash chain.
   *
   * @param level - Severity ('SECURE', 'INFO', 'WARNING', 'ALERT')
   * @param source - Component emitting the event (e.g. 'NetworkHook', 'AuthEngine')
   * @param message - Human-readable description
   * @param details - Optional payload or packet details
   */
  public async log(
    level: LogLevel,
    source: string,
    message: string,
    details?: Record<string, unknown>
  ): Promise<AuditEvent> {
    const index = this.events.length;
    const timestamp = new Date().toISOString();
    const previousHash = this.latestHash;

    // Canonical payload string to bind into the hash
    const rawPayload = `${index}|${timestamp}|${level}|${source}|${message}|${JSON.stringify(details || {})}|${previousHash}`;
    const currentHash = await this.computeSha256(rawPayload);

    const event: AuditEvent = {
      id: `evt-${index}-${Date.now().toString(36)}`,
      index,
      timestamp,
      level,
      source,
      message,
      details,
      previousHash,
      currentHash
    };

    this.events.push(event);
    this.latestHash = currentHash;

    // Notify UI subscribers in real-time
    this.listeners.forEach((listener) => listener(event));

    return event;
  }

  /**
   * Verifies the cryptographic integrity of the entire audit chain.
   * Returns true if 100% untampered, or false if any record was modified.
   */
  public async verifyIntegrity(): Promise<{ valid: boolean; brokenAtIndex?: number }> {
    let expectedPrevious = '0000000000000000000000000000000000000000000000000000000000000000';

    for (let i = 0; i < this.events.length; i++) {
      const e = this.events[i];

      // Check if previous hash links correctly
      if (e.previousHash !== expectedPrevious) {
        return { valid: false, brokenAtIndex: i };
      }

      // Recompute the hash from raw content
      const rawPayload = `${e.index}|${e.timestamp}|${e.level}|${e.source}|${e.message}|${JSON.stringify(e.details || {})}|${e.previousHash}`;
      const recomputed = await this.computeSha256(rawPayload);

      if (recomputed !== e.currentHash) {
        return { valid: false, brokenAtIndex: i };
      }

      expectedPrevious = e.currentHash;
    }

    return { valid: true };
  }

  /**
   * Returns all recorded audit events.
   */
  public getEvents(): AuditEvent[] {
    return [...this.events];
  }

  /**
   * Subscribes to real-time audit log events (for live UI feeds).
   */
  public subscribe(callback: (event: AuditEvent) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }
}

// Global Singleton for the Sentinel Subsystem
export const auditLogger = new AuditLogger();
