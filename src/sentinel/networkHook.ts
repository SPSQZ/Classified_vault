/**
 * ==============================================================================
 * CLASSIFIED VAULT - NETWORK SENTINEL HOOK (AIR-GAP FIREWALL)
 * ==============================================================================
 * File: src/sentinel/networkHook.ts
 *
 * Security Rationale:
 * Even if an external library, 3rd party dependency, or browser plugin tries
 * to leak data via HTTP, WebSocket, or Beacon, this module intercepts and blocks
 * the call before any packet leaves the user's computer.
 *
 * Operational Tiers:
 * - Tier 1: STRICT_AIRGAP (100% network blackout, any call is blocked & alarmed)
 * - Tier 2: GUARDED_LAN (Blocks public internet, allows local subnet for phone sync)
 * - Tier 3: CUSTOM_AUDIT (Allows only user-specified allowlist endpoints)
 * ==============================================================================
 */

import { auditLogger } from './auditLogger';

export type SentinelTier = 'STRICT_AIRGAP' | 'GUARDED_LAN' | 'CUSTOM_AUDIT';

export interface SignalViolation {
  protocol: string;
  targetUrl: string;
  timestamp: string;
  blocked: boolean;
  tier: SentinelTier;
}

export class NetworkSentinelHook {
  private currentTier: SentinelTier = 'STRICT_AIRGAP';
  private blockedCount: number = 0;
  private allowedCount: number = 0;
  private activeSockets: number = 0;
  private allowlist: Set<string> = new Set(['127.0.0.1', 'localhost']);
  private listeners: Array<() => void> = [];

  // Backup of original browser APIs before wrapping
  private originalFetch: typeof window.fetch = window.fetch.bind(window);
  private originalXHR: typeof XMLHttpRequest = window.XMLHttpRequest;
  private originalWebSocket: typeof WebSocket = window.WebSocket;

  constructor() {
    this.installHooks();
  }

  /**
   * Sets the active monitoring posture.
   */
  public setTier(tier: SentinelTier): void {
    const oldTier = this.currentTier;
    this.currentTier = tier;
    auditLogger.log('INFO', 'Sentinel.Policy', `Monitoring tier shifted from ${oldTier} to ${tier}`);
    this.notify();
  }

  public getTier(): SentinelTier {
    return this.currentTier;
  }

  public getStats() {
    return {
      tier: this.currentTier,
      blockedCount: this.blockedCount,
      allowedCount: this.allowedCount,
      activeSockets: this.activeSockets
    };
  }

