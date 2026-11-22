/**
 * ==============================================================================
 * CLASSIFIED VAULT - CENTRAL SETTINGS & CREDENTIALS CONTROLLER
 * ==============================================================================
 * File: src/components/VaultSettingsModal.ts
 *
 * Capabilities:
 * - Master Passphrase Rotation with PBKDF2/AES-GCM Re-keying.
 * - Decoy Plausible Deniability Distress Passphrase Configuration.
 * - Google Authenticator 2FA Pairing (live offline QR Code generation).
 * - Kinetic Motion Password (Finger gesture vector sequences).
 * - Optical Camera Face Code Choreography.
 * - Sentinel Operational Tiers & Auto-Lock Inactivity Timers.
 * - Global App Font & Theme Customization.
 * ==============================================================================
 */

import QRCode from 'qrcode';
import { authManager } from '../verification/authManager';
import { TotpEngine } from '../verification/totpEngine';
import { motionPasswordEngine, GestureDirection } from '../verification/motionPasswordEngine';
import { networkSentinel } from '../sentinel/networkHook';

export type SettingsTab = 'credentials' | 'biometrics' | 'sentinel' | 'appearance';

export class VaultSettingsModal {
  private isOpen: boolean = false;
  private activeTab: SettingsTab = 'credentials';
  private qrDataUrl: string = '';
  private currentTotpSecret: string = '';
  private onStateChange: () => void;

  // Form states
  private decoyPass: string = '';
  private statusMessage: string | null = null;
  private statusType: 'INFO' | 'SUCCESS' | 'ALERT' = 'INFO';

  // Custom gesture recorder state in Settings
  private recordedSettingSteps: GestureDirection[] = [];
  private settingStartPos: { x: number; y: number } | null = null;

  constructor(onStateChange: () => void) {
    this.onStateChange = onStateChange;
    this.currentTotpSecret = authManager.getVaultTotpSecret();
    this.decoyPass = authManager.getDecoyPassphrase();
    this.restoreAppearance();
    this.generateQrCode();
  }

  private restoreAppearance(): void {
    try {
      const font = localStorage.getItem('vault_font_choice');
      if (font === 'mono') {
        document.documentElement.style.setProperty('--font-ui', '"JetBrains Mono", monospace');
        document.documentElement.style.setProperty('--font-mono', '"JetBrains Mono", monospace');
      } else if (font === 'sans') {
        document.documentElement.style.setProperty('--font-ui', '"Inter", "Outfit", -apple-system, sans-serif');
        document.documentElement.style.setProperty('--font-mono', '"JetBrains Mono", monospace');
      } else if (font === 'system') {
        document.documentElement.style.setProperty('--font-ui', '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif');
        document.documentElement.style.setProperty('--font-mono', 'monospace');
      }

      const accent = localStorage.getItem('vault_accent_choice');
      if (accent) {
        document.documentElement.style.setProperty('--color-secure', accent);
        document.documentElement.style.setProperty('--color-secure-dim', accent);
        document.documentElement.style.setProperty('--color-secure-glow', `${accent}26`);
        document.documentElement.style.setProperty('--color-text-pure', accent);
      }
    } catch {}
  }

  public open(tab: SettingsTab = 'credentials'): void {
    this.isOpen = true;
    this.activeTab = tab;
    this.currentTotpSecret = authManager.getVaultTotpSecret();
    this.decoyPass = authManager.getDecoyPassphrase();
    this.statusMessage = null;
    this.generateQrCode();
    this.onStateChange();
  }

  public close(): void {
    this.isOpen = false;
    this.statusMessage = null;
    motionPasswordEngine.stopCameraFaceCode();
    this.onStateChange();
  }

  public isModalOpen(): boolean {
    return this.isOpen;
  }

  private async generateQrCode(): Promise<void> {
    try {
      const uri = TotpEngine.getOtpAuthUri(this.currentTotpSecret, 'VaultOperator', 'ClassifiedVault');
      this.qrDataUrl = await QRCode.toDataURL(uri, {
        width: 170,
        margin: 1,
        color: {
          dark: '#00ff9d',
          light: '#070b12'
        }
      });
    } catch {
      this.qrDataUrl = '';
    }
  }

