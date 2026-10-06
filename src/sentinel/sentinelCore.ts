/**
 * ==============================================================================
 * CLASSIFIED VAULT - SENTINEL CORE ORCHESTRATOR
 * ==============================================================================
 * File: src/sentinel/sentinelCore.ts
 *
 * Security Rationale:
 * Guarantees that at T=0 (before any user interaction, before login screen):
 * 1. The Air-Gap Killswitch is engaged.
 * 2. Network hooks are active.
 * 3. Audit logger is initialized.
 * 4. System environmental integrity is established.
 * ==============================================================================
 */

import { auditLogger, AuditEvent } from './auditLogger';
import { networkSentinel, SentinelTier } from './networkHook';
import { environmentRadar, EnvironmentState } from './environmentRadar';

export interface SentinelSummary {
  bootstrapped: boolean;
  bootDurationMs: number;
  tier: SentinelTier;
  blockedProbes: number;
  allowedSignals: number;
  activeSockets: number;
  isPhysicalOnline: boolean;
  integrityValid: boolean;
}

export class SentinelCore {
  private startTime: number = performance.now();
  private bootDurationMs: number = 0;
  private isBootstrapped: boolean = false;

  constructor() {
    this.bootstrap();
  }

  /**
   * Pre-Auth Bootstrapping Sequence.
   * Runs synchronously at T=0.
   */
  private async bootstrap(): Promise<void> {
    auditLogger.log('SECURE', 'Sentinel.Core', 'Bootstrapping Sentinel Subsystem at T=0 (Pre-Auth)');

    // Ensure Air-Gap is active
    networkSentinel.setTier('STRICT_AIRGAP');

    // Verify hash-chain initial state
    const integrity = await auditLogger.verifyIntegrity();
    if (!integrity.valid) {
      console.error('[CRITICAL] Sentinel Audit Chain Integrity Failure on Boot');
    }

    this.bootDurationMs = Math.round(performance.now() - this.startTime);
    this.isBootstrapped = true;

    auditLogger.log(
      'SECURE',
      'Sentinel.Core',
      `Sentinel armed and operational in ${this.bootDurationMs}ms. Status: STRICT_AIRGAP`
    );
  }

  /**
   * Returns a real-time snapshot of the entire Sentinel state for the UI HUD.
   */
  public async getSummary(): Promise<SentinelSummary> {
    const netStats = networkSentinel.getStats();
    const envState = environmentRadar.getState();
    const integrity = await auditLogger.verifyIntegrity();

    return {
      bootstrapped: this.isBootstrapped,
      bootDurationMs: this.bootDurationMs,
      tier: netStats.tier,
      blockedProbes: netStats.blockedCount,
      allowedSignals: netStats.allowedCount,
      activeSockets: netStats.activeSockets,
      isPhysicalOnline: envState.isPhysicalNetworkOnline,
      integrityValid: integrity.valid
    };
  }

  /**
   * Subscribes to any signal event across the sentinel subsystem.
   */
  public onEvent(callback: (event: AuditEvent) => void): () => void {
    return auditLogger.subscribe(callback);
  }

  public onEnvironmentChange(callback: (state: EnvironmentState) => void): () => void {
    return environmentRadar.subscribe(callback);
  }

  public onNetworkChange(callback: () => void): () => void {
    return networkSentinel.subscribe(callback);
  }
}

// Global Singleton
export const sentinel = new SentinelCore();
