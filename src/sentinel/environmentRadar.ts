/**
 * ==============================================================================
 * CLASSIFIED VAULT - ENVIRONMENTAL THREAT RADAR
 * ==============================================================================
 * File: src/sentinel/environmentRadar.ts
 *
 * Security Rationale:
 * Observes the physical device's connectivity environment (Layer 2 Awareness):
 * - Is the physical machine connected to external Wi-Fi / Ethernet?
 * - Are there suspicious peripheral or battery anomalies?
 * - Informs the user in real time on the HUD before entering sensitive secrets.
 * ==============================================================================
 */

import { auditLogger } from './auditLogger';

export interface EnvironmentState {
  isPhysicalNetworkOnline: boolean;
  connectionType: string;
  hardwareCores: number;
  memoryEstimateMB?: number;
  batteryLevel?: number;
  isBatteryCharging?: boolean;
}

export class EnvironmentRadar {
  private state: EnvironmentState = {
    isPhysicalNetworkOnline: navigator.onLine,
    connectionType: 'Ethernet/Wi-Fi',
    hardwareCores: navigator.hardwareConcurrency || 4
  };

  private listeners: Array<(state: EnvironmentState) => void> = [];

  constructor() {
    this.initListeners();
    this.detectEnvironment();
  }

  private initListeners(): void {
    window.addEventListener('online', () => {
      this.state.isPhysicalNetworkOnline = true;
      auditLogger.log('WARNING', 'EnvironmentRadar', 'Machine physical network adapter came ONLINE');
      this.notify();
    });

    window.addEventListener('offline', () => {
      this.state.isPhysicalNetworkOnline = false;
      auditLogger.log('SECURE', 'EnvironmentRadar', 'Machine is completely OFFLINE (Physical Airplane Mode)');
      this.notify();
    });

    // Check Network Information API if available
    // @ts-expect-error Non-standard API
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (connection) {
      this.state.connectionType = connection.effectiveType || connection.type || 'Standard';
      connection.addEventListener('change', () => {
        this.state.connectionType = connection.effectiveType || connection.type || 'Standard';
        this.notify();
      });
    }

    // Battery status API
    // @ts-expect-error Non-standard API
    if (navigator.getBattery) {
      // @ts-expect-error Non-standard API
      navigator.getBattery().then((battery: { level: number; charging: boolean; addEventListener: (type: string, listener: () => void) => void }) => {
        this.state.batteryLevel = Math.round(battery.level * 100);
        this.state.isBatteryCharging = battery.charging;
        this.notify();

        battery.addEventListener('levelchange', () => {
          this.state.batteryLevel = Math.round(battery.level * 100);
          this.notify();
        });

        battery.addEventListener('chargingchange', () => {
          this.state.isBatteryCharging = battery.charging;
          this.notify();
        });
      }).catch(() => {
        // Battery API gracefully ignored if disabled for privacy
      });
    }
  }

  private detectEnvironment(): void {
    auditLogger.log(
      'INFO',
      'EnvironmentRadar',
      `Physical environment: Online=${this.state.isPhysicalNetworkOnline}, Cores=${this.state.hardwareCores}`
    );
  }

  public getState(): EnvironmentState {
    return { ...this.state };
  }

  public subscribe(callback: (state: EnvironmentState) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  private notify(): void {
    this.listeners.forEach((cb) => cb(this.getState()));
  }
}

// Global Singleton
export const environmentRadar = new EnvironmentRadar();
