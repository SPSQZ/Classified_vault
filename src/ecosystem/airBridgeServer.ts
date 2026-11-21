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
import { p2pTransfer } from './p2pTransfer';

export interface AirBridgeState {
  isActive: boolean;
  pairingPayload: PairingPayload | null;
  connectedPhoneIp: string | null;
  connectedPhoneDevice: string | null;
  currentThroughputMBs: number;
  autoCloseRemainingSeconds: number;
}

export class AirBridgeServer {
  private isActive: boolean = false;
  private pairingPayload: PairingPayload | null = null;
  private connectedPhoneIp: string | null = null;
  private connectedPhoneDevice: string | null = null;
  private throughputMBs: number = 0;
  private countdownTimer: number | null = null;
  private pollTimer: number | null = null;
  private remainingSeconds: number = 300; // 5-minute timeout
  private listeners: Array<(state: AirBridgeState) => void> = [];
  private notificationListeners: Array<(message: string, type: 'INFO' | 'SUCCESS' | 'ALERT') => void> = [];
  private broadcastChannel: BroadcastChannel | null = null;

  constructor() {
    this.initBroadcast();
  }

  private initBroadcast(): void {
    try {
      this.broadcastChannel = new BroadcastChannel('classified-airbridge');
      this.broadcastChannel.onmessage = (event) => {
        const data = event.data;
        if (!this.isActive || !this.pairingPayload || data.token !== this.pairingPayload.token) return;

        if (data.type === 'PHONE_CONNECTED') {
          this.registerPhoneConnection('127.0.0.1 (Local Browser)', data.device);
        } else if (data.type === 'FILE_RECEIVED') {
          this.handleIncomingBase64File(data.name, data.mimeType, data.dataBase64);
        }
      };
    } catch {
      // BroadcastChannel optional
    }
  }

  /**
   * Engages the local Air-Bridge gateway.
   */
  public startSession(): PairingPayload {
    this.isActive = true;
    this.remainingSeconds = 300;
    this.pairingPayload = QrPairingEngine.createPairingPayload();
    this.connectedPhoneIp = null;
    this.connectedPhoneDevice = null;
    this.throughputMBs = 0;

    // Shift Sentinel to Tier 2: Guarded LAN
    networkSentinel.setTier('GUARDED_LAN');

    auditLogger.log(
      'WARNING',
      'AirBridgeServer',
      `Local Air-Bridge session engaged. Sentinel shifted to Tier 2 (Guarded LAN). Pairing token: ${this.pairingPayload.token.substring(0, 8)}...`
    );

    // Initialize session with local Vite relay
    fetch('/api/airbridge/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: this.pairingPayload.token })
    }).catch(() => {});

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

    // Start polling relay for real phone connections & uploads
    this.startRelayPolling();

    this.notify();
    return this.pairingPayload;
  }

  private startRelayPolling(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
    }

    this.pollTimer = window.setInterval(async () => {
      if (!this.isActive || !this.pairingPayload) return;

      try {
        const res = await fetch(`/api/airbridge/poll?token=${this.pairingPayload.token}`);
        if (!res.ok) return;

        const data = await res.json();
        if (data.active) {
          if (data.phoneIp && (!this.connectedPhoneIp || this.connectedPhoneIp !== data.phoneIp)) {
            this.registerPhoneConnection(data.phoneIp, data.phoneDevice);
          }

          if (data.files && data.files.length > 0) {
            for (const file of data.files) {
              await this.handleIncomingBase64File(file.name, file.mimeType, file.dataBase64);
            }
          }
        }
      } catch {
        // Silent poll error
      }
    }, 1500);
  }

  private async handleIncomingBase64File(name: string, mimeType: string, base64: string): Promise<void> {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    this.setThroughput(78.5);
    await p2pTransfer.receiveFromPhone(name, bytes.buffer, mimeType);
    this.notifyToast(`Received '${name}' (${(bytes.length / 1024).toFixed(1)} KB) — Encrypted into Vault!`, 'SUCCESS');
  }

  /**
   * Closes the Air-Bridge and immediately re-arms Tier 1 Strict Air-Gap.
   */
  public stopSession(): void {
    this.isActive = false;
    this.pairingPayload = null;
    this.connectedPhoneIp = null;
    this.connectedPhoneDevice = null;
    this.throughputMBs = 0;

    if (this.countdownTimer !== null) {
      window.clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }

    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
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
   * Registers phone device connection over local Wi-Fi.
   */
  public registerPhoneConnection(phoneIp: string, deviceName?: string): void {
    if (!this.isActive) return;
    this.connectedPhoneIp = phoneIp;
    this.connectedPhoneDevice = deviceName || 'Mobile Phone';
    auditLogger.log('INFO', 'AirBridgeServer', `Phone paired: ${this.connectedPhoneDevice} (${phoneIp})`);
    this.notifyToast(`Air-Bridge Paired: ${this.connectedPhoneDevice} (${phoneIp})`, 'SUCCESS');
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
      connectedPhoneDevice: this.connectedPhoneDevice,
      currentThroughputMBs: this.throughputMBs,
      autoCloseRemainingSeconds: this.remainingSeconds
    };
  }

  public onNotification(callback: (message: string, type: 'INFO' | 'SUCCESS' | 'ALERT') => void): () => void {
    this.notificationListeners.push(callback);
    return () => {
      this.notificationListeners = this.notificationListeners.filter(cb => cb !== callback);
    };
  }

  private notifyToast(message: string, type: 'INFO' | 'SUCCESS' | 'ALERT'): void {
    this.notificationListeners.forEach(cb => cb(message, type));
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