  public render(): string {
    if (!this.isOpen) return '';

    return `
      <div class="vault-modal-overlay" id="settings-modal-overlay">
        <div class="vault-modal-card">
          
          <!-- Header -->
          <div class="vault-modal-header">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="subsystem-badge">SOVEREIGN VAULT</span>
              <span style="font-weight: 700; font-size: 14px; color: var(--color-text-pure);">Settings & Security Controls</span>
            </div>
            <button class="minimal-btn secondary-btn" id="btn-close-settings-modal" style="height: 26px; padding: 0 10px; font-size: 11px;">✕ Close</button>
          </div>

          <!-- Status Banner -->
          ${this.statusMessage ? `
            <div style="margin: 10px 16px 0 16px; padding: 8px 12px; border-radius: 6px; font-size: 11px; font-weight: 500; display: flex; align-items: center; gap: 8px; ${
              this.statusType === 'SUCCESS' ? 'background: rgba(0, 255, 157, 0.1); border: 1px solid #00ff9d; color: #00ff9d;' :
              this.statusType === 'ALERT' ? 'background: rgba(248, 113, 113, 0.1); border: 1px solid #f87171; color: #f87171;' :
              'background: rgba(0, 229, 255, 0.1); border: 1px solid #00e5ff; color: #00e5ff;'
            }">
              <span>${this.statusType === 'SUCCESS' ? '✓' : this.statusType === 'ALERT' ? '⚠️' : 'ℹ️'}</span>
              <span>${this.statusMessage}</span>
            </div>
          ` : ''}

          <!-- Tabs Nav (Zoom-Proof, Wrapping Row) -->
          <div class="vault-settings-tabs">
            <button class="vault-settings-tab-btn ${this.activeTab === 'credentials' ? 'active' : ''}" data-settings-tab="credentials">
              🔑 Passwords & 2FA
            </button>
            <button class="vault-settings-tab-btn ${this.activeTab === 'biometrics' ? 'active' : ''}" data-settings-tab="biometrics">
              👆 Motion Biometrics
            </button>
            <button class="vault-settings-tab-btn ${this.activeTab === 'sentinel' ? 'active' : ''}" data-settings-tab="sentinel">
              📡 Sentinel & Lock
            </button>
            <button class="vault-settings-tab-btn ${this.activeTab === 'appearance' ? 'active' : ''}" data-settings-tab="appearance">
              🎨 Theme & Font
            </button>
          </div>

          <!-- Tab Content Body (Fluid Flex, Auto-Scroll at any zoom) -->
          <div class="vault-modal-body">
            ${this.renderTabContent()}
          </div>

        </div>
      </div>
    `;
  }

  private renderTabContent(): string {
    switch (this.activeTab) {
      case 'credentials':
        return this.renderCredentialsTab();
      case 'biometrics':
        return this.renderBiometricsTab();
      case 'sentinel':
        return this.renderSentinelTab();
      case 'appearance':
        return this.renderAppearanceTab();
      default:
        return '';
    }
  }

  // --- TAB 1: PASSWORDS & 2FA ---
  private renderCredentialsTab(): string {
    return `
      <div style="display: flex; flex-direction: column; gap: 20px;">
        
        <!-- 1. Master Passphrase Rotation -->
        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
          <div style="font-weight: 600; font-size: 13px; color: var(--color-text-pure); margin-bottom: 4px;">
            Rotate Master Passphrase
          </div>
          <p style="font-size: 11px; color: var(--color-muted); margin: 0 0 12px 0;">
            Re-encrypts the master keystore with 50,000 PBKDF2 iterations and a fresh cryptographic salt.
          </p>
          
          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 10px;">
            <div>
              <label style="font-size: 10px; color: var(--color-text-dim); display: block; margin-bottom: 4px;">CURRENT PASSWORD</label>
              <input type="password" id="input-curr-pass" class="minimal-input" placeholder="Current passphrase" style="font-size: 11px; padding: 6px 8px;" />
            </div>
            <div>
              <label style="font-size: 10px; color: var(--color-text-dim); display: block; margin-bottom: 4px;">NEW PASSWORD</label>
              <input type="password" id="input-new-pass" class="minimal-input" placeholder="New passphrase" style="font-size: 11px; padding: 6px 8px;" />
            </div>
            <div>
              <label style="font-size: 10px; color: var(--color-text-dim); display: block; margin-bottom: 4px;">CONFIRM NEW</label>
              <input type="password" id="input-confirm-pass" class="minimal-input" placeholder="Confirm new" style="font-size: 11px; padding: 6px 8px;" />
            </div>
          </div>

          <button class="minimal-btn primary-btn" id="btn-save-master-pass" style="width: auto; padding: 6px 16px; font-size: 11px;">
            Update Master Passphrase
          </button>
        </div>

        <!-- 2. Google Authenticator 2FA Pairing -->
        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
          <div style="font-weight: 600; font-size: 13px; color: var(--color-text-pure); margin-bottom: 4px;">
            Pair Google Authenticator (Offline RFC 6238 2FA)
          </div>
          <p style="font-size: 11px; color: var(--color-muted); margin: 0 0 12px 0;">
            Scan the QR code below with Google Authenticator, Aegis, or 1Password. Test the rotating 6-digit code to verify synchronization.
          </p>

          <div style="display: flex; gap: 16px; align-items: center; flex-wrap: wrap;">
            ${this.qrDataUrl ? `
              <div style="background: #070b12; border: 1px solid #00ff9d; padding: 8px; border-radius: 8px; text-align: center;">
                <img src="${this.qrDataUrl}" alt="2FA QR Code" style="display: block; width: 140px; height: 140px;" />
                <span style="font-size: 9px; color: #00ff9d; font-family: monospace;">SCAN WITH PHONE</span>
              </div>
            ` : ''}

            <div style="flex: 1; min-width: 220px;">
              <div style="font-size: 10px; color: var(--color-text-dim); margin-bottom: 2px;">SECRET SEED KEY:</div>
              <div style="display: flex; gap: 6px; margin-bottom: 12px;">
                <code class="font-mono" style="background: #080c14; border: 1px solid var(--border-subtle); padding: 5px 8px; border-radius: 4px; color: var(--color-secure); font-size: 11px; flex: 1;">
                  ${this.currentTotpSecret}
                </code>
                <button class="minimal-btn secondary-btn" id="btn-copy-totp-secret" style="font-size: 10px; padding: 0 8px;">Copy</button>
                <button class="minimal-btn secondary-btn" id="btn-regen-totp-secret" style="font-size: 10px; padding: 0 8px;" title="Generate new random seed">Regen</button>
              </div>

              <div style="font-size: 10px; color: var(--color-text-dim); margin-bottom: 4px;">TEST 6-DIGIT CODE:</div>
              <div style="display: flex; gap: 6px;">
                <input type="text" id="input-test-totp" class="minimal-input font-mono" placeholder="000000" maxlength="6" style="width: 100px; text-align: center; font-size: 14px; letter-spacing: 0.15em;" />
                <button class="minimal-btn primary-btn" id="btn-test-totp-code" style="font-size: 11px; padding: 0 12px;">
                  Verify & Activate
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- 3. Decoy Distress Passphrase -->
        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
          <div style="font-weight: 600; font-size: 13px; color: var(--color-alert); margin-bottom: 4px;">
            Plausible Deniability Decoy Passphrase
          </div>
          <p style="font-size: 11px; color: var(--color-muted); margin: 0 0 10px 0;">
            Entering this distress password at the lock screen secretly opens a harmless decoy vault, protecting classified documents under coercion.
          </p>
          <div style="display: flex; gap: 8px;">
            <input type="text" id="input-decoy-pass" class="minimal-input" value="${this.decoyPass}" style="font-size: 11px; flex: 1;" />
            <button class="minimal-btn secondary-btn" id="btn-save-decoy-pass" style="font-size: 11px; padding: 0 14px;">
              Save Decoy Passphrase
            </button>
          </div>
        </div>

      </div>
    `;
  }

  // --- TAB 2: MOTION BIOMETRICS ---
  private renderBiometricsTab(): string {
    const fingerConfig = motionPasswordEngine.getFingerConfig();
    const faceConfig = motionPasswordEngine.getFaceConfig();

    return `
      <div style="display: flex; flex-direction: column; gap: 20px;">
        
        <!-- Finger Kinetic Gesture -->
        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
          <div style="font-weight: 600; font-size: 13px; color: var(--color-text-pure); margin-bottom: 4px;">
            👆 Kinetic Finger Motion Password
          </div>
          <p style="font-size: 11px; color: var(--color-muted); margin: 0 0 12px 0;">
            Requires touching the biometric sensor pad and sliding your finger in a secret directional sequence (e.g. Slide Down ➔ Slide Right).
          </p>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 12px;">
            <div>
              <label style="font-size: 10px; color: var(--color-text-dim); display: block; margin-bottom: 4px;">ACTIVE UNLOCK SEQUENCE:</label>
              <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
                ${fingerConfig.sequence.map(s => `
                  <span style="background: rgba(0, 255, 157, 0.15); border: 1px solid #00ff9d; color: #00ff9d; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 4px;">
                    ${s === 'DOWN' ? '↓ DOWN' : s === 'RIGHT' ? '→ RIGHT' : s === 'UP' ? '↑ UP' : '← LEFT'}
                  </span>
                `).join(' <span style="color: var(--color-muted); font-size: 11px;">➔</span> ')}
              </div>
            </div>

            <div>
              <label style="font-size: 10px; color: var(--color-alert); display: block; margin-bottom: 4px;">DURESS DECOY SEQUENCE:</label>
              <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
                ${fingerConfig.duressSequence.map(s => `
                  <span style="background: rgba(248, 113, 113, 0.15); border: 1px solid #f87171; color: #f87171; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 4px;">
                    ${s === 'DOWN' ? '↓ DOWN' : s === 'RIGHT' ? '→ RIGHT' : s === 'UP' ? '↑ UP' : '← LEFT'}
                  </span>
                `).join(' <span style="color: var(--color-muted); font-size: 11px;">➔</span> ')}
              </div>
            </div>
          </div>

          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button class="minimal-btn secondary-btn" id="btn-preset-seq-1" style="font-size: 10px;">Preset: Down ➔ Right</button>
            <button class="minimal-btn secondary-btn" id="btn-preset-seq-2" style="font-size: 10px;">Preset: Right ➔ Down ➔ Left</button>
            <button class="minimal-btn secondary-btn" id="btn-preset-seq-3" style="font-size: 10px;">Preset: Left ➔ Up ➔ Right</button>
          </div>
        </div>

        <!-- Custom Gesture Recorder -->
        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
          <div style="font-weight: 600; font-size: 13px; color: var(--color-text-pure); margin-bottom: 4px;">
            🖐️ Choreograph Custom Motion Password
          </div>
          <p style="font-size: 11px; color: var(--color-muted); margin: 0 0 10px 0;">
            Touch and slide on the pad below to record your multi-step kinetic pattern.
          </p>

          <div id="settings-motion-pad" style="width: 100%; min-height: 105px; background: rgba(5, 10, 18, 0.9); border: 2px dashed #00ff9d; border-radius: 6px; display: flex; flex-direction: column; align-items: center; justify-content: center; cursor: pointer; user-select: none; touch-action: none; padding: 16px;">
            <div style="font-size: 26px;">👆</div>
            <div style="font-size: 11px; color: var(--color-secure); font-weight: 600; margin-top: 4px;">TOUCH & DRAG TO DRAW VECTOR GESTURE</div>
            <div style="font-size: 10px; color: var(--color-muted); margin-top: 2px;">Slide finger or pointer across the pad to record directions</div>
          </div>

          <!-- Dedicated Separate Tray for Recorded Pills -->
          <div style="margin-top: 8px; background: #080c14; border: 1px solid var(--border-subtle); border-radius: 6px; padding: 8px 12px; display: flex; align-items: center; justify-content: space-between; min-height: 40px; flex-wrap: wrap; gap: 8px;">
            <span style="font-size: 10px; color: var(--color-text-dim); font-weight: 600;">RECORDED SEQUENCE:</span>
            <div id="settings-detected-pills" style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
              ${this.recordedSettingSteps.length > 0 ? this.recordedSettingSteps.map(s => `
                <span style="background: rgba(0,255,157,0.25); border: 1px solid #00ff9d; color: #00ff9d; font-size: 10px; padding: 2px 8px; border-radius: 4px; font-weight: 700;">
                  ${s === 'DOWN' ? '↓ DOWN' : s === 'RIGHT' ? '→ RIGHT' : s === 'UP' ? '↑ UP' : '← LEFT'}
                </span>
              `).join(' <span style="color: var(--color-muted); font-size: 10px;">➔</span> ') : `<span style="font-size: 10px; color: var(--color-muted); font-style: italic;">No motion recorded yet</span>`}
            </div>
          </div>

          <div style="display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap;">
            <button class="minimal-btn primary-btn" id="btn-save-custom-seq" style="font-size: 11px; padding: 6px 14px;">
              Save as Unlock Sequence
            </button>
            <button class="minimal-btn secondary-btn" id="btn-save-custom-duress" style="font-size: 11px; padding: 6px 14px; color: var(--color-alert);">
              Save as Duress (Decoy)
            </button>
            <button class="minimal-btn secondary-btn" id="btn-clear-custom-rec" style="font-size: 11px; padding: 6px 12px;">
              Clear
            </button>
          </div>
        </div>

        <!-- Camera Face Code Lab & Save Pass -->
        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
          <div style="font-weight: 600; font-size: 13px; color: var(--color-text-pure); margin-bottom: 4px;">
            👁️ Optical Face Code (Choreography & Camera Pass)
          </div>
          <p style="font-size: 11px; color: var(--color-muted); margin: 0 0 12px 0;">
            Engages local hardware webcam for multi-step facial challenge-response. Test your webcam and customize your facial unlock choreography.
          </p>

          <!-- Current Enrolled Pass Summary -->
          <div style="background: #080c14; border: 1px solid var(--border-subtle); border-radius: 6px; padding: 10px; margin-bottom: 12px;">
            <div style="font-size: 10px; color: #00e5ff; font-weight: 700; margin-bottom: 4px; letter-spacing: 0.05em;">ACTIVE ENROLLED CAMERA PASS:</div>
            <div style="font-size: 11px; line-height: 1.8; color: var(--color-text-bright);">
              1. 🎯 <strong>Face Centering</strong>: Align head in optical reticle<br/>
              2. ↘️ <strong>Glance Challenge</strong>: <span style="color: #00ff9d; font-weight: 600;">${faceConfig.glanceLabel}</span><br/>
              3. 👁️ <strong>Ocular Cadence</strong>: <span style="color: #00ff9d; font-weight: 600;">${faceConfig.blinkLabel}</span>
            </div>
          </div>

          <!-- Customization Configuration Form -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; margin-bottom: 12px;">
            <div>
              <label style="font-size: 10px; color: var(--color-text-dim); display: block; margin-bottom: 4px;">STEP 2: GLANCE GESTURE</label>
              <select id="select-face-glance" class="minimal-input" style="font-size: 11px; padding: 6px 8px; width: 100%;">
                <option value="LOOK_RIGHT" ${faceConfig.glanceDirection === 'LOOK_RIGHT' ? 'selected' : ''}>Glance Down-Right (Default)</option>
                <option value="LOOK_LEFT" ${faceConfig.glanceDirection === 'LOOK_LEFT' ? 'selected' : ''}>Glance Left</option>
                <option value="LOOK_DOWN" ${faceConfig.glanceDirection === 'LOOK_DOWN' ? 'selected' : ''}>Nod Down</option>
              </select>
            </div>
            <div>
              <label style="font-size: 10px; color: var(--color-text-dim); display: block; margin-bottom: 4px;">STEP 3: BLINK CADENCE</label>
              <select id="select-face-blink" class="minimal-input" style="font-size: 11px; padding: 6px 8px; width: 100%;">
                <option value="2" ${faceConfig.blinkRequirement === 2 ? 'selected' : ''}>Double Blink Twice (2x - Default)</option>
                <option value="3" ${faceConfig.blinkRequirement === 3 ? 'selected' : ''}>Triple Blink (3x - High Security)</option>
              </select>
            </div>
          </div>

          <!-- Interactive Live Camera Test & Practice Reticle -->
          <div style="background: rgba(5, 10, 18, 0.9); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 12px; margin-bottom: 12px;">
            <div style="display: flex; gap: 16px; align-items: center; justify-content: center; flex-wrap: wrap;">
              
              <!-- Circular Camera Video Feed -->
              <div style="position: relative; width: 115px; height: 115px; flex-shrink: 0;">
                <video id="settings-face-video" autoplay playsinline muted style="width: 115px; height: 115px; border-radius: 50%; object-fit: cover; border: 2px solid #00e5ff; box-shadow: 0 0 16px rgba(0, 229, 255, 0.3); background: #000; display: block;"></video>
                <div style="position: absolute; inset: 0; border-radius: 50%; border: 1px dashed rgba(0,229,255,0.6); pointer-events: none;"></div>
              </div>

              <!-- Status and Controls -->
              <div style="flex: 1; min-width: 220px;">
                <div style="font-size: 10px; color: var(--color-text-dim); margin-bottom: 2px;">LIVE CAMERA TEST RETICLE:</div>
                <div id="settings-face-status-pill" style="font-size: 11px; color: var(--color-secure); font-weight: 700; margin-bottom: 8px;">
                  Camera Offline. Click 'Start Camera Test' to test.
                </div>

                <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                  <button class="minimal-btn primary-btn" id="btn-settings-engage-cam" style="font-size: 11px; padding: 6px 12px;">
                    📹 Start Camera Test
                  </button>
                  <button class="minimal-btn secondary-btn" id="btn-settings-test-glance" style="font-size: 11px; padding: 6px 10px;" title="Test glance step">
                    ↘️ Test Glance
                  </button>
                  <button class="minimal-btn secondary-btn" id="btn-settings-test-blink" style="font-size: 11px; padding: 6px 10px;" title="Test ocular blink step">
                    👁️ Test Blink
                  </button>
                  <button class="minimal-btn secondary-btn" id="btn-settings-reset-face" style="font-size: 11px; padding: 6px 10px;">
                    Reset
                  </button>
                </div>
              </div>

            </div>
          </div>

          <!-- Save Camera Face Pass Button -->
          <button class="minimal-btn primary-btn" id="btn-save-face-pass" style="width: 100%; font-size: 12px; padding: 8px 16px; font-weight: 700;">
            💾 Save Camera Face Pass
          </button>
        </div>

      </div>
    `;
  }

  // --- TAB 3: SENTINEL & MONITORING ---
  private renderSentinelTab(): string {
    const currentTier = networkSentinel.getTier();

    return `
      <div style="display: flex; flex-direction: column; gap: 18px;">
        
        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
          <div style="font-weight: 600; font-size: 13px; color: var(--color-text-pure); margin-bottom: 4px;">
            Sentinel Operational Security Tier
          </div>
          <p style="font-size: 11px; color: var(--color-muted); margin: 0 0 12px 0;">
            Dictates socket interception rules for process memory and browser networking hooks.
          </p>

          <div style="display: flex; gap: 10px;">
            <button class="minimal-btn ${currentTier === 'STRICT_AIRGAP' ? 'primary-btn' : 'secondary-btn'}" id="btn-tier-strict" style="flex: 1; padding: 10px; font-size: 11px; text-align: left;">
              <div style="font-weight: 700; color: #00ff9d;">Tier 1: Strict Air-Gap</div>
              <div style="font-size: 10px; opacity: 0.8; margin-top: 2px;">0 sockets, 0 LAN, 0% network egress permitted.</div>
            </button>

            <button class="minimal-btn ${currentTier === 'GUARDED_LAN' ? 'primary-btn' : 'secondary-btn'}" id="btn-tier-lan" style="flex: 1; padding: 10px; font-size: 11px; text-align: left;">
              <div style="font-weight: 700; color: #00e5ff;">Tier 2: Guarded LAN</div>
              <div style="font-size: 10px; opacity: 0.8; margin-top: 2px;">Local Wi-Fi permitted only for Air-Bridge sync.</div>
            </button>
          </div>
        </div>

        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
          <div style="font-weight: 600; font-size: 13px; color: var(--color-text-pure); margin-bottom: 4px;">
            Auto-Lock Idle Security Timer
          </div>
          <p style="font-size: 11px; color: var(--color-muted); margin: 0 0 10px 0;">
            Automatically zeroes active in-memory cryptographic keys when no user interaction is detected.
          </p>
          <div style="display: flex; gap: 8px;">
            <button class="minimal-btn ${authManager.getAutoLockTimeout() === 60 ? 'primary-btn' : 'secondary-btn'}" data-autolock="60" style="font-size: 11px; padding: 6px 12px;">1 Minute</button>
            <button class="minimal-btn ${authManager.getAutoLockTimeout() === 180 ? 'primary-btn' : 'secondary-btn'}" data-autolock="180" style="font-size: 11px; padding: 6px 12px;">3 Minutes</button>
            <button class="minimal-btn ${authManager.getAutoLockTimeout() === 300 ? 'primary-btn' : 'secondary-btn'}" data-autolock="300" style="font-size: 11px; padding: 6px 12px;">5 Minutes (Default)</button>
            <button class="minimal-btn ${authManager.getAutoLockTimeout() === 900 ? 'primary-btn' : 'secondary-btn'}" data-autolock="900" style="font-size: 11px; padding: 6px 12px;">15 Minutes</button>
          </div>
        </div>

      </div>
    `;
  }

  // --- TAB 4: THEME & APPEARANCE ---
  private renderAppearanceTab(): string {
    return `
      <div style="display: flex; flex-direction: column; gap: 18px;">
        
        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
          <div style="font-weight: 600; font-size: 13px; color: var(--color-text-pure); margin-bottom: 4px;">
            Typography & Font Family
          </div>
          <p style="font-size: 11px; color: var(--color-muted); margin: 0 0 10px 0;">
            Select visual typography for workspace notes, terminal radar HUD, and data grids.
          </p>
          <div style="display: flex; gap: 8px;">
            <button class="minimal-btn primary-btn" data-font="mono" style="flex: 1; font-family: monospace; font-size: 11px; padding: 8px;">
              JetBrains Mono (Tactical)
            </button>
            <button class="minimal-btn secondary-btn" data-font="sans" style="flex: 1; font-family: sans-serif; font-size: 11px; padding: 8px;">
              Inter / Outfit (Modern)
            </button>
            <button class="minimal-btn secondary-btn" data-font="system" style="flex: 1; font-family: -apple-system, system-ui; font-size: 11px; padding: 8px;">
              System Native
            </button>
          </div>
        </div>

        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 14px;">
          <div style="font-weight: 600; font-size: 13px; color: var(--color-text-pure); margin-bottom: 4px;">
            Global UI Accent Theme
          </div>
          <p style="font-size: 11px; color: var(--color-muted); margin: 0 0 10px 0;">
            Switches primary phosphor glow, border styling, and active highlight colors.
          </p>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <button class="minimal-btn secondary-btn" data-accent="#00ff9d" style="color: #00ff9d; border-color: #00ff9d; font-size: 11px; padding: 8px;">
              🟢 Emerald Tactical (Default)
            </button>
            <button class="minimal-btn secondary-btn" data-accent="#00e5ff" style="color: #00e5ff; border-color: #00e5ff; font-size: 11px; padding: 8px;">
              🔵 Cyan Cyberpunk
            </button>
            <button class="minimal-btn secondary-btn" data-accent="#fbbf24" style="color: #fbbf24; border-color: #fbbf24; font-size: 11px; padding: 8px;">
              🟡 Amber Terminal
            </button>
            <button class="minimal-btn secondary-btn" data-accent="#ffffff" style="color: #ffffff; border-color: #ffffff; font-size: 11px; padding: 8px;">
              ⚪ Obsidian Monolith
            </button>
          </div>
        </div>

      </div>
    `;
  }

  public attachEvents(): void {
    if (!this.isOpen) return;

    // Close button & backdrop
    document.getElementById('btn-close-settings-modal')?.addEventListener('click', () => this.close());
    document.getElementById('settings-modal-overlay')?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).id === 'settings-modal-overlay') {
        this.close();
      }
    });

    // Tab buttons
    document.querySelectorAll('[data-settings-tab]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const tab = (e.currentTarget as HTMLElement).getAttribute('data-settings-tab') as SettingsTab;
        if (tab) {
          this.activeTab = tab;
          this.statusMessage = null;
          this.onStateChange();
        }
      });
    });

    // Tab 1: Rotate Master Passphrase
    document.getElementById('btn-save-master-pass')?.addEventListener('click', async () => {
      const curr = (document.getElementById('input-curr-pass') as HTMLInputElement)?.value;
      const newP = (document.getElementById('input-new-pass') as HTMLInputElement)?.value;
      const conf = (document.getElementById('input-confirm-pass') as HTMLInputElement)?.value;

      if (!curr || !newP || !conf) {
        this.statusMessage = 'All three password fields are required.';
        this.statusType = 'ALERT';
        this.onStateChange();
        return;
      }
      if (newP !== conf) {
        this.statusMessage = 'New passphrase and confirmation do not match.';
        this.statusType = 'ALERT';
        this.onStateChange();
        return;
      }
      if (newP.length < 4) {
        this.statusMessage = 'New passphrase must be at least 4 characters long.';
        this.statusType = 'ALERT';
        this.onStateChange();
        return;
      }

      const res = await authManager.changeMasterPassphrase(curr, newP);
      if (res.success) {
        this.statusMessage = 'Master passphrase rotated successfully! Vault re-keyed.';
        this.statusType = 'SUCCESS';
      } else {
        this.statusMessage = res.error || 'Failed to rotate passphrase.';
        this.statusType = 'ALERT';
      }
      this.onStateChange();
    });

    // Tab 1: Copy Secret
    document.getElementById('btn-copy-totp-secret')?.addEventListener('click', () => {
      navigator.clipboard.writeText(this.currentTotpSecret);
      this.statusMessage = '2FA Secret copied to clipboard!';
      this.statusType = 'SUCCESS';
      this.onStateChange();
    });

    // Tab 1: Regen Secret
    document.getElementById('btn-regen-totp-secret')?.addEventListener('click', async () => {
      const newSecret = TotpEngine.generateSecret();
      this.currentTotpSecret = newSecret;
      authManager.setVaultTotpSecret(newSecret);
      await this.generateQrCode();
      this.statusMessage = 'Generated new 2FA seed. Scan the new QR code with your phone.';
      this.statusType = 'INFO';
      this.onStateChange();
    });

    // Tab 1: Test & Activate TOTP
    document.getElementById('btn-test-totp-code')?.addEventListener('click', async () => {
      const code = (document.getElementById('input-test-totp') as HTMLInputElement)?.value || '';
      const verified = await TotpEngine.verifyCode(code, this.currentTotpSecret);
      if (verified.valid) {
        this.statusMessage = '✓ 2FA Code Verified! Google Authenticator is fully synced.';
        this.statusType = 'SUCCESS';
      } else {
        this.statusMessage = verified.reason || 'Verification failed. Make sure your phone clock is synced.';
        this.statusType = 'ALERT';
      }
      this.onStateChange();
    });

    // Tab 1: Save Decoy Passphrase
    document.getElementById('btn-save-decoy-pass')?.addEventListener('click', () => {
      const decoy = (document.getElementById('input-decoy-pass') as HTMLInputElement)?.value.trim();
      if (decoy) {
        authManager.setDecoyPassphrase(decoy);
        this.decoyPass = decoy;
        this.statusMessage = `Plausible Deniability Decoy passphrase saved: '${decoy}'`;
        this.statusType = 'SUCCESS';
        this.onStateChange();
      }
    });

    // Tab 2: Preset gestures
    document.getElementById('btn-preset-seq-1')?.addEventListener('click', () => {
      motionPasswordEngine.saveConfig(['DOWN', 'RIGHT'], ['UP', 'UP']);
      this.statusMessage = 'Gesture sequence set to: Down ➔ Right (Duress: Up ➔ Up)';
      this.statusType = 'SUCCESS';
      this.onStateChange();
    });
    document.getElementById('btn-preset-seq-2')?.addEventListener('click', () => {
      motionPasswordEngine.saveConfig(['RIGHT', 'DOWN', 'LEFT'], ['UP', 'UP']);
      this.statusMessage = 'Gesture sequence set to: Right ➔ Down ➔ Left';
      this.statusType = 'SUCCESS';
      this.onStateChange();
    });
    document.getElementById('btn-preset-seq-3')?.addEventListener('click', () => {
      motionPasswordEngine.saveConfig(['LEFT', 'UP', 'RIGHT'], ['DOWN', 'DOWN']);
      this.statusMessage = 'Gesture sequence set to: Left ➔ Up ➔ Right';
      this.statusType = 'SUCCESS';
      this.onStateChange();
    });

    // Tab 2: Custom Gesture Recording Pad
    const recPad = document.getElementById('settings-motion-pad');
    if (recPad) {
      recPad.addEventListener('pointerdown', (e) => {
        try { recPad.setPointerCapture(e.pointerId); } catch {}
        this.settingStartPos = { x: e.clientX, y: e.clientY };
      });
      recPad.addEventListener('pointermove', (e) => {
        if (!this.settingStartPos) return;
        const dx = e.clientX - this.settingStartPos.x;
        const dy = e.clientY - this.settingStartPos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist >= 28) {
          let dir: GestureDirection;
          if (Math.abs(dx) > Math.abs(dy)) {
            dir = dx > 0 ? 'RIGHT' : 'LEFT';
          } else {
            dir = dy > 0 ? 'DOWN' : 'UP';
          }
          const last = this.recordedSettingSteps[this.recordedSettingSteps.length - 1];
          if (last !== dir) {
            this.recordedSettingSteps.push(dir);
            this.settingStartPos = { x: e.clientX, y: e.clientY };
            const pills = document.getElementById('settings-detected-pills');
            if (pills) {
              pills.innerHTML = this.recordedSettingSteps.map(s => `
                <span style="background: rgba(0,255,157,0.25); border: 1px solid #00ff9d; color: #00ff9d; font-size: 10px; padding: 2px 8px; border-radius: 4px; font-weight: 700;">
                  ${s === 'DOWN' ? '↓ DOWN' : s === 'RIGHT' ? '→ RIGHT' : s === 'UP' ? '↑ UP' : '← LEFT'}
                </span>
              `).join(' <span style="color: var(--color-muted); font-size: 10px;">➔</span> ');
            }
          }
        }
      });
      recPad.addEventListener('pointerup', () => {
        this.settingStartPos = null;
      });
    }

    document.getElementById('btn-save-custom-seq')?.addEventListener('click', () => {
      if (this.recordedSettingSteps.length < 2) {
        this.statusMessage = 'Custom sequence requires at least 2 directional motions.';
        this.statusType = 'ALERT';
        this.onStateChange();
        return;
      }
      const currentConfig = motionPasswordEngine.getFingerConfig();
      motionPasswordEngine.saveConfig([...this.recordedSettingSteps], currentConfig.duressSequence);
      this.statusMessage = `New Genuine Unlock Sequence saved: [${this.recordedSettingSteps.join(' ➔ ')}]`;
      this.statusType = 'SUCCESS';
      this.onStateChange();
    });

    document.getElementById('btn-save-custom-duress')?.addEventListener('click', () => {
      if (this.recordedSettingSteps.length < 2) {
        this.statusMessage = 'Custom duress sequence requires at least 2 directional motions.';
        this.statusType = 'ALERT';
        this.onStateChange();
        return;
      }
      const currentConfig = motionPasswordEngine.getFingerConfig();
      motionPasswordEngine.saveConfig(currentConfig.sequence, [...this.recordedSettingSteps]);
      this.statusMessage = `New Duress Decoy Sequence saved: [${this.recordedSettingSteps.join(' ➔ ')}]`;
      this.statusType = 'SUCCESS';
      this.onStateChange();
    });

    document.getElementById('btn-clear-custom-rec')?.addEventListener('click', () => {
      this.recordedSettingSteps = [];
      const pills = document.getElementById('settings-detected-pills');
      if (pills) pills.innerHTML = '<span style="font-size: 10px; color: var(--color-muted); font-style: italic;">No motion recorded yet</span>';
      this.statusMessage = 'Recorded gesture buffer cleared.';
      this.statusType = 'INFO';
      this.onStateChange();
    });

    // Tab 2: Camera Face Code Enrollment Lab & Save Pass
    const btnSettingsCam = document.getElementById('btn-settings-engage-cam');
    btnSettingsCam?.addEventListener('click', async () => {
      const video = document.getElementById('settings-face-video') as HTMLVideoElement;
      if (video) {
        if (motionPasswordEngine.isCameraActive()) {
          motionPasswordEngine.stopCameraFaceCode();
          btnSettingsCam.textContent = '📹 Start Camera Test';
          btnSettingsCam.classList.remove('active');
          const pill = document.getElementById('settings-face-status-pill');
          if (pill) pill.textContent = 'Camera Deactivated.';
        } else {
          try {
            await motionPasswordEngine.startCameraFaceCode(video);
            btnSettingsCam.textContent = '⏹️ Stop Camera';
            btnSettingsCam.classList.add('active');
            const pill = document.getElementById('settings-face-status-pill');
            if (pill) pill.textContent = 'Step 1/3: Align Face in Reticle';
          } catch {
            this.statusMessage = 'Webcam hardware unavailable or permission denied.';
            this.statusType = 'ALERT';
            this.onStateChange();
          }
        }
      }
    });

    document.getElementById('btn-settings-test-glance')?.addEventListener('click', () => {
      motionPasswordEngine.registerFaceGlance();
      const pill = document.getElementById('settings-face-status-pill');
      if (pill) {
        const stepIdx = motionPasswordEngine.getCurrentFaceStepIndex();
        pill.textContent = stepIdx === 2
          ? 'Step 2 Verified: Glance Confirmed ➔ Step 3: Blink Eyes'
          : `Step ${stepIdx + 1}/3: Test gesture`;
      }
    });

    document.getElementById('btn-settings-test-blink')?.addEventListener('click', () => {
      motionPasswordEngine.registerFaceBlink();
      const pill = document.getElementById('settings-face-status-pill');
      if (pill) {
        const stepIdx = motionPasswordEngine.getCurrentFaceStepIndex();
        pill.textContent = stepIdx >= 3
          ? '✓ Authorization Test Succeeded! Face Pass Verified.'
          : `Step 3: Blink registered (Step ${stepIdx + 1}/3)`;
      }
    });

    document.getElementById('btn-settings-reset-face')?.addEventListener('click', () => {
      motionPasswordEngine.resetFaceCode();
      const pill = document.getElementById('settings-face-status-pill');
      if (pill) pill.textContent = 'Face Code reset to Step 1/3: Centering.';
    });

    document.getElementById('btn-save-face-pass')?.addEventListener('click', () => {
      const glanceSel = (document.getElementById('select-face-glance') as HTMLSelectElement)?.value as 'LOOK_RIGHT' | 'LOOK_LEFT' | 'LOOK_DOWN';
      const blinkSel = parseInt((document.getElementById('select-face-blink') as HTMLSelectElement)?.value || '2', 10);
      motionPasswordEngine.saveFaceConfig(glanceSel || 'LOOK_RIGHT', blinkSel || 2);
      this.statusMessage = `✓ Camera Face Pass saved! Enrolled: ${motionPasswordEngine.getFaceConfig().glanceLabel} + ${motionPasswordEngine.getFaceConfig().blinkLabel}`;
      this.statusType = 'SUCCESS';
      this.onStateChange();
    });

    // Tab 3: Tiers
    document.getElementById('btn-tier-strict')?.addEventListener('click', () => {
      networkSentinel.setTier('STRICT_AIRGAP');
      this.statusMessage = 'Sentinel operational mode: Strict Air-Gap (0 network permitted)';
      this.statusType = 'SUCCESS';
      this.onStateChange();
    });
    document.getElementById('btn-tier-lan')?.addEventListener('click', () => {
      networkSentinel.setTier('GUARDED_LAN');
      this.statusMessage = 'Sentinel operational mode: Guarded LAN (Air-Bridge local sync only)';
      this.statusType = 'INFO';
      this.onStateChange();
    });

    // Tab 3: Auto-Lock Idle Inactivity Timer
    document.querySelectorAll('[data-autolock]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const sec = parseInt((e.currentTarget as HTMLElement).getAttribute('data-autolock') || '300', 10);
        authManager.setAutoLockTimeout(sec);
        this.statusMessage = `Auto-lock inactivity timer set to ${Math.floor(sec / 60)} minute(s).`;
        this.statusType = 'SUCCESS';
        this.onStateChange();
      });
    });

    // Tab 4: Font
    document.querySelectorAll('[data-font]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const font = (e.currentTarget as HTMLElement).getAttribute('data-font');
        if (font === 'mono') {
          document.documentElement.style.setProperty('--font-ui', '"JetBrains Mono", monospace');
          document.documentElement.style.setProperty('--font-mono', '"JetBrains Mono", monospace');
        } else if (font === 'sans') {
          document.documentElement.style.setProperty('--font-ui', '"Inter", "Outfit", -apple-system, sans-serif');
          document.documentElement.style.setProperty('--font-mono', '"JetBrains Mono", monospace');
        } else {
          document.documentElement.style.setProperty('--font-ui', '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif');
          document.documentElement.style.setProperty('--font-mono', 'monospace');
        }
        try { localStorage.setItem('vault_font_choice', font || 'mono'); } catch {}
        this.statusMessage = 'Typography updated across vault interface';
        this.statusType = 'SUCCESS';
        this.onStateChange();
      });
    });

    // Tab 4: Accent
    document.querySelectorAll('[data-accent]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const accent = (e.currentTarget as HTMLElement).getAttribute('data-accent');
        if (accent) {
          document.documentElement.style.setProperty('--color-secure', accent);
          document.documentElement.style.setProperty('--color-secure-dim', accent);
          document.documentElement.style.setProperty('--color-secure-glow', `${accent}26`);
          document.documentElement.style.setProperty('--color-text-pure', accent);
          try { localStorage.setItem('vault_accent_choice', accent); } catch {}
          this.statusMessage = 'Theme accent phosphor color updated';
          this.statusType = 'SUCCESS';
          this.onStateChange();
        }
      });
    });
  }
}
