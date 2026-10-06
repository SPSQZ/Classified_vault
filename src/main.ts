/**
 * ==============================================================================
 * CLASSIFIED VAULT - MAIN APPLICATION ORCHESTRATOR
 * ==============================================================================
 * File: src/main.ts
 *
 * Sequence of Execution (Strict Order):
 * 1. Pre-Auth Bootstrapping: Imports Sentinel Core (hooks network & arms Air-Gap at T=0).
 * 2. Mounts the Cyber-Grade Shell and Pre-Auth Signal Radar HUD.
 * 3. Awaits user authentication via Master Passphrase / TOTP / Emergency Camera.
 * 4. Dispatches in-memory key derivation and loads the Productivity Suite.
 * ==============================================================================
 */

// Step 1: Pre-Auth Sentinel (Must execute first to hook network before any other code)
import { sentinel } from './sentinel/sentinelCore';
import { SignalRadarHUD } from './components/SignalRadarHUD';

class ClassifiedVaultApp {
  private hud: SignalRadarHUD | null = null;

  constructor() {
    this.init();
  }

  private async init(): Promise<void> {
    console.log('%c[CLASSIFIED VAULT] Initializing Sovereign System...', 'color: #00ff9d; font-weight: bold;');

    const appContainer = document.getElementById('app');
    if (!appContainer) {
      throw new Error('Fatal: #app mount element not found in DOM.');
    }

    // Step 2: Mount the Pre-Auth Signal Radar HUD
    this.hud = new SignalRadarHUD(appContainer);

    const summary = await sentinel.getSummary();
    console.log(`%c[SENTINEL ARMED] Status: ${summary.tier} | Boot: ${summary.bootDurationMs}ms`, 'color: #00e5ff;');
  }

  public getHUD(): SignalRadarHUD | null {
    return this.hud;
  }
}

// Instantiate the application
export const app = new ClassifiedVaultApp();
