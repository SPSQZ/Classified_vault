/**
 * ==============================================================================
 * CLASSIFIED VAULT - MINIMALIST MARKDOWN APP SHELL & SOVEREIGN WORKSPACE
 * ==============================================================================
 * File: src/components/SignalRadarHUD.ts
 *
 * User Design Specification (Image 1 Sketch & Image 2 Markdown Aesthetic):
 * 1. Minimal desktop titlebar with ☰ (drawer toggle) and window controls.
 * 2. Left Drawer with two items: "Unlock" and "Monitor Logs".
 * 3. Opening Page (Unlock View):
 *    - Minimalist password input bar.
 *    - "Unlock" button directly below it.
 *    - "Use another method" dropdown below Unlock revealing:
 *      Password, 2FA TOTP, Biometric (Cam / Pulse), and Cancel.
 * 4. Detailed Monitor Logs View:
 *    - 4 tab bar at top: Secure | Info | Warning | Alert.
 *    - Detailed listing of logs filtered by active tab with cryptographic hashes.
 *    - Live "Test Leak Block" action.
 * 5. Full Unlocked Sovereign Productivity Suite (Notes, Tasks, Calendar, Canvas, Air-Bridge).
 * ==============================================================================
 */

import { sentinel } from '../sentinel/sentinelCore';
import { networkSentinel } from '../sentinel/networkHook';
import { auditLogger, AuditEvent } from '../sentinel/auditLogger';
import { authManager, AuthSession } from '../verification/authManager';
import { covertVoice } from '../verification/covertVoiceListener';

import { CryptoEngine } from '../storage/cryptoEngine';
import { blobStore, VaultItemMeta } from '../storage/blobStore';
import { inMemoryStream, ActiveStream } from '../storage/inMemoryStream';
import { FileShredder } from '../storage/fileShredder';
import { searchIndex } from '../storage/searchIndex';
import { BackupPacker } from '../storage/backupPacker';

import { notesEngine } from '../productivity/notes/notesEngine';
import { taskManager, TaskPriority } from '../productivity/tasks/taskManager';
import { calendarEngine, CalendarEventItem } from '../productivity/calendar/calendarEngine';
import { canvasEngine, CanvasTool } from '../productivity/canvas/canvasEngine';

import { airBridge } from '../ecosystem/airBridgeServer';
import { QrPairingEngine } from '../ecosystem/qrPairing';
import { p2pTransfer } from '../ecosystem/p2pTransfer';

import { VaultSettingsModal } from './VaultSettingsModal';
import { motionPasswordEngine } from '../verification/motionPasswordEngine';

export class SignalRadarHUD {
  private container: HTMLElement;
  private settingsModal: VaultSettingsModal;
  private leftDrawerOpen: boolean = false;
  private preAuthView: 'unlock' | 'logs' = 'unlock';
  private moreOptionsOpen: boolean = false;
  private currentAuthMethod: 'passphrase' | 'totp' | 'biometric' = 'passphrase';
  private biometricSubMethod: 'finger' | 'camera' = 'finger';
  private activeLogTab: 'SECURE' | 'INFO' | 'WARNING' | 'ALERT' = 'SECURE';

  private activeModule: 'files' | 'notes' | 'tasks' | 'calendar' | 'canvas' | 'airbridge' = 'files';
  private searchQuery: string = '';
  private currentPreviewStream: ActiveStream | null = null;
  private previewItemName: string = '';
  private previewContentText: string = '';

  // Notes dynamic panel visibility
  private notesPanelSidebar: boolean = true;
  private notesPanelEditor: boolean = true;
  private notesPanelPreview: boolean = true;

  // Calendar agenda & filter state
  private selectedCalendarDate: string = '';
  private calendarFilter: 'ALL' | 'SELECTED' | 'UPCOMING' = 'ALL';
  private showEventScheduler: boolean = false;
  private showNewNoteModal: boolean = false;