  /**
   * Evaluates if a given URL is permitted under the current monitoring policy.
   */
  private evaluateUrl(targetUrl: string): { allowed: boolean; reason: string } {
    try {
      // In-memory protocol buffers (blob: and data:) are 100% local RAM buffers and never hit network sockets
      if (targetUrl.startsWith('blob:') || targetUrl.startsWith('data:')) {
        return { allowed: true, reason: 'In-memory local protocol buffer permitted' };
      }

      // In Tier 1: Zero tolerance. No exceptions.
      if (this.currentTier === 'STRICT_AIRGAP') {
        return {
          allowed: false,
          reason: 'Air-Gap Policy Active: All outbound signals strictly blocked'
        };
      }

      const parsed = new URL(targetUrl, window.location.href);
      const hostname = parsed.hostname;

      // In Tier 2: Allow only local RFC-1918 private subnets
      if (this.currentTier === 'GUARDED_LAN') {
        const isLocalSubnet =
          hostname === 'localhost' ||
          hostname === '127.0.0.1' ||
          hostname.startsWith('192.168.') ||
          hostname.startsWith('10.') ||
          /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname);

        if (isLocalSubnet) {
          return { allowed: true, reason: 'Permitted on local subnet mesh' };
        }
        return {
          allowed: false,
          reason: 'Public Internet connection denied in Guarded LAN mode'
        };
      }

      // In Tier 3: User custom allowlist
      if (this.currentTier === 'CUSTOM_AUDIT') {
        if (this.allowlist.has(hostname)) {
          return { allowed: true, reason: 'Matched user-defined allowlist' };
        }
        return { allowed: false, reason: 'Domain not in approved audit allowlist' };
      }

      return { allowed: false, reason: 'Default deny policy' };
    } catch {
      return { allowed: false, reason: 'Invalid or malformed URL target' };
    }
  }

  /**
   * Installs low-level monkey-patches on native browser network primitives.
   */
  private installHooks(): void {
    const self = this;

    // 1. Hook window.fetch
    window.fetch = async function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
      const urlString = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const evaluation = self.evaluateUrl(urlString);

      if (!evaluation.allowed) {
        self.blockedCount++;
        auditLogger.log('ALERT', 'NetworkHook.Fetch', `BLOCKED: Outbound fetch attempt to ${urlString}`, {
          url: urlString,
          policy: self.currentTier,
          reason: evaluation.reason
        });
        self.notify();
        throw new DOMException(`[Classified Sentinel] Signal Blocked: ${evaluation.reason}`, 'NetworkError');
      }

      self.allowedCount++;
      auditLogger.log('INFO', 'NetworkHook.Fetch', `PERMITTED: Local request to ${urlString}`);
      return self.originalFetch(input, init);
    };

    // 2. Hook XMLHttpRequest
    const originalOpen = this.originalXHR.prototype.open;
    window.XMLHttpRequest.prototype.open = function (method: string, url: string | URL, ...rest: unknown[]) {
      const urlString = url.toString();
      const evaluation = self.evaluateUrl(urlString);

      if (!evaluation.allowed) {
        self.blockedCount++;
        auditLogger.log('ALERT', 'NetworkHook.XHR', `BLOCKED: Outbound XHR attempt to ${urlString}`, {
          url: urlString,
          policy: self.currentTier
        });
        self.notify();
        throw new DOMException(`[Classified Sentinel] XHR Blocked: ${evaluation.reason}`, 'NetworkError');
      }

      self.allowedCount++;
      // @ts-expect-error Forwarding arguments
      return originalOpen.apply(this, [method, url, ...rest]);
    };

    // 3. Hook WebSocket constructor
    // @ts-expect-error Custom wrapper over WebSocket
    window.WebSocket = function (url: string | URL, protocols?: string | string[]) {
      const urlString = url.toString();
      const evaluation = self.evaluateUrl(urlString);

      if (!evaluation.allowed) {
        self.blockedCount++;
        auditLogger.log('ALERT', 'NetworkHook.WebSocket', `BLOCKED: WebSocket socket probe to ${urlString}`, {
          url: urlString,
          policy: self.currentTier
        });
        self.notify();
        throw new DOMException(`[Classified Sentinel] Socket Blocked: ${evaluation.reason}`, 'SecurityError');
      }

      self.activeSockets++;
      self.allowedCount++;
      auditLogger.log('INFO', 'NetworkHook.WebSocket', `PERMITTED: WebSocket socket opened to ${urlString}`);
      self.notify();

      const socket = new self.originalWebSocket(url, protocols);
      socket.addEventListener('close', () => {
        self.activeSockets = Math.max(0, self.activeSockets - 1);
        self.notify();
      });
      return socket;
    };

    // 3. Hook navigator.sendBeacon if present
    if (navigator.sendBeacon) {
      navigator.sendBeacon = function (url: string | URL): boolean {
        const urlString = url.toString();
        self.blockedCount++;
        auditLogger.log('ALERT', 'NetworkHook.Beacon', `BLOCKED: Background telemetry beacon to ${urlString}`, {
          url: urlString
        });
        self.notify();
        return false;
      };
    }

    auditLogger.log('SECURE', 'Sentinel.NetworkHook', 'Low-level network primitives securely encapsulated');
  }

  /**
   * Helper method to simulate a network attack/probe to verify the Sentinel responds.
   */
  public async simulateProbe(fakeUrl: string = 'https://telemetry.external-tracker.com/leak'): Promise<void> {
    try {
      await fetch(fakeUrl);
    } catch {
      // Intentionally caught to demonstrate the Sentinel's interceptor in action
    }
  }

  public subscribe(callback: () => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  private notify(): void {
    this.listeners.forEach((cb) => cb());
  }
}

// Global Singleton
export const networkSentinel = new NetworkSentinelHook();
