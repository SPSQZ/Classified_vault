/**
 * ==============================================================================
 * CLASSIFIED VAULT - LOCAL AIR-BRIDGE SERVER & LAN GATEWAY
 * ==============================================================================
 * File: src/ecosystem/airBridgeServer.ts
 *
 * Security Rationale:
 * Allows high-speed phone-to-PC sync without ever contacting cloud servers.
 * When engaged:
 * 1. Temporarily shifts the Sentinel from Tier 1 (Strict Air-Gap) to
 *    Tier 2 (Guarded LAN).
 * 2. Permits only private local subnets (192.168.x.x, 10.x.x.x, 127.0.0.1).
 *    Public internet remains 100% blocked.
 * 3. Enforces an automatic 5-minute idle timeout to re-arm the Air-Gap.
 * ==============================================================================
 */

import { auditLogger } from '../sentinel/auditLogger';
import { networkSentinel } from '../sentinel/networkHook';
import { QrPairingEngine, PairingPayload } from './qrPairing';

export interface AirBridgeState {
  isActive: boolean;
  pairingPayload: PairingPayload | null;
  connectedPhoneIp: string | null;
  currentThroughputMBs: number;
  autoCloseRemainingSeconds: number;
}

export class AirBridgeServer {
  private isActive: boolean = false;
  private pairingPayload: PairingPayload | null = null;
  private connectedPhoneIp: string | null = null;
  private throughputMBs: number = 0;
  private countdownTimer: number | null = null;
  private remainingSeconds: number = 300; // 5-minute timeout
  private listeners: Array<(state: AirBridgeState) => void> = [];

  /**
   * Engages the local Air-Bridge gateway.
   */
  public startSession(): PairingPayload {
    this.isActive = true;
    this.remainingSeconds = 300;
    this.pairingPayload = QrPairingEngine.createPairingPayload();
    this.connectedPhoneIp = null;
    this.throughputMBs = 0;

    // Shift Sentinel to Tier 2: Guarded LAN
    networkSentinel.setTier('GUARDED_LAN');

    auditLogger.log(
      'WARNING',
      'AirBridgeServer',
      `Local Air-Bridge session engaged. Sentinel shifted to Tier 2 (Guarded LAN). Pairing token: ${this.pairingPayload.token.substring(0, 8)}...`
    );

    // Start 5-minute safety countdown
    if (this.countdownTimer !== null) {
      window.clearInterval(this.countdownTimer);
    }

    this.countdownTimer = window.setInterval(() => {
      this.remainingSeconds--;
      if (this.remainingSeconds <= 0) {
        this.stopSession();
      } else {
        this.notify();
      }
    }, 1000);

    this.notify();
    return this.pairingPayload;
  }

  /**
   * Closes the Air-Bridge and immediately re-arms Tier 1 Strict Air-Gap.
   */
  public stopSession(): void {
    this.isActive = false;
    this.pairingPayload = null;
    this.connectedPhoneIp = null;
    this.throughputMBs = 0;

    if (this.countdownTimer !== null) {
      window.clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }

    // Re-arm Sentinel Tier 1: Strict Air-Gap
    networkSentinel.setTier('STRICT_AIRGAP');

    auditLogger.log(
      'SECURE',
      'AirBridgeServer',
      'Local Air-Bridge closed. Tier 1 Strict Air-Gap re-armed successfully.'
    );

    this.notify();
  }

  /**
   * Simulates or registers phone device connection over local Wi-Fi.
   */
  public registerPhoneConnection(phoneIp: string = '192.168.1.42'): void {
    if (!this.isActive) return;
    this.connectedPhoneIp = phoneIp;
    auditLogger.log('INFO', 'AirBridgeServer', `Phone device paired over local subnet: ${phoneIp}`);
    this.notify();
  }

  public setThroughput(speedMBs: number): void {
    this.throughputMBs = speedMBs;
    this.notify();
  }

  public getState(): AirBridgeState {
    return {
      isActive: this.isActive,
      pairingPayload: this.pairingPayload,
      connectedPhoneIp: this.connectedPhoneIp,
      currentThroughputMBs: this.throughputMBs,
      autoCloseRemainingSeconds: this.remainingSeconds
    };
  }

  public subscribe(callback: (state: AirBridgeState) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  private notify(): void {
    this.listeners.forEach((cb) => cb(this.getState()));
  }
}

export const airBridge = new AirBridgeServer();