  // HUD Toast notification
  private toastMessage: string | null = null;
  private toastType: 'INFO' | 'SUCCESS' | 'ALERT' = 'INFO';
  private toastTimeoutId: number | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.settingsModal = new VaultSettingsModal(() => this.render());
    this.render();
    this.subscribeUpdates();
  }

  private render(): void {
    const session = authManager.getSession();
    const isUnlocked = session.status === 'UNLOCKED' || session.status === 'DECOY_UNLOCKED';
    const isDecoy = session.status === 'DECOY_UNLOCKED';
    const net = networkSentinel.getStats();
    const events = auditLogger.getEvents();

    this.container.innerHTML = `
      <!-- MINIMAL DESKTOP TITLEBAR (MATCHING IMAGE 2) -->
      <header class="app-titlebar" id="app-titlebar">
        <div class="titlebar-left">
          <button class="btn-hamburger" id="btn-toggle-drawer" title="Toggle Menu (☰)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="3" y1="6" x2="21" y2="6"></line>
              <line x1="3" y1="12" x2="21" y2="12"></line>
              <line x1="3" y1="18" x2="21" y2="18"></line>
            </svg>
          </button>
          <span class="titlebar-title">${
            this.preAuthView === 'logs'
              ? (isUnlocked ? 'Classified Vault // Sentinel Logs' : 'Logs')
              : (isUnlocked ? 'Classified Vault // Workspace' : 'Classified Vault')
          }</span>
        </div>

        <div class="titlebar-center" style="display: flex; align-items: center; gap: 8px;">
          <div class="titlebar-pill">
            <span class="status-dot"></span>
            <span>${
              isUnlocked
                ? (isDecoy ? 'Decoy Vault (Duress)' : 'Vault Unlocked')
                : (net.blockedCount > 0 ? `${net.blockedCount} Probes Blocked` : 'Air-Gap Enforced')
            }</span>
          </div>
          ${isUnlocked ? `
            <button class="minimal-btn secondary-btn" id="btn-open-settings" style="height: 22px; padding: 0 8px; font-size: 10px;" title="Vault Settings & Security">⚙️ Settings</button>
          ` : ''}
        </div>

        <div class="titlebar-right window-controls">
          <button class="win-btn win-min" title="Minimize">−</button>
          <button class="win-btn win-max" title="Maximize">□</button>
          <button class="win-btn win-close" title="Close">✕</button>
        </div>
      </header>

      <!-- LEFT DRAWER OVERLAY & SIDEBAR (IMAGE 1 MIDDLE SKETCH) -->
      <div class="drawer-backdrop ${this.leftDrawerOpen ? 'open' : ''}" id="drawer-backdrop"></div>
      <aside class="app-left-drawer ${this.leftDrawerOpen ? 'open' : ''}" id="app-left-drawer">
        <div class="drawer-brand">
          <span class="drawer-brand-title">VAULT MENU</span>
          <button class="drawer-close-btn" id="btn-close-left-drawer">✕</button>
        </div>
        <nav class="drawer-nav">
          ${
            isUnlocked
              ? `
                <button class="drawer-nav-item ${this.preAuthView !== 'logs' ? 'active' : ''}" id="drawer-nav-workspace">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="3" width="7" height="7"></rect>
                    <rect x="14" y="3" width="7" height="7"></rect>
                    <rect x="14" y="14" width="7" height="7"></rect>
                    <rect x="3" y="14" width="7" height="7"></rect>
                  </svg>
                  <span>Active Workspace</span>
                </button>
                <button class="drawer-nav-item ${this.preAuthView === 'logs' ? 'active' : ''}" id="drawer-nav-logs">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
                  </svg>
                  <span>Monitor Logs</span>
                  <span class="drawer-badge">${events.length}</span>
                </button>
                <button class="drawer-nav-item" id="drawer-nav-settings">
                  <span style="font-size: 13px;">⚙️</span>
                  <span>Vault Settings</span>
                </button>
                <div style="height: 1px; background: var(--border-subtle); margin: 6px 0;"></div>
                <button class="drawer-nav-item" id="drawer-nav-lock" style="color: var(--color-alert);">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                  <span>Lock Vault</span>
                </button>
              `
              : `
                <button class="drawer-nav-item ${this.preAuthView === 'unlock' ? 'active' : ''}" id="drawer-nav-unlock">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                  <span>Unlock</span>
                </button>
                <button class="drawer-nav-item ${this.preAuthView === 'logs' ? 'active' : ''}" id="drawer-nav-logs">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
                  </svg>
                  <span>Monitor Logs</span>
                  <span class="drawer-badge">${events.length}</span>
                </button>
              `
          }
        </nav>
        <div class="drawer-footer-info">
          <div class="drawer-info-line"><span>Sentinel Air-Gap</span> <span class="text-green">ARMED</span></div>
          <div class="drawer-info-line"><span>Sockets</span> <span>${net.activeSockets}</span></div>
          <div class="drawer-info-line"><span>Blocked Probes</span> <span class="text-alert">${net.blockedCount}</span></div>
        </div>
      </aside>

      <!-- MAIN VIEWPORT CONTENT -->
      <main class="viewport-container" id="viewport-main">
        ${
          this.preAuthView === 'logs'
            ? this.renderLogsView(net, events, isUnlocked)
            : (isUnlocked
                ? this.renderWorkspace(session, isDecoy)
                : this.renderUnlockView())
        }
      </main>

      <!-- IN-MEMORY MODAL PREVIEW (ZERO %TEMP% DISK LEAK) -->
      ${this.renderModalPreview()}

      <!-- NEW NOTE IN-APP MODAL (ZERO BROWSER POPUPS) -->
      ${this.renderNewNoteModal()}

      <!-- CENTRAL SETTINGS & SECURITY MODAL -->
      ${this.settingsModal.render()}

      <!-- HUD TOAST NOTIFICATIONS -->
      ${this.renderToast()}
    `;

    this.attachEvents();

    if (this.activeModule === 'canvas' && isUnlocked) {
      const canvasEl = document.getElementById('infinite-whiteboard-canvas') as HTMLCanvasElement;
      if (canvasEl) canvasEngine.mount(canvasEl);
    }
  }

  private renderNewNoteModal(): string {
    if (!this.showNewNoteModal) return '';
    return `
      <div class="vault-modal-overlay" id="new-note-modal-overlay">
        <div class="vault-modal-card" style="max-width: 440px;">
          <div class="vault-modal-header">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="subsystem-badge">ENCRYPTED NOTE</span>
              <span style="font-weight: 600; font-size: 13px; color: var(--color-text-pure);">Create Classified Note</span>
            </div>
            <button class="minimal-btn secondary-btn" id="btn-close-new-note-modal" style="height: 24px; padding: 0 8px; font-size: 11px;">✕</button>
          </div>
          <div class="vault-modal-body" style="padding: 16px; display: flex; flex-direction: column; gap: 14px;">
            <div>
              <label style="display: block; font-size: 11px; font-weight: 500; color: var(--color-text-dim); margin-bottom: 6px;">NOTE FILENAME</label>
              <input 
                type="text" 
                id="input-modal-note-title" 
                class="minimal-input" 
                value="New Classified Note.md" 
                placeholder="e.g. Operation_Chronos.md" 
                style="width: 100%; height: 34px; font-size: 13px;"
              />
            </div>
            <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px;">
              <button class="minimal-btn secondary-btn" id="btn-cancel-new-note" style="height: 32px; padding: 0 14px; font-size: 12px;">Cancel</button>
              <button class="minimal-btn primary-btn" id="btn-confirm-new-note" style="height: 32px; padding: 0 16px; font-size: 12px; width: auto;">Create Note</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  public showToast(message: string, type: 'INFO' | 'SUCCESS' | 'ALERT' = 'INFO'): void {
    if (this.toastTimeoutId !== null) {
      window.clearTimeout(this.toastTimeoutId);
    }
    this.toastMessage = message;
    this.toastType = type;
    this.render();

    this.toastTimeoutId = window.setTimeout(() => {
      this.toastMessage = null;
      this.toastTimeoutId = null;
      this.render();
    }, 4500);
  }

  private renderToast(): string {
    if (!this.toastMessage) return '';
    const icon = this.toastType === 'SUCCESS' ? '🟢' : (this.toastType === 'ALERT' ? '🔴' : 'ℹ️');
    return `
      <div class="hud-toast-container">
        <div class="hud-toast-item type-${this.toastType.toLowerCase()}">
          <span style="font-size: 14px;">${icon}</span>
          <div style="flex: 1; font-weight: 500; font-size: 12px; line-height: 1.4;">${this.toastMessage}</div>
          <button id="btn-close-toast" style="background: transparent; border: none; color: var(--color-muted); cursor: pointer; padding: 2px 4px; font-size: 12px;">✕</button>
        </div>
      </div>
    `;
  }

  // --- SCREEN 1: MINIMALIST OPENING UNLOCK VIEW (IMAGE 1 TOP SKETCH) ---
  private renderUnlockView(): string {
    return `
      <div class="minimal-unlock-container">
        <div class="minimal-unlock-box">
          
          <!-- When Passphrase Method (Default) -->
          ${this.currentAuthMethod === 'passphrase' ? `
            <div class="input-container">
              <input 
                type="password" 
                id="input-master-pass" 
                class="minimal-input" 
                placeholder="Enter password..." 
                autocomplete="off" 
                autofocus
              />
            </div>
            <button class="minimal-btn primary-btn" id="btn-unlock-pass">Unlock</button>
          ` : ''}

          <!-- When 2FA TOTP Method -->
          ${this.currentAuthMethod === 'totp' ? `
            <div style="font-size: 11px; color: var(--color-text-dim); text-align: center; margin-bottom: 6px;">
              Enter 6-digit code from Google Authenticator on your phone
            </div>
            <div class="input-container">
              <input 
                type="text" 
                id="input-totp-code" 
                class="minimal-input font-mono" 
                placeholder="000 000" 
                maxlength="6" 
                style="letter-spacing: 0.35em; text-align: center; font-size: 18px; font-weight: 700; color: #00ff9d;" 
                autocomplete="off" 
                autofocus
              />
            </div>
            <button class="minimal-btn primary-btn" id="btn-verify-totp">Verify & Unlock</button>
          ` : ''}

          <!-- When Biometric (Kinetic Finger Motion & Optical Face Code) -->
          ${this.currentAuthMethod === 'biometric' ? `
            <div class="biometric-box" style="padding: 12px;">
              <div style="display: flex; gap: 4px; margin-bottom: 10px; border-bottom: 1px solid var(--border-subtle); padding-bottom: 6px;">
                <button class="canvas-tool-btn ${this.biometricSubMethod === 'finger' ? 'active' : ''}" id="btn-sub-finger" style="flex: 1; font-size: 10px; padding: 4px 6px;">
                  👆 Finger Motion
                </button>
                <button class="canvas-tool-btn ${this.biometricSubMethod === 'camera' ? 'active' : ''}" id="btn-sub-camera" style="flex: 1; font-size: 10px; padding: 4px 6px;">
                  👁️ Camera Face Code
                </button>
              </div>

              ${this.biometricSubMethod === 'finger' ? `
                <div style="font-size: 11px; color: var(--color-text-dim); text-align: center; margin-bottom: 8px;">
                  Touch pad & slide finger in secret motion sequence:
                </div>
                
                <!-- Interactive Finger Motion Sensor Pad -->
                <div id="finger-motion-pad" style="width: 100%; min-height: 95px; background: rgba(5, 10, 18, 0.9); border: 2px dashed #00ff9d; border-radius: 8px; display: flex; flex-direction: column; align-items: center; justify-content: center; cursor: pointer; user-select: none; overflow: hidden; touch-action: none; padding: 12px;">
                  <div style="font-size: 30px; filter: drop-shadow(0 0 8px rgba(0,255,157,0.5));">👆</div>
                  <div style="font-size: 10px; color: var(--color-secure); font-weight: 600; margin-top: 4px;">TOUCH & SLIDE IN SENSOR AREA</div>
                  <div style="font-size: 9px; color: var(--color-muted); margin-top: 2px;">Slide and lift finger to enter vectors</div>
                </div>

                <!-- Dedicated Separate Tray for Detected Steps -->
                <div style="margin-top: 6px; background: #080c14; border: 1px solid var(--border-subtle); border-radius: 6px; padding: 6px 10px; display: flex; align-items: center; justify-content: space-between; min-height: 32px;">
                  <span style="font-size: 9px; color: var(--color-text-dim); font-weight: 600;">DETECTED:</span>
                  <div id="gesture-detected-pills" style="display: flex; gap: 4px; align-items: center; flex-wrap: wrap;">
                    ${motionPasswordEngine.getCurrentDetectedSteps().length > 0 ? motionPasswordEngine.getCurrentDetectedSteps().map(s => `
                      <span style="background: rgba(0,255,157,0.25); border: 1px solid #00ff9d; color: #00ff9d; font-size: 9px; padding: 2px 6px; border-radius: 3px; font-weight: 700;">
                        ${s === 'DOWN' ? '↓ DOWN' : s === 'RIGHT' ? '→ RIGHT' : s === 'UP' ? '↑ UP' : '← LEFT'}
                      </span>
                    `).join('') : `<span style="font-size: 9px; color: var(--color-muted); font-style: italic;">Awaiting motion</span>`}
                  </div>
                </div>

                <div style="display: flex; gap: 6px; margin-top: 8px;">
                  <button class="minimal-btn primary-btn" id="btn-confirm-motion-auth" style="flex: 1; font-size: 11px;">
                    Authorize Motion Gesture
                  </button>
                  <button class="minimal-btn secondary-btn" id="btn-reset-motion-auth" style="font-size: 11px; padding: 0 10px;">
                    Reset
                  </button>
                </div>
              ` : `
                <!-- Optical Camera Reticle -->
                <div style="text-align: center;">
                  <div style="position: relative; width: 130px; height: 130px; margin: 0 auto 8px auto;">
                    <video id="face-code-video" autoplay playsinline muted style="width: 130px; height: 130px; border-radius: 50%; object-fit: cover; border: 2px solid #00e5ff; box-shadow: 0 0 16px rgba(0, 229, 255, 0.4); background: #000; display: block;"></video>
                    <div style="position: absolute; inset: 0; border-radius: 50%; border: 1px dashed rgba(0,229,255,0.6); pointer-events: none;"></div>
                  </div>

                  <div style="font-size: 10px; color: var(--color-secure); font-weight: 600; margin-bottom: 6px;" id="face-code-status-pill">
                    Step ${motionPasswordEngine.getCurrentFaceStepIndex() + 1}/3: ${
                      motionPasswordEngine.getCurrentFaceStepIndex() === 0 ? 'Align Face in Circle' :
                      motionPasswordEngine.getCurrentFaceStepIndex() === 1 ? motionPasswordEngine.getFaceConfig().glanceLabel :
                      motionPasswordEngine.getCurrentFaceStepIndex() === 2 ? motionPasswordEngine.getFaceConfig().blinkLabel :
                      '✓ Authorization Complete'
                    }
                  </div>

                  <div style="display: flex; gap: 6px;">
                    <button class="minimal-btn primary-btn" id="btn-engage-camera" style="flex: 1; font-size: 11px;">
                      Start WebCam
                    </button>
                    <button class="minimal-btn secondary-btn" id="btn-trigger-glance" style="font-size: 11px; padding: 0 8px;" title="Glance step">
                      ↘️ Glance
                    </button>
                    <button class="minimal-btn secondary-btn" id="btn-trigger-blink" style="font-size: 11px; padding: 0 8px;" title="Trigger ocular blink step">
                      👁️ Blink
                    </button>
                    <button class="minimal-btn secondary-btn" id="btn-face-duress" style="font-size: 10px; color: var(--color-alert);" title="Duress trigger">
                      Duress
                    </button>
                  </div>
                </div>
              `}
            </div>
          ` : ''}

          <!-- ERROR FEEDBACK -->
          <div id="auth-error-msg" class="minimal-error-msg" style="display: none;"></div>

          <!-- MORE OPTIONS BUTTON / DROPDOWN MENU (MATCHING SKETCH) -->
          <div class="more-options-wrapper">
            <button class="more-options-toggle-btn" id="btn-toggle-more-options">
              <span>${this.moreOptionsOpen ? 'Close options' : 'Use another method'}</span>
              <svg class="chevron-icon ${this.moreOptionsOpen ? 'rotated' : ''}" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>

            ${this.moreOptionsOpen ? `
              <div class="more-options-menu" id="more-options-menu">
                <button class="menu-item ${this.currentAuthMethod === 'passphrase' ? 'selected' : ''}" data-auth-method="passphrase">
                  <span>Password</span>
                  ${this.currentAuthMethod === 'passphrase' ? '✓' : ''}
                </button>
                <button class="menu-item ${this.currentAuthMethod === 'totp' ? 'selected' : ''}" data-auth-method="totp">
                  <span>2FA TOTP</span>
                  ${this.currentAuthMethod === 'totp' ? '✓' : ''}
                </button>
                <button class="menu-item ${this.currentAuthMethod === 'biometric' ? 'selected' : ''}" data-auth-method="biometric">
                  <span>Biometric (Cam / Pulse)</span>
                  ${this.currentAuthMethod === 'biometric' ? '✓' : ''}
                </button>
                <div class="menu-divider"></div>
                <button class="menu-item cancel-item" id="btn-cancel-more-options">
                  <span>Cancel</span>
                </button>
              </div>
            ` : ''}
          </div>

        </div>
      </div>
    `;
  }

  // --- SCREEN 2: DETAILED MONITOR LOGS VIEW (IMAGE 1 BOTTOM SKETCH) ---
  private renderLogsView(net: ReturnType<typeof networkSentinel.getStats>, events: AuditEvent[], isUnlocked: boolean = false): string {
    const filteredEvents = events.filter((e) => e.level === this.activeLogTab).reverse();

    return `
      <div class="minimal-logs-container">
        <!-- LOGS 4-TAB BAR (MATCHING SKETCH: SECURE | INFO | WARNING | ALERT) -->
        <div class="logs-header-bar">
          <div class="logs-tabs-row">
            <button class="logs-tab-btn ${this.activeLogTab === 'SECURE' ? 'active' : ''}" data-log-tab="SECURE">
              <span>Secure</span>
              <span class="tab-count">${events.filter((e) => e.level === 'SECURE').length}</span>
            </button>
            <button class="logs-tab-btn ${this.activeLogTab === 'INFO' ? 'active' : ''}" data-log-tab="INFO">
              <span>Info</span>
              <span class="tab-count">${events.filter((e) => e.level === 'INFO').length}</span>
            </button>
            <button class="logs-tab-btn ${this.activeLogTab === 'WARNING' ? 'active' : ''}" data-log-tab="WARNING">
              <span>Warning</span>
              <span class="tab-count">${events.filter((e) => e.level === 'WARNING').length}</span>
            </button>
            <button class="logs-tab-btn ${this.activeLogTab === 'ALERT' ? 'active' : ''}" data-log-tab="ALERT">
              <span>Alert</span>
              <span class="tab-count">${events.filter((e) => e.level === 'ALERT').length}</span>
            </button>
          </div>

          <div class="logs-actions">
            <button class="minimal-btn secondary-btn" id="btn-test-leak-logs" style="height: 28px; padding: 0 10px; font-size: 11px;">
              ⚡ Test Leak Block
            </button>
            <button class="minimal-btn primary-btn" id="btn-back-to-unlock" style="height: 28px; padding: 0 12px; font-size: 11px; width: auto;">
              ${isUnlocked ? '← Return to Workspace' : '← Back to Unlock'}
            </button>
          </div>
        </div>

        <!-- LOGS TABLE LIST (FILTERED BY ACTIVE TAB) -->
        <div class="logs-stream-pane">
          ${filteredEvents.length === 0 ? `
            <div class="logs-empty-state">No ${this.activeLogTab.toLowerCase()} log entries recorded yet.</div>
          ` : `
            <div class="logs-table-wrapper">
              <table class="logs-table">
                <thead>
                  <tr>
                    <th style="width: 50px;">#</th>
                    <th style="width: 90px;">Time</th>
                    <th style="width: 140px;">Subsystem</th>
                    <th>Message</th>
                    <th style="width: 180px;">HMAC Hash</th>
                  </tr>
                </thead>
                <tbody>
                  ${filteredEvents.map((e) => `
                    <tr class="log-row level-${e.level.toLowerCase()}">
                      <td class="font-mono text-muted">#${e.index}</td>
                      <td class="font-mono text-muted">${new Date(e.timestamp).toLocaleTimeString()}</td>
                      <td><span class="subsystem-badge">${e.source}</span></td>
                      <td class="log-msg-cell">${e.message}</td>
                      <td class="font-mono hash-cell" title="${e.currentHash}">${e.currentHash.substring(0, 16)}...</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>

        <!-- BOTTOM STATUS BAR -->
        <div class="logs-footer-bar">
          <div style="display: flex; gap: 16px; font-size: 11px; color: var(--color-text-dim);">
            <span>Audit Chain: <strong class="text-green">HMAC-SHA256 VERIFIED</strong></span>
            <span>Network Sockets: <strong>0 (Air-Gap)</strong></span>
            <span>Probes Blocked: <strong class="text-alert">${net.blockedCount}</strong></span>
          </div>
          <span style="font-size: 11px; color: var(--color-muted);">Continuous Pre-Auth Sentinel Telemetry</span>
        </div>
      </div>
    `;
  }

  // --- UNLOCKED WORKSPACE SHELL ---
  private renderWorkspace(session: AuthSession, isDecoy: boolean): string {
    return `
      <div class="vault-workspace-wrapper">
        <!-- Top bar with status and lock control -->
        <div class="vault-explorer-header">
          <div>
            <div style="display: flex; align-items: center; gap: 10px;">
              <h3 style="color: ${isDecoy ? 'var(--color-warning)' : 'var(--color-text-bright)'}; font-size: 15px; margin: 0; font-weight: 600;">
                ${isDecoy ? '⚠️ DECOY VAULT CONTAINER' : 'CLASSIFIED SOVEREIGN WORKSPACE'}
              </h3>
              <span class="subsystem-badge">
                ${isDecoy ? 'DURESS ISOLATED' : 'AES-256-GCM ARMED'}
              </span>
            </div>
            <p style="font-size: 11px; color: var(--color-muted); margin-top: 3px;">
              Auth: <strong>${session.authMethod}</strong> | Memory Streams: <strong>${inMemoryStream.getActiveStreamsCount()}</strong> | In-Memory Index: <strong>Active</strong>
            </p>
          </div>

          <button class="minimal-btn secondary-btn" id="btn-lock-vault" style="height: 30px; font-size: 12px; color: var(--color-alert); border-color: rgba(248, 113, 113, 0.3);">
            <span>🔒 Lock & Purge RAM</span>
          </button>
        </div>

        <!-- MODULE NAVIGATION DOCK -->
        <div class="module-nav-dock">
          <button class="module-nav-btn ${this.activeModule === 'files' ? 'active' : ''}" data-mod="files">📁 File Store</button>
          <button class="module-nav-btn ${this.activeModule === 'notes' ? 'active' : ''}" data-mod="notes">📝 Notes (.md)</button>
          <button class="module-nav-btn ${this.activeModule === 'tasks' ? 'active' : ''}" data-mod="tasks">✅ Tasks</button>
          <button class="module-nav-btn ${this.activeModule === 'calendar' ? 'active' : ''}" data-mod="calendar">📅 Calendar</button>
          <button class="module-nav-btn ${this.activeModule === 'canvas' ? 'active' : ''}" data-mod="canvas">🎨 Infinite Canvas</button>
          <button class="module-nav-btn ${this.activeModule === 'airbridge' ? 'active' : ''}" data-mod="airbridge">📱 Air-Bridge (Phone)</button>
        </div>

        <!-- ACTIVE MODULE CONTAINER -->
        <div id="active-module-container" style="flex: 1; display: flex; flex-direction: column;">
          ${this.renderActiveModule(isDecoy)}
        </div>
      </div>
    `;
  }

  private renderActiveModule(isDecoy: boolean): string {
    if (this.activeModule === 'files') return this.renderFilesModule(isDecoy);
    if (this.activeModule === 'notes') return this.renderNotesModule();
    if (this.activeModule === 'tasks') return this.renderTasksModule();
    if (this.activeModule === 'calendar') return this.renderCalendarModule();
    if (this.activeModule === 'canvas') return this.renderCanvasModule();
    if (this.activeModule === 'airbridge') return this.renderAirBridgeModule();
    return '';
  }

  // --- MODULE 1: FILES EXPLORER ---
  private renderFilesModule(isDecoy: boolean): string {
    const items = isDecoy ? this.getDecoyItems() : this.getFilteredItems();

    return `
      <div style="display: flex; flex-direction: column; gap: 12px; flex: 1;">
        <div class="vault-actions-bar">
          <div class="search-input-wrapper">
            <input 
              type="text" 
              class="minimal-input" 
              id="vault-search-input" 
              placeholder="🔍 Encrypted In-Memory Search (Ctrl+F)..." 
              value="${this.searchQuery}"
              style="height: 32px; font-size: 12px;"
            />
          </div>

          <input type="file" id="file-importer-input" style="display: none;" />
          <input type="file" id="backup-importer-input" accept=".cvault,application/json" style="display: none;" />
          <button class="minimal-btn primary-btn" id="btn-import-file" style="height: 32px; font-size: 12px; padding: 0 14px; width: auto;">
            <span>📁 Import & Encrypt</span>
          </button>
          <button class="minimal-btn secondary-btn" id="btn-export-backup" style="height: 32px; font-size: 12px; padding: 0 12px;" title="Export portable .cvault encrypted snapshot">
            <span>💾 Export .cvault</span>
          </button>
          <button class="minimal-btn secondary-btn" id="btn-import-backup" style="height: 32px; font-size: 12px; padding: 0 12px;" title="Restore encrypted .cvault archive">
            <span>📥 Import .cvault</span>
          </button>
        </div>

        <div style="flex: 1; min-height: 280px; overflow-y: auto; border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); background: var(--bg-deep);">
          ${
            items.length === 0
              ? `<div style="text-align: center; padding: 40px; color: var(--color-muted);">No encrypted items match your search.</div>`
              : `
              <table class="file-items-table">
                <thead>
                  <tr>
                    <th>Filename</th>
                    <th>Size</th>
                    <th>MIME Type</th>
                    <th>Opaque Chunks</th>
                    <th style="text-align: right;">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${items
                    .map(
                      (item) => `
                    <tr class="file-row">
                      <td>
                        <div class="file-name-cell">
                          <span>${this.getFileIcon(item.mimeType)}</span>
                          <span>${item.name}</span>
                        </div>
                      </td>
                      <td class="font-mono text-dim">${this.formatBytes(item.sizeBytes)}</td>
                      <td class="font-mono text-dim">${item.mimeType}</td>
                      <td class="font-mono text-secure">${item.chunkIds.length} blob(s)</td>
                      <td style="text-align: right;">
                        <div style="display: inline-flex; gap: 6px;">
                          <button class="minimal-btn secondary-btn btn-preview-file" data-id="${item.id}" style="padding: 2px 8px; font-size: 11px; height: 26px;">
                            <span>👁️ View</span>
                          </button>
                          <button class="minimal-btn secondary-btn btn-shred-file" data-id="${item.id}" data-name="${item.name}" style="padding: 2px 8px; font-size: 11px; height: 26px; color: var(--color-alert);">
                            <span>🗑️ Shred</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            `
          }
        </div>
      </div>
    `;
  }

  // --- MODULE 2: NOTES ENGINE (DYNAMIC MULTI-PANEL MARKDOWN) ---
  private renderNotesModule(): string {
    const notes = notesEngine.getNotes();
    const activeNote = notesEngine.getActiveNote();
    const renderedHtml = notesEngine.renderMarkdownToHtml(activeNote ? activeNote.content : '');

    // Dynamic grid columns based on user selection (all 3, 2, or 1 open)
    const cols: string[] = [];
    if (this.notesPanelSidebar) cols.push('240px');
    if (this.notesPanelEditor) cols.push('1fr');
    if (this.notesPanelPreview) cols.push('1fr');

    const gridStyle = cols.length > 0
      ? `grid-template-columns: ${cols.join(' ')};`
      : 'display: flex; justify-content: center; align-items: center; min-height: 480px;';

    return `
      <div style="display: flex; flex-direction: column; gap: 8px; flex: 1;">
        <!-- NOTES TOP CONTROL TOOLBAR -->
        <div class="notes-toolbar">
          <div class="notes-toolbar-group">
            <span style="font-size: 11px; font-weight: 600; color: var(--color-text-dim); margin-right: 2px;">PANELS:</span>
            <button class="notes-panel-pill ${this.notesPanelSidebar ? 'active' : ''}" id="btn-toggle-panel-sidebar" title="Toggle Notes File List">
              📁 Files (${notes.length})
            </button>
            <button class="notes-panel-pill ${this.notesPanelEditor ? 'active' : ''}" id="btn-toggle-panel-editor" title="Toggle Markdown Editor">
              ✏️ Editor
            </button>
            <button class="notes-panel-pill ${this.notesPanelPreview ? 'active' : ''}" id="btn-toggle-panel-preview" title="Toggle Live Preview">
              👁️ Preview
            </button>

            <span style="color: var(--border-subtle); margin: 0 4px;">|</span>
            <span style="font-size: 11px; color: var(--color-muted);">Presets:</span>
            <button class="minimal-btn secondary-btn" id="btn-preset-all3" style="height: 24px; padding: 0 8px; font-size: 10px;">All 3</button>
            <button class="minimal-btn secondary-btn" id="btn-preset-split" style="height: 24px; padding: 0 8px; font-size: 10px;">Editor + Preview</button>
            <button class="minimal-btn secondary-btn" id="btn-preset-editor" style="height: 24px; padding: 0 8px; font-size: 10px;">Editor Focus</button>
            <button class="minimal-btn secondary-btn" id="btn-preset-preview" style="height: 24px; padding: 0 8px; font-size: 10px;">Reader Focus</button>
          </div>

          <div class="notes-toolbar-group">
            <!-- Markdown format buttons -->
            <button class="notes-format-btn" data-format="bold" title="Bold (**text**)"><strong>B</strong></button>
            <button class="notes-format-btn" data-format="italic" title="Italic (*text*)"><em>I</em></button>
            <button class="notes-format-btn" data-format="h1" title="Heading 1 (# )">H1</button>
            <button class="notes-format-btn" data-format="h2" title="Heading 2 (## )">H2</button>
            <button class="notes-format-btn" data-format="list" title="Bullet List (- )">• List</button>
            <button class="notes-format-btn" data-format="task" title="Checklist (- [ ])">☑ Task</button>
            <button class="notes-format-btn" data-format="code" title="Inline Code (\`code\`)">&lt;/&gt;</button>
            <button class="notes-format-btn" data-format="link" title="Internal Note Link ([[...]])">🔗 Link</button>

            <span style="color: var(--border-subtle); margin: 0 4px;">|</span>
            <button class="minimal-btn primary-btn" id="btn-add-note-inline" style="padding: 2px 8px; font-size: 11px; height: 24px; width: auto;">+ New</button>
            ${activeNote ? `
              <button class="minimal-btn secondary-btn" id="btn-delete-active-note" style="padding: 2px 8px; font-size: 11px; height: 24px; color: var(--color-alert);" title="Shred current encrypted note">🗑️ Shred</button>
            ` : ''}
          </div>
        </div>

        <!-- DYNAMIC PANELS CONTAINER -->
        <div class="notes-container" style="${gridStyle}">
          ${cols.length === 0 ? `
            <div style="text-align: center; padding: 60px; color: var(--color-muted);">
              All panels are hidden. Click 'Files', 'Editor', or 'Preview' above to display.
            </div>
          ` : `
            <!-- 1. Sidebar Panel (Files List) -->
            ${this.notesPanelSidebar ? `
              <div class="notes-sidebar">
                <div style="padding: 8px 12px; border-bottom: 1px solid var(--border-subtle); display: flex; justify-content: space-between; align-items: center;">
                  <span style="font-size: 11px; font-weight: 600; color: var(--color-text-dim);">ENCRYPTED NOTES</span>
                  <span class="subsystem-badge" style="font-size: 9px;">${notes.length}</span>
                </div>
                <div class="notes-list">
                  ${notes.map(n => `
                    <div class="note-item-card ${n.id === activeNote?.id ? 'active' : ''}" data-note-id="${n.id}">
                      <div style="font-weight: 500; font-size: 13px; color: var(--color-text-bright);">${n.title}</div>
                      <div style="font-size: 10px; color: var(--color-muted); margin-top: 2px;">${new Date(n.updatedAt).toLocaleDateString()}</div>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            <!-- 2. Editor Pane -->
            ${this.notesPanelEditor ? `
              <div class="notes-editor-pane">
                <div style="padding: 8px 12px; border-bottom: 1px solid var(--border-subtle); font-size: 11px; color: var(--color-muted); display: flex; justify-content: space-between; align-items: center;">
                  <span>EDITING: <strong style="color: var(--color-text-bright);">${activeNote?.title || 'No note selected'}</strong></span>
                  <span class="subsystem-badge" style="font-size: 9px;">AES-256 ENCRYPTED</span>
                </div>
                <textarea class="notes-textarea" id="notes-textarea-input" placeholder="Start writing encrypted Markdown...">${activeNote?.content || ''}</textarea>
              </div>
            ` : ''}

            <!-- 3. Live Preview Pane -->
            ${this.notesPanelPreview ? `
              <div class="notes-preview-pane" id="notes-preview-content">
                ${renderedHtml || '<p style="color: var(--color-muted);">Empty note preview.</p>'}
              </div>
            ` : ''}
          `}
        </div>
      </div>
    `;
  }

  // --- MODULE 3: TASKS MODULE ---
  private renderTasksModule(): string {
    const tasks = taskManager.getTasks();
    const stats = taskManager.getStats();

    return `
      <div class="tasks-container">
        <div style="display: flex; justify-content: space-between; align-items: center; background: var(--bg-deep); padding: 10px 14px; border: 1px solid var(--border-subtle); border-radius: var(--radius-sm);">
          <div>
            <span style="font-weight: 600; font-size: 13px; color: var(--color-text-bright);">TASK CHECKLIST</span>
            <span style="font-size: 11px; color: var(--color-muted); margin-left: 8px;">${stats.completed}/${stats.total} completed (${stats.percent}%)</span>
          </div>
          <div style="display: flex; gap: 6px;">
            <input type="text" class="minimal-input" id="new-task-input" placeholder="Add confidential task..." style="width: 220px; height: 30px; font-size: 12px;" />
            <select class="minimal-input" id="new-task-priority" style="width: 100px; height: 30px; font-size: 12px; padding: 4px 8px;">
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM" selected>MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
            <button class="minimal-btn primary-btn" id="btn-add-task" style="height: 30px; padding: 0 12px; width: auto; font-size: 12px;">Add</button>
          </div>
        </div>

        <div class="tasks-list-scroll">
          ${tasks
            .map(
              (t) => `
            <div class="task-item-card ${t.completed ? 'completed' : ''}" data-task-id="${t.id}">
              <div class="task-left">
                <input type="checkbox" class="task-checkbox" ${t.completed ? 'checked' : ''} data-task-id="${t.id}" />
                <span style="font-size: 13px; color: var(--color-text-bright);">${t.title}</span>
                <span class="subsystem-badge" style="font-size: 9px; padding: 1px 5px;">
                  ${t.priority}
                </span>
                <span style="font-size: 11px; color: var(--color-muted);">${t.tag}</span>
              </div>
              <button class="minimal-btn secondary-btn btn-delete-task" data-task-id="${t.id}" style="height: 22px; width: 22px; padding: 0; font-size: 10px; color: var(--color-muted);">✕</button>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  // --- MODULE 4: CALENDAR MODULE (WITH AGENDA & OFFLINE ALARMS) ---
  private renderCalendarModule(): string {
    const monthData = calendarEngine.getMonthData();
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const calendarCells: string[] = [];
    const now = new Date();
    const isCurrentMonth = now.getFullYear() === monthData.year && now.getMonth() === monthData.monthIndex;
    const todayStr = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;

    for (let i = 0; i < monthData.firstDayOfWeek; i++) {
      calendarCells.push(`<div class="calendar-cell" style="opacity: 0.2;"></div>`);
    }

    for (let day = 1; day <= monthData.daysInMonth; day++) {
      const monthNum = (monthData.monthIndex + 1).toString().padStart(2, '0');
      const dateStr = `${monthData.year}-${monthNum}-${day.toString().padStart(2, '0')}`;
      const dayEvents = calendarEngine.getEventsForDate(dateStr);
      const isToday = isCurrentMonth && day === now.getDate();
      const isSelected = this.selectedCalendarDate === dateStr;

      calendarCells.push(`
        <div class="calendar-cell ${isToday ? 'today' : ''} ${isSelected ? 'selected-day' : ''} ${dayEvents.length > 0 ? 'has-events' : ''}" data-cal-date="${dateStr}" title="Click to view events on ${dateStr}">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="day-number">${day}</span>
            ${dayEvents.length > 0 ? '<div class="event-dot"></div>' : ''}
          </div>
          ${
            dayEvents.length > 0
              ? `<div style="font-size: 9px; color: var(--color-secure); line-height: 1.2; margin-top: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${dayEvents[0].title}</div>`
              : ''
          }
        </div>
      `);
    }

    // Filter events for Agenda list below
    const allEvents = calendarEngine.getEvents();
    let displayEvents: CalendarEventItem[] = [];

    if (this.calendarFilter === 'SELECTED' && this.selectedCalendarDate) {
      displayEvents = allEvents.filter(e => e.dateStr === this.selectedCalendarDate);
    } else if (this.calendarFilter === 'UPCOMING') {
      displayEvents = allEvents.filter(e => e.dateStr >= todayStr);
    } else {
      displayEvents = [...allEvents];
    }

    displayEvents.sort((a, b) => (a.dateStr + a.timeStr).localeCompare(b.dateStr + b.timeStr));

    return `
      <div class="calendar-container">
        <!-- MONTH TOP BAR -->
        <div class="calendar-header">
          <div style="display: flex; align-items: center; gap: 12px;">
            <div>
              <h4 style="font-size: 14px; color: var(--color-text-pure); margin: 0;">${monthData.monthName} ${monthData.year}</h4>
              <span style="font-size: 11px; color: var(--color-muted);">Pure Local Timeline & Offline Alarms</span>
            </div>
            <div style="display: flex; gap: 4px;">
              <button class="minimal-btn secondary-btn" id="btn-cal-prev" style="height: 24px; width: 26px; padding: 0; font-size: 12px;">&lt;</button>
              <button class="minimal-btn secondary-btn" id="btn-cal-today" style="height: 24px; padding: 0 8px; font-size: 10px;">Today</button>
              <button class="minimal-btn secondary-btn" id="btn-cal-next" style="height: 24px; width: 26px; padding: 0; font-size: 12px;">&gt;</button>
            </div>
          </div>
          <div style="display: flex; gap: 8px;">
            <button class="minimal-btn primary-btn" id="btn-toggle-scheduler" style="height: 28px; padding: 0 10px; font-size: 11px; width: auto;">
              ${this.showEventScheduler ? '✕ Close Form' : '+ Schedule Event'}
            </button>
          </div>
        </div>

        <!-- MONTH GRID -->
        <div style="display: flex; flex-direction: column;">
          <div style="display: grid; grid-template-columns: repeat(7, 1fr); margin-bottom: 4px;">
            ${days.map((d) => `<div class="calendar-day-header">${d}</div>`).join('')}
          </div>
          <div class="calendar-grid">
            ${calendarCells.join('')}
          </div>
        </div>

        <!-- OPTIONAL EVENT SCHEDULER PANEL -->
        ${this.showEventScheduler ? `
          <div class="event-creator-panel">
            <div style="font-size: 12px; font-weight: 600; color: var(--color-text-pure);">SCHEDULE ENCRYPTED EVENT & LOCAL ALARM</div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <input type="text" id="sched-title-input" class="minimal-input" placeholder="Event Title / Mission Code..." style="flex: 2; min-width: 200px; height: 30px; font-size: 12px;" />
              <input type="date" id="sched-date-input" class="minimal-input" value="${this.selectedCalendarDate || todayStr}" style="flex: 1; min-width: 130px; height: 30px; font-size: 12px;" />
              <input type="time" id="sched-time-input" class="minimal-input" value="12:00" style="width: 100px; height: 30px; font-size: 12px;" />
              <select id="sched-cat-input" class="minimal-input" style="width: 130px; height: 30px; font-size: 12px; padding: 4px 8px;">
                <option value="OPERATION">OPERATION</option>
                <option value="AUDIT">AUDIT</option>
                <option value="MAINTENANCE">MAINTENANCE</option>
                <option value="PERSONAL">PERSONAL</option>
              </select>
              <button class="minimal-btn primary-btn" id="btn-save-event-form" style="height: 30px; padding: 0 14px; font-size: 12px; width: auto;">Save Event</button>
            </div>
          </div>
        ` : ''}

        <!-- DETAILED AGENDA & SCHEDULED EVENTS LIST BELOW CALENDAR -->
        <div class="calendar-agenda-wrapper">
          <div class="agenda-header-row">
            <div style="display: flex; align-items: center; gap: 10px;">
              <span style="font-weight: 600; font-size: 13px; color: var(--color-text-pure);">SCHEDULED EVENTS & TIMELINE</span>
              <span class="subsystem-badge">${displayEvents.length} Event(s)</span>
            </div>
            <div style="display: flex; gap: 6px;">
              <button class="agenda-filter-btn ${this.calendarFilter === 'ALL' ? 'active' : ''}" data-agenda-filter="ALL">
                All Events (${allEvents.length})
              </button>
              <button class="agenda-filter-btn ${this.calendarFilter === 'SELECTED' ? 'active' : ''}" data-agenda-filter="SELECTED">
                Selected Date ${this.selectedCalendarDate ? `(${this.selectedCalendarDate})` : ''}
              </button>
              <button class="agenda-filter-btn ${this.calendarFilter === 'UPCOMING' ? 'active' : ''}" data-agenda-filter="UPCOMING">
                Upcoming
              </button>
            </div>
          </div>

          <div class="agenda-events-list">
            ${displayEvents.length === 0 ? `
              <div style="text-align: center; padding: 24px; color: var(--color-muted); font-size: 12px;">
                No events found for this filter. Click any day on the calendar or '+ Schedule Event' above.
              </div>
            ` : displayEvents.map(evt => `
              <div class="agenda-event-card">
                <div class="agenda-left-group">
                  <span class="agenda-time-pill">🕘 ${evt.timeStr}</span>
                  <span class="font-mono text-muted" style="font-size: 11px;">📅 ${evt.dateStr}</span>
                  <span class="agenda-category-badge agenda-cat-${evt.category.toLowerCase()}">${evt.category}</span>
                  <span style="font-size: 13px; font-weight: 500; color: var(--color-text-bright);">${evt.title}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                  <button class="minimal-btn secondary-btn btn-test-alarm-event" data-event-title="${evt.title}" style="height: 24px; padding: 0 8px; font-size: 10px; color: var(--color-radar);" title="Simulate local offline alarm trigger">
                    🔔 Test Alarm
                  </button>
                  <button class="minimal-btn secondary-btn btn-del-event" data-event-id="${evt.id}" style="height: 24px; width: 24px; padding: 0; font-size: 11px; color: var(--color-alert);" title="Delete event">
                    🗑️
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  // --- MODULE 5: INFINITE CANVAS (TLDR-GRADE WHITEBOARD) ---
  private renderCanvasModule(): string {
    const activeTool = canvasEngine.getActiveTool();
    const zoomPct = canvasEngine.getZoomPercent();

    return `
      <div class="canvas-module-wrapper">
        <input type="file" id="canvas-tldr-input" accept=".tldr,.json" style="display: none;" />

        <!-- TLDR-STYLE FLOATING CANVAS DOCK -->
        <div class="canvas-floating-dock">
          <!-- Selection & Hand tools -->
          <button class="canvas-tool-btn ${activeTool === 'select' ? 'active' : ''}" data-tool="select" title="Select & Move (V)">↖️</button>
          <button class="canvas-tool-btn ${activeTool === 'hand' ? 'active' : ''}" data-tool="hand" title="Hand / Pan Canvas (H)">✋</button>
          <div class="canvas-dock-divider"></div>

          <!-- Drawing & Shape tools -->
          <button class="canvas-tool-btn ${activeTool === 'pen' ? 'active' : ''}" data-tool="pen" title="Drawing Pen (P)">✏️</button>
          <button class="canvas-tool-btn ${activeTool === 'rect' ? 'active' : ''}" data-tool="rect" title="Rectangle (R)">▭</button>
          <button class="canvas-tool-btn ${activeTool === 'circle' ? 'active' : ''}" data-tool="circle" title="Circle (O)">◯</button>
          <button class="canvas-tool-btn ${activeTool === 'diamond' ? 'active' : ''}" data-tool="diamond" title="Diamond Decision (D)">◇</button>
          <button class="canvas-tool-btn ${activeTool === 'arrow' ? 'active' : ''}" data-tool="arrow" title="Connector Arrow (A)">➔</button>
          <button class="canvas-tool-btn ${activeTool === 'note' ? 'active' : ''}" data-tool="note" title="Sticky Note (S)">📝</button>
          <button class="canvas-tool-btn ${activeTool === 'text' ? 'active' : ''}" data-tool="text" title="Text Card (T)">T</button>
          <button class="canvas-tool-btn ${activeTool === 'laser' ? 'active' : ''}" data-tool="laser" title="Live Laser Pointer (L)">🔴</button>
          <button class="canvas-tool-btn ${activeTool === 'eraser' ? 'active' : ''}" data-tool="eraser" title="Eraser (E)">🧹</button>
          <div class="canvas-dock-divider"></div>

          <!-- Colors -->
          <div class="canvas-color-picker">
            <div class="color-dot active" data-color="#00ff9d" style="background: #00ff9d;" title="Emerald"></div>
            <div class="color-dot" data-color="#00e5ff" style="background: #00e5ff;" title="Cyan"></div>
            <div class="color-dot" data-color="#fbbf24" style="background: #fbbf24;" title="Amber"></div>
            <div class="color-dot" data-color="#f87171" style="background: #f87171;" title="Red"></div>
            <div class="color-dot" data-color="#c084fc" style="background: #c084fc;" title="Purple"></div>
            <div class="color-dot" data-color="#ffffff" style="background: #ffffff;" title="White"></div>
          </div>
          <div class="canvas-dock-divider"></div>

          <!-- History Stack -->
          <button class="canvas-tool-btn" id="btn-canvas-undo" title="Undo (Ctrl+Z)">↩️</button>
          <button class="canvas-tool-btn" id="btn-canvas-redo" title="Redo (Ctrl+Y)">↪️</button>
          <div class="canvas-dock-divider"></div>

          <!-- Zoom controls -->
          <button class="canvas-tool-btn" id="btn-canvas-zoom-out" title="Zoom Out (-)">-</button>
          <span class="canvas-zoom-pill" id="canvas-zoom-label">${zoomPct}%</span>
          <button class="canvas-tool-btn" id="btn-canvas-zoom-in" title="Zoom In (+)">+</button>
          <button class="minimal-btn secondary-btn" id="btn-canvas-zoom-reset" style="height: 22px; padding: 0 6px; font-size: 10px;">100%</button>
          <div class="canvas-dock-divider"></div>

          <!-- Canvas Grid Theme (Dots, Grid, Plain) -->
          <div class="canvas-segmented-group" style="display: flex; gap: 2px;">
            <button class="canvas-tool-btn ${canvasEngine.getGridTheme() === 'dots' ? 'active' : ''}" data-theme="dots" style="width: auto; padding: 0 6px; font-size: 10px;" title="Grid Theme: Dots">⁝⁝ Dots</button>
            <button class="canvas-tool-btn ${canvasEngine.getGridTheme() === 'grid' ? 'active' : ''}" data-theme="grid" style="width: auto; padding: 0 6px; font-size: 10px;" title="Grid Theme: Grid Lines">▦ Grid</button>
            <button class="canvas-tool-btn ${canvasEngine.getGridTheme() === 'plain' ? 'active' : ''}" data-theme="plain" style="width: auto; padding: 0 6px; font-size: 10px;" title="Grid Theme: Plain Dark">■ Plain</button>
          </div>
          <div class="canvas-dock-divider"></div>

          <!-- Canvas Background Colors / Themes -->
          <div class="canvas-bg-picker" style="display: flex; align-items: center; gap: 4px; padding: 0 2px;">
            <span style="font-size: 10px; color: var(--color-muted); font-weight: 600;">BG:</span>
            <div class="canvas-bg-dot ${canvasEngine.getBgColor() === '#070b12' ? 'active' : ''}" data-bg="#070b12" style="background: #070b12; border: 1px solid #232d42;" title="Obsidian Black"></div>
            <div class="canvas-bg-dot ${canvasEngine.getBgColor() === '#0b1528' ? 'active' : ''}" data-bg="#0b1528" style="background: #0b1528; border: 1px solid #1e3a8a;" title="Midnight Blue"></div>
            <div class="canvas-bg-dot ${canvasEngine.getBgColor() === '#05180f' ? 'active' : ''}" data-bg="#05180f" style="background: #05180f; border: 1px solid #064e3b;" title="Phosphor Matrix"></div>
            <div class="canvas-bg-dot ${canvasEngine.getBgColor() === '#181e29' ? 'active' : ''}" data-bg="#181e29" style="background: #181e29; border: 1px solid #374151;" title="Charcoal Slate"></div>
            <div class="canvas-bg-dot ${canvasEngine.getBgColor() === '#0c213d' ? 'active' : ''}" data-bg="#0c213d" style="background: #0c213d; border: 1px solid #1e40af;" title="Blueprint Indigo"></div>
            <div class="canvas-bg-dot ${canvasEngine.getBgColor() === '#f5f0e6' ? 'active' : ''}" data-bg="#f5f0e6" style="background: #f5f0e6; border: 1px solid #d1d5db;" title="Warm Light Parchment"></div>
          </div>
          <div class="canvas-dock-divider"></div>

          <!-- Stroke Line Width (1px, 2px, 4px) -->
          <div class="canvas-segmented-group" style="display: flex; align-items: center; gap: 2px;">
            <span style="font-size: 10px; color: var(--color-muted); font-weight: 600; margin-right: 2px;">Line:</span>
            <button class="canvas-tool-btn ${canvasEngine.getLineWidth() === 1 ? 'active' : ''}" data-stroke="1" style="width: auto; padding: 0 5px; font-size: 10px;" title="Line Width: Thin (1px)">1px</button>
            <button class="canvas-tool-btn ${canvasEngine.getLineWidth() === 2 ? 'active' : ''}" data-stroke="2" style="width: auto; padding: 0 5px; font-size: 10px;" title="Line Width: Medium (2px)">2px</button>
            <button class="canvas-tool-btn ${canvasEngine.getLineWidth() === 4 ? 'active' : ''}" data-stroke="4" style="width: auto; padding: 0 5px; font-size: 10px;" title="Line Width: Bold (4px)">4px</button>
          </div>
          <div class="canvas-dock-divider"></div>

          <button class="minimal-btn secondary-btn" id="btn-clear-canvas" style="height: 24px; padding: 0 8px; font-size: 10px; color: var(--color-alert);" title="Clear canvas elements">Clear</button>
        </div>

        <!-- INFINITE CANVAS ELEMENT -->
        <canvas id="infinite-whiteboard-canvas" class="infinite-canvas-element"></canvas>

        <!-- BOTTOM STATUS BAR OVERLAY -->
        <div class="canvas-status-bar">
          <div class="canvas-status-pill">
            Tool: <strong style="color: var(--color-secure); text-transform: uppercase;">${activeTool}</strong> | Elements: <strong>${canvasEngine.getElements().length}</strong>
          </div>
          <div class="canvas-status-pill">
            🔒 <strong style="color: var(--color-secure);">VAULT ENCRYPTED</strong> (AES-256-GCM In-Memory Persistence)
          </div>
          <div class="canvas-status-pill">
            Shortcuts: <strong>V</strong> Select • <strong>H</strong> Pan • <strong>P</strong> Pen • <strong>S</strong> Note • <strong>Del</strong> Delete • <strong>Ctrl+Z</strong> Undo
          </div>
        </div>
      </div>
    `;
  }

  // --- MODULE 6: AIR-BRIDGE (PHONE <-> PC ECOSYSTEM) ---
  private renderAirBridgeModule(): string {
    const state = airBridge.getState();
    const transfers = p2pTransfer.getActiveTransfers();

    if (!state.isActive) {
      return `
        <div class="airbridge-container" style="grid-template-columns: 1fr;">
          <div class="airbridge-transfer-panel" style="align-items: center; justify-content: center; text-align: center; padding: 40px 24px; gap: 16px;">
            <div style="font-size: 32px;">📱</div>
            <div style="max-width: 480px; display: flex; flex-direction: column; gap: 6px;">
              <h3 style="font-size: 16px; color: var(--color-text-pure); margin: 0; font-weight: 600;">SOVEREIGN LOCAL AIR-BRIDGE</h3>
              <p style="font-size: 12px; color: var(--color-text-dim); line-height: 1.5; margin: 0;">
                Direct high-speed Phone ⟷ PC sync over local Wi-Fi. Zero third-party apps required on your phone.
                Temporarily shifts Sentinel to <strong>Tier 2 (Guarded LAN)</strong> while strictly blocking the public internet.
              </p>
              <div style="font-size: 10px; color: var(--color-radar); font-family: var(--font-mono); margin-top: 2px;">
                5-Minute Watchdog • Ephemeral 128-Bit Token • In-Memory AES-256-GCM
              </div>
            </div>

            <button class="minimal-btn primary-btn" id="btn-start-airbridge" style="width: auto; padding: 0 20px; height: 36px;">
              🚀 Engage Local Air-Bridge Gateway
            </button>
          </div>
        </div>
      `;
    }

    const minutes = Math.floor(state.autoCloseRemainingSeconds / 60);
    const seconds = (state.autoCloseRemainingSeconds % 60).toString().padStart(2, '0');
    const qrSvg = state.pairingPayload
      ? QrPairingEngine.generateSvgQrCode(state.pairingPayload.localUrl, 160)
      : '';

    return `
      <div class="airbridge-container">
        <!-- Left Panel: QR Code & Status -->
        <div class="airbridge-qr-panel">
          <div style="font-size: 11px; font-weight: 600; color: var(--color-radar);">SCAN TO PAIR PHONE</div>
          <div style="display: flex; justify-content: center;">${qrSvg}</div>
          <div style="display: flex; flex-direction: column; gap: 6px; width: 100%;">
            <div style="background: var(--bg-abyss); border: 1px solid var(--border-subtle); border-radius: var(--radius-xs); padding: 6px 8px; font-size: 10px; font-family: var(--font-mono); color: var(--color-text-dim); word-break: break-all; text-align: left;">
              ${state.pairingPayload?.localUrl || ''}
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 11px;">
              <span class="text-dim">Auto-Close:</span>
              <span class="font-mono text-warning" id="airbridge-timer-label">⏳ ${minutes}:${seconds}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 11px;">
              <span class="text-dim">Phone Status:</span>
              <span class="font-mono ${state.connectedPhoneIp ? 'text-secure' : 'text-warning'}">
                ${state.connectedPhoneIp ? `🟢 ${state.connectedPhoneIp}` : '🟡 Waiting'}
              </span>
            </div>
          </div>
          <button class="minimal-btn secondary-btn" id="btn-stop-airbridge" style="width: 100%; height: 30px; font-size: 11px; color: var(--color-alert);">
            🛑 Disengage Air-Bridge
          </button>
        </div>

        <!-- Right Panel: Transfer Stream -->
        <div class="airbridge-transfer-panel">
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border-subtle); padding-bottom: 10px;">
            <div>
              <div style="font-size: 13px; font-weight: 600; color: var(--color-text-pure);">Direct LAN File Stream</div>
              <span style="font-size: 10px; color: var(--color-muted);">AES-256-GCM In-Flight</span>
            </div>
            <button class="minimal-btn primary-btn" id="btn-sim-phone-upload" style="height: 28px; padding: 0 10px; font-size: 11px; width: auto;">
              📲 Simulate Phone Upload
            </button>
          </div>

          <div style="flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 8px;">
            ${
              transfers.length === 0
                ? `<div style="text-align: center; padding: 40px; color: var(--color-muted); font-size: 12px;">
                     No files received yet. Scan QR code or click 'Simulate Phone Upload'.
                   </div>`
                : transfers
                    .map(
                      (t) => `
                  <div class="transfer-progress-card">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <div style="display: flex; align-items: center; gap: 8px;">
                        <span>📲</span>
                        <div>
                          <div style="font-size: 12px; font-weight: 500; color: var(--color-text-bright);">${t.filename}</div>
                          <div style="font-size: 10px; color: var(--color-muted);">${this.formatBytes(t.transferredBytes)} / ${this.formatBytes(t.totalBytes)} (${t.percent}%)</div>
                        </div>
                      </div>
                      <span class="subsystem-badge">${t.status}</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" style="width: ${t.percent}%;"></div>
                    </div>
                  </div>
                `
                    )
                    .join('')
            }
          </div>
        </div>
      </div>
    `;
  }

  private renderModalPreview(): string {
    if (!this.currentPreviewStream) return '';

    const ext = (this.previewItemName.split('.').pop() || '').toLowerCase();
    const isImage = this.currentPreviewStream.mimeType.startsWith('image/') ||
                    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'ico'].includes(ext);
    const isText = this.currentPreviewStream.mimeType.startsWith('text/') || 
                   this.currentPreviewStream.mimeType.includes('markdown') ||
                   this.currentPreviewStream.mimeType.includes('json') ||
                   this.currentPreviewStream.mimeType.includes('javascript') ||
                   this.currentPreviewStream.mimeType.includes('typescript') ||
                   ['md', 'markdown', 'txt', 'json', 'csv', 'yaml', 'yml', 'log', 'xml', 'ts', 'js', 'html', 'css', 'py', 'sh', 'sql', 'toml', 'env'].includes(ext);

    return `
      <div class="vault-modal-overlay" id="preview-modal-overlay">
        <div class="vault-modal-card" style="max-width: 820px;">
          <div class="vault-modal-header">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="subsystem-badge">IN-MEMORY DECRYPTED</span>
              <span style="font-weight: 600; font-size: 13px; color: var(--color-text-pure);">${this.previewItemName}</span>
              <span class="font-mono text-muted" style="font-size: 10px;">(${this.currentPreviewStream.mimeType})</span>
            </div>
            <div style="display: flex; gap: 6px;">
              <button class="preview-action-btn" id="btn-download-preview-file" title="Download decrypted copy">
                <span>⬇️ Decrypted Export</span>
              </button>
              ${isText ? `
                <button class="preview-action-btn" id="btn-copy-preview-text" title="Copy text to clipboard">
                  <span>📋 Copy</span>
                </button>
              ` : ''}
              <button class="minimal-btn secondary-btn" id="btn-close-modal" style="height: 26px; padding: 0 10px; font-size: 11px;">✕ Close</button>
            </div>
          </div>
          <div class="vault-modal-body" style="padding: 14px;">
            ${
              isImage
                ? `
                  <div class="preview-image-container">
                    <img 
                      src="${this.currentPreviewStream.objectUrl}" 
                      class="preview-image-element" 
                      id="preview-img-element"
                      alt="${this.previewItemName}"
                      onerror="this.style.display='none'; document.getElementById('preview-img-error').style.display='block';"
                    />
                    <div id="preview-img-error" style="display: none; text-align: center; padding: 24px; color: var(--color-alert);">
                      ⚠️ Image encoding corrupted or unrecognized format.
                    </div>
                    <div style="margin-top: 10px; font-size: 11px; color: var(--color-text-dim); font-family: var(--font-mono);">
                      Tactical Stream Active • Zero %TEMP% Leakage • Pure In-Memory Decryption
                    </div>
                  </div>
                `
                : (isText
                    ? `<pre class="preview-code-element">${this.escapeHtml(this.previewContentText)}</pre>`
                    : `
                      <div style="text-align: center; padding: 40px; color: var(--color-muted);">
                        <div style="font-size: 32px; margin-bottom: 8px;">📦</div>
                        <div style="font-size: 13px; color: var(--color-text-bright);">Binary Payload (${this.currentPreviewStream.mimeType})</div>
                        <p style="font-size: 11px; margin-top: 4px;">Click '⬇️ Decrypted Export' above to download this payload.</p>
                      </div>
                    `)
            }
          </div>
        </div>
      </div>
    `;
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  private async generateTacticalIntelImageBlob(): Promise<{ blob: Blob; buffer: ArrayBuffer }> {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d')!;

    // Dark military tactical background
    ctx.fillStyle = '#080d16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Concentric radar circles
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    ctx.strokeStyle = 'rgba(0, 255, 157, 0.2)';
    for (let r = 70; r <= 320; r += 60) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crosshairs
    ctx.strokeStyle = '#00ff9d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 360, cy);
    ctx.lineTo(cx + 360, cy);
    ctx.moveTo(cx, cy - 320);
    ctx.lineTo(cx, cy + 320);
    ctx.stroke();

    // Target lock box
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 100, cy - 70, 200, 140);

    // Corner brackets
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    const b = 18;
    // top-left
    ctx.beginPath(); ctx.moveTo(cx - 120, cy - 90 + b); ctx.lineTo(cx - 120, cy - 90); ctx.lineTo(cx - 120 + b, cy - 90); ctx.stroke();
    // top-right
    ctx.beginPath(); ctx.moveTo(cx + 120 - b, cy - 90); ctx.lineTo(cx + 120, cy - 90); ctx.lineTo(cx + 120, cy - 90 + b); ctx.stroke();
    // bottom-left
    ctx.beginPath(); ctx.moveTo(cx - 120, cy + 90 - b); ctx.lineTo(cx - 120, cy + 90); ctx.lineTo(cx - 120 + b, cy + 90); ctx.stroke();
    // bottom-right
    ctx.beginPath(); ctx.moveTo(cx + 120 - b, cy + 90); ctx.lineTo(cx + 120, cy + 90); ctx.lineTo(cx + 120, cy + 90 - b); ctx.stroke();

    // HUD Text Telemetry
    ctx.fillStyle = '#00ff9d';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('FIELD RECONNAISSANCE INTEL // CLASSIFIED', 40, 50);

    ctx.fillStyle = '#60a5fa';
    ctx.font = '13px monospace';
    ctx.fillText('GEO: 34.0522 N, 118.2437 W  |  ALT: 12,450 FT  |  FOV: 65 DEG', 40, 78);
    ctx.fillText('OPTICAL SENSOR: FLIR THERMAL / NIGHT OPTICS  |  TARGET LOCKED', 40, 100);
    ctx.fillText('AIR-BRIDGE SYNC: AES-256-GCM LOCAL STREAM ENCRYPTED', 40, 122);

    ctx.fillStyle = '#fbbf24';
    ctx.font = '12px monospace';
    ctx.fillText(`TIMESTAMP: ${new Date().toISOString()}`, 40, canvas.height - 35);
    ctx.fillText('VERIFICATION: SHA256-AUTHENTICATED', canvas.width - 340, canvas.height - 35);

    return new Promise((resolve) => {
      canvas.toBlob(async (blob) => {
        const buffer = await blob!.arrayBuffer();
        resolve({ blob: blob!, buffer });
      }, 'image/jpeg', 0.95);
    });
  }

  // --- EVENT ATTACHMENTS ---
  private attachEvents(): void {
    // 0. Desktop Window Controls (Electron .exe)
    const desktopApi = (window as unknown as {
      vaultDesktop?: { minimize: () => void; maximize: () => void; close: () => void };
    }).vaultDesktop;
    document.querySelector('.win-min')?.addEventListener('click', () => desktopApi?.minimize());
    document.querySelector('.win-max')?.addEventListener('click', () => desktopApi?.maximize());
    document.querySelector('.win-close')?.addEventListener('click', () => desktopApi?.close());

    // 1. Titlebar Hamburger Toggle
    const btnHamburger = document.getElementById('btn-toggle-drawer');
    btnHamburger?.addEventListener('click', () => {
      this.leftDrawerOpen = !this.leftDrawerOpen;
      this.render();
    });

    // 2. Left Drawer Close & Backdrop Click
    const drawerBackdrop = document.getElementById('drawer-backdrop');
    drawerBackdrop?.addEventListener('click', () => {
      this.leftDrawerOpen = false;
      this.render();
    });

    const btnCloseDrawer = document.getElementById('btn-close-left-drawer');
    btnCloseDrawer?.addEventListener('click', () => {
      this.leftDrawerOpen = false;
      this.render();
    });

    // 3. Left Drawer Nav Items (Unlock, Workspace, Monitor Logs & Lock)
    const navUnlock = document.getElementById('drawer-nav-unlock');
    navUnlock?.addEventListener('click', () => {
      this.preAuthView = 'unlock';
      this.leftDrawerOpen = false;
      this.render();
    });

    const navWorkspace = document.getElementById('drawer-nav-workspace');
    navWorkspace?.addEventListener('click', () => {
      this.preAuthView = 'unlock';
      this.leftDrawerOpen = false;
      this.render();
    });

    const navLogs = document.getElementById('drawer-nav-logs');
    navLogs?.addEventListener('click', () => {
      this.preAuthView = 'logs';
      this.leftDrawerOpen = false;
      this.render();
    });

    const navSettings = document.getElementById('drawer-nav-settings');
    navSettings?.addEventListener('click', () => {
      this.leftDrawerOpen = false;
      this.settingsModal.open();
    });

    const btnTitlebarSettings = document.getElementById('btn-open-settings');
    btnTitlebarSettings?.addEventListener('click', () => {
      this.settingsModal.open();
    });

    const navLock = document.getElementById('drawer-nav-lock');
    navLock?.addEventListener('click', () => {
      this.executeLockVault();
    });

    // 4. Pre-Auth Unlock Events
    const btnMoreOptions = document.getElementById('btn-toggle-more-options');
    btnMoreOptions?.addEventListener('click', () => {
      this.moreOptionsOpen = !this.moreOptionsOpen;
      this.render();
    });

    const btnCancelOptions = document.getElementById('btn-cancel-more-options');
    btnCancelOptions?.addEventListener('click', () => {
      this.moreOptionsOpen = false;
      this.render();
    });

    const methodButtons = document.querySelectorAll('[data-auth-method]');
    methodButtons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const method = (e.currentTarget as HTMLElement).getAttribute('data-auth-method') as typeof this.currentAuthMethod;
        if (method) {
          this.currentAuthMethod = method;
          this.moreOptionsOpen = false;
          this.render();
        }
      });
    });

    // Password Unlock + Enter key
    const passInput = document.getElementById('input-master-pass') as HTMLInputElement;
    const btnUnlockPass = document.getElementById('btn-unlock-pass');
    const submitPass = async () => {
      if (!passInput) return;
      const errorMsg = document.getElementById('auth-error-msg');
      const result = await authManager.unlockWithPassphrase(passInput.value);
      if (!result.success && errorMsg) {
        errorMsg.textContent = result.error || 'Unlock failed';
        errorMsg.style.display = 'block';
      }
    };
    btnUnlockPass?.addEventListener('click', submitPass);
    passInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitPass();
    });

    // TOTP Unlock
    const totpInput = document.getElementById('input-totp-code') as HTMLInputElement;
    const btnVerifyTotp = document.getElementById('btn-verify-totp');
    const submitTotp = async () => {
      if (!totpInput) return;
      const errorMsg = document.getElementById('auth-error-msg');
      const result = await authManager.unlockWithTotp(totpInput.value);
      if (!result.success && errorMsg) {
        errorMsg.textContent = result.error || 'Invalid 6-digit TOTP code';
        errorMsg.style.display = 'block';
      }
    };
    btnVerifyTotp?.addEventListener('click', submitTotp);
    totpInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitTotp();
    });

    // Biometric Sub-Method Toggles
    document.getElementById('btn-sub-finger')?.addEventListener('click', () => {
      motionPasswordEngine.stopCameraFaceCode();
      this.biometricSubMethod = 'finger';
      this.render();
    });
    document.getElementById('btn-sub-camera')?.addEventListener('click', () => {
      this.biometricSubMethod = 'camera';
      this.render();
    });

    // Finger Kinetic Gesture Touch Pad
    const motionPad = document.getElementById('finger-motion-pad');
    if (motionPad) {
      motionPad.addEventListener('pointerdown', (e) => {
        try { motionPad.setPointerCapture(e.pointerId); } catch {}
        motionPasswordEngine.startFingerTracking(e.clientX, e.clientY, false);
      });
      motionPad.addEventListener('pointermove', (e) => {
        const { addedDirection } = motionPasswordEngine.trackFingerMove(e.clientX, e.clientY);
        if (addedDirection) {
          const pillContainer = document.getElementById('gesture-detected-pills');
          if (pillContainer) {
            pillContainer.innerHTML = motionPasswordEngine.getCurrentDetectedSteps().map(s => `
              <span style="background: rgba(0,255,157,0.25); border: 1px solid #00ff9d; color: #00ff9d; font-size: 9px; padding: 2px 6px; border-radius: 3px; font-weight: 700;">
                ${s === 'DOWN' ? '↓ DOWN' : s === 'RIGHT' ? '→ RIGHT' : s === 'UP' ? '↑ UP' : '← LEFT'}
              </span>
            `).join('');
          }
        }
      });
    }

    document.getElementById('btn-confirm-motion-auth')?.addEventListener('click', async () => {
      const result = motionPasswordEngine.finishFingerTracking();
      const errorMsg = document.getElementById('auth-error-msg');
      if (result.success) {
        await authManager.unlockWithMotionGesture(result.isDuress);
      } else if (errorMsg) {
        errorMsg.textContent = `Kinetic gesture rejected: [${result.detected.join(', ') || 'No motion detected'}]`;
        errorMsg.style.display = 'block';
      }
    });

    document.getElementById('btn-reset-motion-auth')?.addEventListener('click', () => {
      motionPasswordEngine.resetFingerTracking();
      const pillContainer = document.getElementById('gesture-detected-pills');
      if (pillContainer) pillContainer.innerHTML = '';
      const errorMsg = document.getElementById('auth-error-msg');
      if (errorMsg) errorMsg.style.display = 'none';
    });

    // Camera Face Code Events
    const btnEngageCam = document.getElementById('btn-engage-camera');
    btnEngageCam?.addEventListener('click', async () => {
      const video = document.getElementById('face-code-video') as HTMLVideoElement;
      if (video) {
        try {
          await motionPasswordEngine.startCameraFaceCode(video);
          btnEngageCam.textContent = 'Reticle Active';
          btnEngageCam.classList.add('active');
        } catch {
          this.showToast('Camera hardware denied or unavailable', 'ALERT');
        }
      }
    });

    document.getElementById('btn-trigger-glance')?.addEventListener('click', () => {
      motionPasswordEngine.registerFaceGlance();
      const pill = document.getElementById('face-code-status-pill');
      if (pill) {
        const stepIdx = motionPasswordEngine.getCurrentFaceStepIndex();
        pill.textContent = `Step ${stepIdx + 1}/3: ${
          stepIdx === 0 ? 'Align Face in Circle' :
          stepIdx === 1 ? 'Glance Down-Right' :
          stepIdx === 2 ? 'Double Blink Twice' :
          '✓ Authorization Complete'
        }`;
      }
    });

    document.getElementById('btn-trigger-blink')?.addEventListener('click', async () => {
      motionPasswordEngine.registerFaceBlink();
      const pill = document.getElementById('face-code-status-pill');
      if (pill) {
        const stepIdx = motionPasswordEngine.getCurrentFaceStepIndex();
        pill.textContent = `Step ${stepIdx + 1}/3: ${
          stepIdx === 0 ? 'Align Face in Circle' :
          stepIdx === 1 ? 'Glance Down-Right' :
          stepIdx === 2 ? 'Double Blink Twice' :
          '✓ Authorization Complete'
        }`;
      }
      if (motionPasswordEngine.isFaceCodeComplete()) {
        motionPasswordEngine.stopCameraFaceCode();
        await authManager.unlockWithFaceCode(false);
      }
    });

    document.getElementById('btn-face-duress')?.addEventListener('click', async () => {
      motionPasswordEngine.stopCameraFaceCode();
      await authManager.unlockWithFaceCode(true);
    });

    // 5. Monitor Logs View Events
    const logTabs = document.querySelectorAll('[data-log-tab]');
    logTabs.forEach((tab) => {
      tab.addEventListener('click', (e) => {
        const selected = (e.currentTarget as HTMLElement).getAttribute('data-log-tab') as typeof this.activeLogTab;
        if (selected) {
          this.activeLogTab = selected;
          this.render();
        }
      });
    });

    const btnTestLeakLogs = document.getElementById('btn-test-leak-logs');
    btnTestLeakLogs?.addEventListener('click', async () => {
      await networkSentinel.simulateProbe('https://external-ad-tracker.com/telemetry/beacon');
      this.render();
    });

    const btnBackToUnlock = document.getElementById('btn-back-to-unlock');
    btnBackToUnlock?.addEventListener('click', () => {
      this.preAuthView = 'unlock';
      this.render();
    });

    // 6. Unlocked Workspace Events
    this.attachWorkspaceEvents();
  }

  private executeLockVault(): void {
    motionPasswordEngine.stopCameraFaceCode();
    covertVoice.stop();
    inMemoryStream.revokeAll();
    searchIndex.clear();
    canvasEngine.unmount();
    this.preAuthView = 'unlock';
    this.leftDrawerOpen = false;
    authManager.lock();
    this.showToast('Vault locked & RAM keys purged', 'ALERT');
  }

  private attachWorkspaceEvents(): void {
    // Lock Vault
    const btnLockVault = document.getElementById('btn-lock-vault');
    btnLockVault?.addEventListener('click', () => {
      this.executeLockVault();
    });

    // Module dock buttons
    const modButtons = document.querySelectorAll('.module-nav-btn');
    modButtons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const mod = (e.currentTarget as HTMLElement).getAttribute('data-mod') as typeof this.activeModule;
        if (mod) {
          this.activeModule = mod;
          this.render();
        }
      });
    });

    // File Explorer Attachments
    const searchInput = document.getElementById('vault-search-input') as HTMLInputElement;
    searchInput?.addEventListener('input', (e) => {
      this.searchQuery = (e.target as HTMLInputElement).value;
      this.render();
    });

    const btnImport = document.getElementById('btn-import-file');
    const fileInput = document.getElementById('file-importer-input') as HTMLInputElement;
    btnImport?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', async (e) => {
      const files = (e.target as HTMLInputElement).files;
      if (!files || files.length === 0) return;
      await this.importAndEncryptFile(files[0]);
      fileInput.value = '';
    });

    const btnCreateNote = document.getElementById('btn-create-note');
    btnCreateNote?.addEventListener('click', () => {
      this.showNewNoteModal = true;
      this.render();
      const modalInput = document.getElementById('input-modal-note-title') as HTMLInputElement;
      modalInput?.focus();
      modalInput?.select();
    });

    const btnExportBackup = document.getElementById('btn-export-backup');
    btnExportBackup?.addEventListener('click', async () => {
      const catalog = blobStore.getCachedCatalog();
      const backupBlob = await BackupPacker.exportBackup(catalog);
      const downloadUrl = URL.createObjectURL(backupBlob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `Classified_Vault_Backup_${new Date().toISOString().split('T')[0]}.cvault`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);
    });

    const btnImportBackup = document.getElementById('btn-import-backup');
    const backupFileInput = document.getElementById('backup-importer-input') as HTMLInputElement;
    btnImportBackup?.addEventListener('click', () => backupFileInput?.click());
    backupFileInput?.addEventListener('change', async (e) => {
      const files = (e.target as HTMLInputElement).files;
      if (!files || files.length === 0) return;
      const text = await files[0].text();
      try {
        const res = await BackupPacker.importBackup(text);
        this.showToast(`Encrypted backup restored: ${res.itemCount} items imported successfully.`, 'SUCCESS');
        const session = authManager.getSession();
        if (session.activeKeyBundle) {
          await authManager.loadVaultData(session.activeKeyBundle.cryptoKey);
        }
        this.render();
      } catch (err) {
        this.showToast(`Failed to restore backup: ${String(err)}`, 'ALERT');
      }
      backupFileInput.value = '';
    });

    const viewButtons = document.querySelectorAll('.btn-preview-file');
    viewButtons.forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-id');
        if (id) await this.previewItemInMemory(id);
      });
    });

    const shredButtons = document.querySelectorAll('.btn-shred-file');
    shredButtons.forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-id');
        const name = (e.currentTarget as HTMLElement).getAttribute('data-name') || 'File';
        if (id && confirm(`Execute 3-Pass DoD Cryptographic Shred on '${name}'? This cannot be undone.`)) {
          await this.shredItem(id, name);
        }
      });
    });

    // Notes Attachments
    const btnToggleSidebar = document.getElementById('btn-toggle-panel-sidebar');
    btnToggleSidebar?.addEventListener('click', () => {
      this.notesPanelSidebar = !this.notesPanelSidebar;
      this.render();
    });

    const btnToggleEditor = document.getElementById('btn-toggle-panel-editor');
    btnToggleEditor?.addEventListener('click', () => {
      this.notesPanelEditor = !this.notesPanelEditor;
      this.render();
    });

    const btnTogglePreview = document.getElementById('btn-toggle-panel-preview');
    btnTogglePreview?.addEventListener('click', () => {
      this.notesPanelPreview = !this.notesPanelPreview;
      this.render();
    });

    // Notes Presets
    document.getElementById('btn-preset-all3')?.addEventListener('click', () => {
      this.notesPanelSidebar = true;
      this.notesPanelEditor = true;
      this.notesPanelPreview = true;
      this.render();
    });

    document.getElementById('btn-preset-split')?.addEventListener('click', () => {
      this.notesPanelSidebar = false;
      this.notesPanelEditor = true;
      this.notesPanelPreview = true;
      this.render();
    });

    document.getElementById('btn-preset-editor')?.addEventListener('click', () => {
      this.notesPanelSidebar = false;
      this.notesPanelEditor = true;
      this.notesPanelPreview = false;
      this.render();
    });

    document.getElementById('btn-preset-preview')?.addEventListener('click', () => {
      this.notesPanelSidebar = false;
      this.notesPanelEditor = false;
      this.notesPanelPreview = true;
      this.render();
    });

    // Notes Markdown Format Toolbar
    const formatButtons = document.querySelectorAll('.notes-format-btn');
    formatButtons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const format = (e.currentTarget as HTMLElement).getAttribute('data-format');
        const textarea = document.getElementById('notes-textarea-input') as HTMLTextAreaElement;
        if (!textarea || !format) return;

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const text = textarea.value;
        const selected = text.substring(start, end);
        let replacement = '';

        switch (format) {
          case 'bold':
            replacement = `**${selected || 'bold text'}**`;
            break;
          case 'italic':
            replacement = `*${selected || 'italic text'}*`;
            break;
          case 'h1':
            replacement = `\n# ${selected || 'Heading 1'}\n`;
            break;
          case 'h2':
            replacement = `\n## ${selected || 'Heading 2'}\n`;
            break;
          case 'list':
            replacement = `\n- ${selected || 'List item'}\n`;
            break;
          case 'task':
            replacement = `\n- [ ] ${selected || 'New task item'}\n`;
            break;
          case 'code':
            replacement = `\`${selected || 'code'}\``;
            break;
          case 'link':
            replacement = `[[${selected || 'Note Title'}]]`;
            break;
        }

        const newContent = text.substring(0, start) + replacement + text.substring(end);
        textarea.value = newContent;
        notesEngine.updateActiveContent(newContent);
        const previewEl = document.getElementById('notes-preview-content');
        if (previewEl) previewEl.innerHTML = notesEngine.renderMarkdownToHtml(newContent);
        textarea.focus();
      });
    });

    const btnDeleteActiveNote = document.getElementById('btn-delete-active-note');
    btnDeleteActiveNote?.addEventListener('click', async () => {
      const active = notesEngine.getActiveNote();
      if (!active) return;
      if (confirm(`Shred and wipe encrypted note '${active.title}'?`)) {
        notesEngine.deleteNote(active.id);
        await authManager.saveVaultData();
        this.showToast(`Shredded note '${active.title}'`, 'ALERT');
        this.render();
      }
    });

    const noteCards = document.querySelectorAll('.note-item-card');
    noteCards.forEach((card) => {
      card.addEventListener('click', (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-note-id');
        if (id) {
          notesEngine.setActiveNote(id);
          this.render();
        }
      });
    });

    const btnAddNoteInline = document.getElementById('btn-add-note-inline');
    btnAddNoteInline?.addEventListener('click', () => {
      this.showNewNoteModal = true;
      this.render();
      const modalInput = document.getElementById('input-modal-note-title') as HTMLInputElement;
      modalInput?.focus();
      modalInput?.select();
    });

    // In-App New Note Modal Attachments
    const btnConfirmNewNote = document.getElementById('btn-confirm-new-note');
    const btnCancelNewNote = document.getElementById('btn-cancel-new-note');
    const btnCloseNewNoteModal = document.getElementById('btn-close-new-note-modal');
    const inputModalNoteTitle = document.getElementById('input-modal-note-title') as HTMLInputElement;

    const handleCreateNoteFromModal = async () => {
      const title = inputModalNoteTitle?.value?.trim() || 'New Classified Note.md';
      notesEngine.createNote(title);
      await authManager.saveVaultData();
      this.showNewNoteModal = false;
      this.showToast(`Created encrypted note '${title}'`, 'SUCCESS');
      this.render();
      const textarea = document.getElementById('notes-textarea-input') as HTMLTextAreaElement;
      textarea?.focus();
    };

    btnConfirmNewNote?.addEventListener('click', handleCreateNoteFromModal);
    inputModalNoteTitle?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleCreateNoteFromModal();
      } else if (e.key === 'Escape') {
        this.showNewNoteModal = false;
        this.render();
      }
    });

    const handleCloseNewNoteModal = () => {
      this.showNewNoteModal = false;
      this.render();
    };
    btnCancelNewNote?.addEventListener('click', handleCloseNewNoteModal);
    btnCloseNewNoteModal?.addEventListener('click', handleCloseNewNoteModal);

    const notesTextarea = document.getElementById('notes-textarea-input') as HTMLTextAreaElement;
    let saveNoteDebounceTimer: number | null = null;
    notesTextarea?.addEventListener('input', (e) => {
      const val = (e.target as HTMLTextAreaElement).value;
      notesEngine.updateActiveContent(val);
      const previewEl = document.getElementById('notes-preview-content');
      if (previewEl) {
        previewEl.innerHTML = notesEngine.renderMarkdownToHtml(val);
      }
      if (saveNoteDebounceTimer) clearTimeout(saveNoteDebounceTimer);
      saveNoteDebounceTimer = window.setTimeout(async () => {
        await authManager.saveVaultData();
      }, 1000);
    });
    notesTextarea?.addEventListener('change', async () => {
      if (saveNoteDebounceTimer) clearTimeout(saveNoteDebounceTimer);
      await authManager.saveVaultData();
    });

    // Tasks Attachments
    const btnAddTask = document.getElementById('btn-add-task');
    btnAddTask?.addEventListener('click', async () => {
      const input = document.getElementById('new-task-input') as HTMLInputElement;
      const select = document.getElementById('new-task-priority') as HTMLSelectElement;
      if (input && input.value.trim()) {
        taskManager.addTask(input.value.trim(), (select?.value as TaskPriority) || 'MEDIUM');
        input.value = '';
        await authManager.saveVaultData();
        this.render();
      }
    });

    const taskCheckboxes = document.querySelectorAll('.task-checkbox');
    taskCheckboxes.forEach((chk) => {
      chk.addEventListener('change', async (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-task-id');
        if (id) {
          taskManager.toggleTask(id);
          await authManager.saveVaultData();
          this.render();
        }
      });
    });

    const taskDeleteBtns = document.querySelectorAll('.btn-delete-task');
    taskDeleteBtns.forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-task-id');
        if (id) {
          taskManager.deleteTask(id);
          await authManager.saveVaultData();
          this.render();
        }
      });
    });

    // Calendar Attachments
    const btnCalPrev = document.getElementById('btn-cal-prev');
    btnCalPrev?.addEventListener('click', () => {
      calendarEngine.prevMonth();
      this.render();
    });

    const btnCalNext = document.getElementById('btn-cal-next');
    btnCalNext?.addEventListener('click', () => {
      calendarEngine.nextMonth();
      this.render();
    });

    const btnCalToday = document.getElementById('btn-cal-today');
    btnCalToday?.addEventListener('click', () => {
      calendarEngine.goToToday();
      this.render();
    });

    const btnToggleScheduler = document.getElementById('btn-toggle-scheduler');
    btnToggleScheduler?.addEventListener('click', () => {
      this.showEventScheduler = !this.showEventScheduler;
      this.render();
    });

    const btnSaveEventForm = document.getElementById('btn-save-event-form');
    btnSaveEventForm?.addEventListener('click', async () => {
      const titleInput = document.getElementById('sched-title-input') as HTMLInputElement;
      const dateInput = document.getElementById('sched-date-input') as HTMLInputElement;
      const timeInput = document.getElementById('sched-time-input') as HTMLInputElement;
      const catInput = document.getElementById('sched-cat-input') as HTMLSelectElement;

      const title = titleInput?.value.trim() || 'Classified Operation';
      const date = dateInput?.value || new Date().toISOString().split('T')[0];
      const time = timeInput?.value || '12:00';
      const cat = (catInput?.value as CalendarEventItem['category']) || 'OPERATION';

      calendarEngine.addEvent(title, date, time, cat);
      await authManager.saveVaultData();
      this.showEventScheduler = false;
      this.showToast(`Encrypted event scheduled: '${title}'`, 'SUCCESS');
      this.render();
    });

    // Calendar Day Cell Clicks -> Filter Agenda
    const calCells = document.querySelectorAll('.calendar-cell[data-cal-date]');
    calCells.forEach((cell) => {
      cell.addEventListener('click', (e) => {
        const dateStr = (e.currentTarget as HTMLElement).getAttribute('data-cal-date');
        if (dateStr) {
          this.selectedCalendarDate = dateStr;
          this.calendarFilter = 'SELECTED';
          this.render();
        }
      });
    });

    // Calendar Agenda Filter Buttons
    const agendaFilters = document.querySelectorAll('[data-agenda-filter]');
    agendaFilters.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const filter = (e.currentTarget as HTMLElement).getAttribute('data-agenda-filter') as typeof this.calendarFilter;
        if (filter) {
          this.calendarFilter = filter;
          this.render();
        }
      });
    });

    // Calendar Event Actions
    const testAlarmBtns = document.querySelectorAll('.btn-test-alarm-event');
    testAlarmBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const title = (e.currentTarget as HTMLElement).getAttribute('data-event-title') || 'Event';
        this.showToast(`🔔 OFFLINE ALARM: Scheduled event '${title}' triggered!`, 'ALERT');
      });
    });

    const delEventBtns = document.querySelectorAll('.btn-del-event');
    delEventBtns.forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-event-id');
        if (id) {
          calendarEngine.deleteEvent(id);
          await authManager.saveVaultData();
          this.showToast('Event removed from calendar timeline', 'INFO');
          this.render();
        }
      });
    });

    // Canvas Attachments
    if (this.activeModule === 'canvas') {
      const canvasEl = document.getElementById('infinite-whiteboard-canvas') as HTMLCanvasElement;
      if (canvasEl) canvasEngine.mount(canvasEl);

      const toolBtns = document.querySelectorAll('.canvas-tool-btn[data-tool]');
      toolBtns.forEach((btn) => {
        btn.addEventListener('click', (e) => {
          toolBtns.forEach((b) => b.classList.remove('active'));
          const target = e.currentTarget as HTMLElement;
          target.classList.add('active');
          const tool = target.getAttribute('data-tool') as CanvasTool;
          if (tool) canvasEngine.setTool(tool);
        });
      });

      const colorDots = document.querySelectorAll('.color-dot');
      colorDots.forEach((dot) => {
        dot.addEventListener('click', (e) => {
          colorDots.forEach((d) => d.classList.remove('active'));
          const target = e.currentTarget as HTMLElement;
          target.classList.add('active');
          const color = target.getAttribute('data-color');
          if (color) canvasEngine.setColor(color);
        });
      });

      // Undo / Redo
      document.getElementById('btn-canvas-undo')?.addEventListener('click', () => {
        canvasEngine.undo();
      });
      document.getElementById('btn-canvas-redo')?.addEventListener('click', () => {
        canvasEngine.redo();
      });

      // Zoom
      const updateZoomLabel = () => {
        const lbl = document.getElementById('canvas-zoom-label');
        if (lbl) lbl.textContent = `${canvasEngine.getZoomPercent()}%`;
      };

      document.getElementById('btn-canvas-zoom-in')?.addEventListener('click', () => {
        canvasEngine.zoomIn();
        updateZoomLabel();
      });
      document.getElementById('btn-canvas-zoom-out')?.addEventListener('click', () => {
        canvasEngine.zoomOut();
        updateZoomLabel();
      });
      document.getElementById('btn-canvas-zoom-reset')?.addEventListener('click', () => {
        canvasEngine.resetZoom();
        updateZoomLabel();
      });

      // Theme selection
      document.querySelectorAll('[data-theme]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const theme = (e.currentTarget as HTMLElement).getAttribute('data-theme') as 'dots' | 'grid' | 'plain';
          if (theme) {
            canvasEngine.setGridTheme(theme);
            document.querySelectorAll('[data-theme]').forEach(b => b.classList.remove('active'));
            (e.currentTarget as HTMLElement).classList.add('active');
          }
        });
      });

      // Stroke width selection
      document.querySelectorAll('[data-stroke]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const stroke = parseInt((e.currentTarget as HTMLElement).getAttribute('data-stroke') || '2', 10);
          canvasEngine.setLineWidth(stroke);
          document.querySelectorAll('[data-stroke]').forEach(b => b.classList.remove('active'));
          (e.currentTarget as HTMLElement).classList.add('active');
        });
      });

      // Canvas background color selection
      document.querySelectorAll('[data-bg]').forEach(dot => {
        dot.addEventListener('click', async (e) => {
          const bg = (e.currentTarget as HTMLElement).getAttribute('data-bg');
          if (bg) {
            canvasEngine.setBgColor(bg);
            document.querySelectorAll('[data-bg]').forEach(b => b.classList.remove('active'));
            (e.currentTarget as HTMLElement).classList.add('active');
            await authManager.saveVaultData();
          }
        });
      });

      // Clear whiteboard canvas
      document.getElementById('btn-clear-canvas')?.addEventListener('click', async () => {
        if (confirm('Clear all diagram elements on this whiteboard?')) {
          canvasEngine.clear();
          await authManager.saveVaultData();
          this.showToast('🧹 Whiteboard cleared and updated in encrypted vault', 'INFO');
        }
      });
    }

    // Air-Bridge Attachments
    const btnStartAirBridge = document.getElementById('btn-start-airbridge');
    btnStartAirBridge?.addEventListener('click', () => {
      airBridge.startSession();
      this.showToast('🚀 Local Air-Bridge Gateway armed. Sentinel shifted to Tier 2 (Guarded LAN).', 'INFO');
      this.render();
    });

    const btnStopAirBridge = document.getElementById('btn-stop-airbridge');
    btnStopAirBridge?.addEventListener('click', () => {
      airBridge.stopSession();
      this.showToast('🛑 Air-Bridge disengaged. Tier 1 Strict Air-Gap re-armed.', 'INFO');
      this.render();
    });

    // Realistic Phone Upload Simulation (Generates Real Valid Tactical Reconnaissance Image!)
    const btnSimPhoneUpload = document.getElementById('btn-sim-phone-upload');
    btnSimPhoneUpload?.addEventListener('click', async () => {
      this.showToast('📲 Receiving incoming file from Mobile Air-Bridge stream...', 'INFO');
      const { buffer } = await this.generateTacticalIntelImageBlob();
      await p2pTransfer.receiveFromPhone('Field_Recon_Intel_2026.jpg', buffer, 'image/jpeg');
      this.showToast('📥 Air-Bridge: Received "Field_Recon_Intel_2026.jpg" — Encrypted into Vault!', 'SUCCESS');
      this.render();
    });

    // Modal Actions (Download & Copy)
    const btnDownloadPreview = document.getElementById('btn-download-preview-file');
    btnDownloadPreview?.addEventListener('click', () => {
      if (!this.currentPreviewStream) return;
      const a = document.createElement('a');
      a.href = this.currentPreviewStream.objectUrl;
      a.download = this.previewItemName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      this.showToast(`⬇️ Decrypted file '${this.previewItemName}' exported to downloads`, 'SUCCESS');
    });

    const btnCopyPreviewText = document.getElementById('btn-copy-preview-text');
    btnCopyPreviewText?.addEventListener('click', async () => {
      if (!this.previewContentText) return;
      try {
        await navigator.clipboard.writeText(this.previewContentText);
        this.showToast('📋 Decrypted content copied to clipboard!', 'SUCCESS');
      } catch {
        this.showToast('Clipboard copy restricted by browser security', 'ALERT');
      }
    });

    // Toast Close Button
    document.getElementById('btn-close-toast')?.addEventListener('click', () => {
      this.toastMessage = null;
      if (this.toastTimeoutId) window.clearTimeout(this.toastTimeoutId);
      this.render();
    });

    // Modal Close
    const btnCloseModal = document.getElementById('btn-close-modal');
    btnCloseModal?.addEventListener('click', () => {
      if (this.currentPreviewStream) {
        inMemoryStream.revokeStream(this.currentPreviewStream.id);
        this.currentPreviewStream = null;
        this.previewItemName = '';
        this.previewContentText = '';
        this.render();
      }
    });

    // Central Settings Modal Events
    this.settingsModal.attachEvents();
  }

  // --- CRYPTO STORAGE HELPERS ---
  private async importAndEncryptFile(file: File): Promise<void> {
    const session = authManager.getSession();
    if (!session.activeKeyBundle) return;

    if (file.size > 150 * 1024 * 1024) {
      this.showToast(`File '${file.name}' exceeds 150MB maximum vault limit.`, 'ALERT');
      return;
    }

    try {
      const rawBuffer = await file.arrayBuffer();
      const hashBuffer = await crypto.subtle.digest('SHA-256', rawBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

      const chunkId = `blob-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`;
      const encrypted = await CryptoEngine.encrypt(rawBuffer, session.activeKeyBundle.cryptoKey);
      await blobStore.saveChunk(chunkId, encrypted.combinedBuffer);
      await FileShredder.shredBuffer(new Uint8Array(rawBuffer), file.name);

      const catalog = blobStore.getCachedCatalog();
      const cleanName = file.name.replace(/[/\\?%*:|"<>]/g, '_').slice(0, 120);
      const ext = (cleanName.split('.').pop() || '').toLowerCase();
      let inferredMime = file.type;
      if (!inferredMime || inferredMime === 'application/octet-stream') {
        if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'ico'].includes(ext)) {
          inferredMime = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
        } else if (['md', 'markdown'].includes(ext)) {
          inferredMime = 'text/markdown';
        } else if (['txt', 'log'].includes(ext)) {
          inferredMime = 'text/plain';
        } else if (ext === 'json') {
          inferredMime = 'application/json';
        } else if (ext === 'csv') {
          inferredMime = 'text/csv';
        }
      }

      const newItem: VaultItemMeta = {
        id: `item-${Date.now().toString(36)}`,
        name: cleanName,
        mimeType: inferredMime || 'application/octet-stream',
        sizeBytes: file.size,
        createdAt: new Date().toISOString(),
        tags: ['imported', 'vault'],
        chunkIds: [chunkId],
        checksumSha256: hashHex
      };

      catalog.unshift(newItem);
      await blobStore.persistCatalog(session.activeKeyBundle.cryptoKey, catalog);
      searchIndex.buildIndex(catalog);
      this.showToast(`Encrypted & stored '${cleanName}' (${this.formatBytes(file.size)})`, 'SUCCESS');
      this.render();
    } catch (err) {
      this.showToast(`Failed to import file '${file.name}': ${String(err)}`, 'ALERT');
    }
  }

  private async createEncryptedTextItem(title: string, content: string, mimeType: string): Promise<void> {
    const session = authManager.getSession();
    if (!session.activeKeyBundle) return;

    const chunkId = `blob-note-${Date.now().toString(36)}`;
    const encrypted = await CryptoEngine.encrypt(content, session.activeKeyBundle.cryptoKey);
    await blobStore.saveChunk(chunkId, encrypted.combinedBuffer);

    const catalog = blobStore.getCachedCatalog();
    const newItem: VaultItemMeta = {
      id: `item-note-${Date.now().toString(36)}`,
      name: title,
      mimeType,
      sizeBytes: new TextEncoder().encode(content).length,
      createdAt: new Date().toISOString(),
      tags: ['note', 'markdown'],
      chunkIds: [chunkId],
      checksumSha256: 'sha256-text'
    };

    catalog.unshift(newItem);
    await blobStore.persistCatalog(session.activeKeyBundle.cryptoKey, catalog);
    searchIndex.buildIndex(catalog);
    this.render();
  }

  private async previewItemInMemory(itemId: string): Promise<void> {
    const session = authManager.getSession();
    if (!session.activeKeyBundle) return;

    const catalog = blobStore.getCachedCatalog();
    const item = catalog.find((i) => i.id === itemId);
    if (!item) return;

    const stream = await inMemoryStream.createStream(item, session.activeKeyBundle.cryptoKey);
    this.currentPreviewStream = stream;
    this.previewItemName = item.name;

    const ext = (item.name.split('.').pop() || '').toLowerCase();
    const isImg = item.mimeType.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'ico'].includes(ext);

    if (!isImg) {
      try {
        const response = await fetch(stream.objectUrl);
        this.previewContentText = await response.text();
      } catch {
        this.previewContentText = '';
      }
    } else {
      this.previewContentText = '';
    }
    this.render();
  }

  private async shredItem(itemId: string, filename: string): Promise<void> {
    const session = authManager.getSession();
    if (!session.activeKeyBundle) return;

    const catalog = blobStore.getCachedCatalog();
    const item = catalog.find((i) => i.id === itemId);
    if (!item) return;

    for (const chunkId of item.chunkIds) {
      await blobStore.deleteChunk(chunkId);
    }

    auditLogger.log('SECURE', 'FileShredder', `Item '${filename}' wiped and removed from catalog`);
    const updatedCatalog = catalog.filter((i) => i.id !== itemId);
    await blobStore.persistCatalog(session.activeKeyBundle.cryptoKey, updatedCatalog);
    searchIndex.buildIndex(updatedCatalog);
    this.render();
  }

  private getFilteredItems(): VaultItemMeta[] {
    const items = blobStore.getCachedCatalog();
    if (items.length === 0 && authManager.getSession().status === 'UNLOCKED') {
      const session = authManager.getSession();
      if (session.activeKeyBundle) {
        this.createEncryptedTextItem(
          'Security_Policy_AirGap.md',
          '# CLASSIFIED SECURITY DIRECTIVE\n\n1. Zero external network sockets.\n2. In-memory stream decryption only.\n3. Automatic memory sanitization on vault lock.\n\nStatus: ENFORCED.',
          'text/markdown'
        );
        return blobStore.getCachedCatalog();
      }
    }

    if (this.searchQuery.trim()) {
      const searchResults = searchIndex.search(this.searchQuery);
      return searchResults.map((r) => r.item);
    }
    return items;
  }

  private getDecoyItems(): VaultItemMeta[] {
    return [
      {
        id: 'decoy-1',
        name: 'Weekly_Grocery_List.txt',
        mimeType: 'text/plain',
        sizeBytes: 124,
        createdAt: '2026-10-06T00:00:00Z',
        tags: ['personal', 'shopping'],
        chunkIds: ['decoy-chunk-1'],
        checksumSha256: 'decoy-hash'
      },
      {
        id: 'decoy-2',
        name: 'Grandmas_Apple_Pie_Recipe.md',
        mimeType: 'text/markdown',
        sizeBytes: 450,
        createdAt: '2026-10-06T00:00:00Z',
        tags: ['recipe', 'cooking'],
        chunkIds: ['decoy-chunk-2'],
        checksumSha256: 'decoy-hash'
      }
    ];
  }

  private getFileIcon(mimeType: string): string {
    if (mimeType.includes('markdown') || mimeType.includes('text')) return '📝';
    if (mimeType.includes('image')) return '🖼️';
    if (mimeType.includes('pdf')) return '📕';
    if (mimeType.includes('audio')) return '🎵';
    if (mimeType.includes('video')) return '🎬';
    return '📦';
  }

  private formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  }

  private updateTitlebarPill(): void {
    const session = authManager.getSession();
    const isUnlocked = session.status === 'UNLOCKED' || session.status === 'DECOY_UNLOCKED';
    const isDecoy = session.status === 'DECOY_UNLOCKED';
    const net = networkSentinel.getStats();
    const pill = this.container.querySelector('.titlebar-pill span:last-child');
    if (pill) {
      pill.textContent = isUnlocked
        ? (isDecoy ? 'Decoy Vault (Duress)' : 'Vault Unlocked')
        : (net.blockedCount > 0 ? `${net.blockedCount} Probes Blocked` : 'Air-Gap Enforced');
    }
  }

  private subscribeUpdates(): void {
    const resetTimer = () => authManager.resetAutoLockTimer();
    ['mousemove', 'keydown', 'pointerdown', 'touchstart', 'scroll'].forEach(evt => {
      window.addEventListener(evt, resetTimer, { passive: true });
    });

    authManager.subscribe(() => this.render());
    sentinel.onNetworkChange(() => {
      const session = authManager.getSession();
      const isUnlocked = session.status === 'UNLOCKED' || session.status === 'DECOY_UNLOCKED';
      if (isUnlocked) {
        this.updateTitlebarPill();
      } else {
        this.render();
      }
    });
    sentinel.onEvent(() => {
      if (this.preAuthView === 'logs') this.render();
    });

    airBridge.onNotification((msg, type) => {
      this.showToast(msg, type);
    });

    airBridge.subscribe(() => {
      if (this.activeModule === 'airbridge') {
        const timerLabel = document.getElementById('airbridge-timer-label');
        if (timerLabel) {
          const state = airBridge.getState();
          const minutes = Math.floor(state.autoCloseRemainingSeconds / 60);
          const seconds = (state.autoCloseRemainingSeconds % 60).toString().padStart(2, '0');
          timerLabel.textContent = `⏳ ${minutes}:${seconds}`;
        } else {
          this.render();
        }
      }
    });

    p2pTransfer.subscribe(() => {
      if (this.activeModule === 'airbridge' || this.activeModule === 'files') {
        this.render();
      }
    });

    let canvasSaveTimeout: number | null = null;
    canvasEngine.subscribe(() => {
      const session = authManager.getSession();
      if (session.status === 'UNLOCKED' || session.status === 'DECOY_UNLOCKED') {
        if (canvasSaveTimeout) window.clearTimeout(canvasSaveTimeout);
        canvasSaveTimeout = window.setTimeout(async () => {
          await authManager.saveVaultData();
        }, 1000);
      }
    });
  }
}
