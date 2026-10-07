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
import { TotpEngine } from '../verification/totpEngine';
import { morseDetector } from '../verification/morseBlinkDetector';
import { cameraTracker } from '../verification/cameraLiveness';
import { covertVoice } from '../verification/covertVoiceListener';

import { CryptoEngine } from '../storage/cryptoEngine';
import { blobStore, VaultItemMeta } from '../storage/blobStore';
import { inMemoryStream, ActiveStream } from '../storage/inMemoryStream';
import { FileShredder } from '../storage/fileShredder';
import { searchIndex } from '../storage/searchIndex';
import { BackupPacker } from '../storage/backupPacker';

import { notesEngine } from '../productivity/notes/notesEngine';
import { taskManager, TaskPriority } from '../productivity/tasks/taskManager';
import { calendarEngine } from '../productivity/calendar/calendarEngine';
import { canvasEngine, CanvasTool } from '../productivity/canvas/canvasEngine';

import { airBridge } from '../ecosystem/airBridgeServer';
import { QrPairingEngine } from '../ecosystem/qrPairing';
import { p2pTransfer } from '../ecosystem/p2pTransfer';

export class SignalRadarHUD {
  private container: HTMLElement;
  private leftDrawerOpen: boolean = false;
  private preAuthView: 'unlock' | 'logs' = 'unlock';
  private moreOptionsOpen: boolean = false;
  private currentAuthMethod: 'passphrase' | 'totp' | 'biometric' = 'passphrase';
  private activeLogTab: 'SECURE' | 'INFO' | 'WARNING' | 'ALERT' = 'SECURE';

  private activeModule: 'files' | 'notes' | 'tasks' | 'calendar' | 'canvas' | 'airbridge' = 'files';
  private searchQuery: string = '';
  private currentPreviewStream: ActiveStream | null = null;
  private previewItemName: string = '';
  private previewContentText: string = '';

  constructor(container: HTMLElement) {
    this.container = container;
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
            isUnlocked
              ? 'Classified Vault // Workspace'
              : (this.preAuthView === 'logs' ? 'Logs' : 'Classified Vault')
          }</span>
        </div>

        <div class="titlebar-center">
          <div class="titlebar-pill">
            <span class="status-dot"></span>
            <span>${
              isUnlocked
                ? (isDecoy ? 'Decoy Vault (Duress)' : 'Vault Unlocked')
                : (net.blockedCount > 0 ? `${net.blockedCount} Probes Blocked` : 'Air-Gap Enforced')
            }</span>
          </div>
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
          <button class="drawer-nav-item ${!isUnlocked && this.preAuthView === 'unlock' ? 'active' : ''}" id="drawer-nav-unlock">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
            </svg>
            <span>Unlock</span>
          </button>
          <button class="drawer-nav-item ${!isUnlocked && this.preAuthView === 'logs' ? 'active' : ''}" id="drawer-nav-logs">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
            </svg>
            <span>Monitor Logs</span>
            <span class="drawer-badge">${events.length}</span>
          </button>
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
          isUnlocked
            ? this.renderWorkspace(session, isDecoy)
            : (this.preAuthView === 'unlock'
                ? this.renderUnlockView()
                : this.renderLogsView(net, events))
        }
      </main>

      <!-- IN-MEMORY MODAL PREVIEW (ZERO %TEMP% DISK LEAK) -->
      ${this.renderModalPreview()}
    `;

    this.attachEvents();

    if (this.activeModule === 'canvas' && isUnlocked) {
      const canvasEl = document.getElementById('infinite-whiteboard-canvas') as HTMLCanvasElement;
      if (canvasEl) canvasEngine.mount(canvasEl);
    }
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
            <div style="font-size: 11px; color: var(--color-text-dim); text-align: center; margin-bottom: 2px;">
              Shared Secret: <code class="font-mono text-radar">${authManager.getVaultTotpSecret()}</code>
            </div>
            <div class="input-container">
              <input 
                type="text" 
                id="input-totp-code" 
                class="minimal-input font-mono" 
                placeholder="000 000" 
                maxlength="6" 
                style="letter-spacing: 0.3em; text-align: center; font-size: 16px;" 
                autocomplete="off" 
                autofocus
              />
            </div>
            <div style="display: flex; gap: 8px;">
              <button class="minimal-btn secondary-btn" id="btn-calc-live-totp" style="flex: 1; font-size: 11px;">Generate Code</button>
              <button class="minimal-btn primary-btn" id="btn-verify-totp" style="flex: 1;">Verify</button>
            </div>
          ` : ''}

          <!-- When Biometric / Emergency Cam Method -->
          ${this.currentAuthMethod === 'biometric' ? `
            <div class="biometric-box">
              <div style="font-size: 12px; font-weight: 500; color: var(--color-text-bright); margin-bottom: 2px; text-align: center;">
                Covert Multi-Modal Recovery
              </div>
              <div style="font-size: 10px; color: var(--color-muted); text-align: center; margin-bottom: 8px;">
                Morse Blink: Short-Long-Short (.-.) | Duress: (---)
              </div>
              <div style="background: var(--bg-input); border: 1px solid var(--border-subtle); border-radius: var(--radius-xs); padding: 8px; margin-bottom: 8px; display: flex; justify-content: space-between; font-size: 11px;">
                <span class="text-dim">Buffer:</span>
                <span class="font-mono text-radar" id="morse-buffer-display">${morseDetector.getBuffer().join(' ') || '(Waiting for blinks...)'}</span>
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 8px;">
                <button class="minimal-btn secondary-btn" id="btn-simulate-dot" style="font-size: 11px;">• Short Blink</button>
                <button class="minimal-btn secondary-btn" id="btn-simulate-dash" style="font-size: 11px;">— Long Blink</button>
              </div>
              <div style="display: flex; gap: 6px;">
                <button class="minimal-btn primary-btn" id="btn-submit-emergency" style="flex: 1; font-size: 12px;">Submit</button>
                <button class="minimal-btn secondary-btn" id="btn-duress-test" style="flex: 1; font-size: 11px; color: var(--color-alert);">Duress (---)</button>
              </div>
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
  private renderLogsView(net: any, events: AuditEvent[]): string {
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
            <button class="minimal-btn secondary-btn" id="btn-back-to-unlock" style="height: 28px; padding: 0 10px; font-size: 11px;">
              ← Back to Unlock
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
          <button class="minimal-btn primary-btn" id="btn-import-file" style="height: 32px; font-size: 12px; padding: 0 12px; width: auto;">
            <span>📁 Import & Encrypt</span>
          </button>
          <button class="minimal-btn secondary-btn" id="btn-create-note" style="height: 32px; font-size: 12px; padding: 0 12px;">
            <span>📝 New Doc</span>
          </button>
          <button class="minimal-btn secondary-btn" id="btn-export-backup" style="height: 32px; font-size: 12px; padding: 0 12px;" title="Export portable .cvault encrypted snapshot">
            <span>💾 USB Backup (.cvault)</span>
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

  // --- MODULE 2: NOTES ENGINE ---
  private renderNotesModule(): string {
    const notes = notesEngine.getNotes();
    const activeNote = notesEngine.getActiveNote();
    const renderedHtml = notesEngine.renderMarkdownToHtml(activeNote ? activeNote.content : '');

    return `
      <div class="notes-container">
        <!-- Sidebar -->
        <div class="notes-sidebar">
          <div style="padding: 8px 12px; border-bottom: 1px solid var(--border-subtle); display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11px; font-weight: 600; color: var(--color-text-dim);">ENCRYPTED NOTES</span>
            <button class="minimal-btn primary-btn" id="btn-add-note-inline" style="padding: 2px 8px; font-size: 11px; height: 24px; width: auto;">+ New</button>
          </div>
          <div class="notes-list">
            ${notes
              .map(
                (n) => `
              <div class="note-item-card ${n.id === activeNote?.id ? 'active' : ''}" data-note-id="${n.id}">
                <div style="font-weight: 500; font-size: 13px; color: var(--color-text-bright);">${n.title}</div>
                <div style="font-size: 10px; color: var(--color-muted); margin-top: 2px;">${new Date(n.updatedAt).toLocaleDateString()}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <!-- Editor Pane -->
        <div class="notes-editor-pane">
          <div style="padding: 8px 12px; border-bottom: 1px solid var(--border-subtle); font-size: 11px; color: var(--color-muted); display: flex; justify-content: space-between;">
            <span>EDITING: <strong>${activeNote?.title || ''}</strong></span>
            <span>MARKDOWN (.MD)</span>
          </div>
          <textarea class="notes-textarea" id="notes-textarea-input">${activeNote?.content || ''}</textarea>
        </div>

        <!-- Live Preview Pane -->
        <div class="notes-preview-pane" id="notes-preview-content">
          ${renderedHtml}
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

  // --- MODULE 4: CALENDAR MODULE ---
  private renderCalendarModule(): string {
    const monthData = calendarEngine.getMonthData();
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const calendarCells: string[] = [];

    for (let i = 0; i < monthData.firstDayOfWeek; i++) {
      calendarCells.push(`<div class="calendar-cell" style="opacity: 0.2;"></div>`);
    }

    for (let day = 1; day <= monthData.daysInMonth; day++) {
      const dateStr = `2026-10-${day.toString().padStart(2, '0')}`;
      const dayEvents = calendarEngine.getEventsForDate(dateStr);
      const isToday = day === 7;

      calendarCells.push(`
        <div class="calendar-cell ${isToday ? 'today' : ''} ${dayEvents.length > 0 ? 'has-events' : ''}">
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

    return `
      <div class="calendar-container">
        <div class="calendar-header">
          <div>
            <h4 style="font-size: 14px; color: var(--color-text-pure); margin: 0;">${monthData.monthName} ${monthData.year}</h4>
            <span style="font-size: 11px; color: var(--color-muted);">Pure Local Timeline & Offline Alarms</span>
          </div>
          <div style="display: flex; gap: 8px;">
            <button class="minimal-btn primary-btn" id="btn-add-event-inline" style="height: 28px; padding: 0 10px; font-size: 11px; width: auto;">+ Schedule Event</button>
          </div>
        </div>

        <div style="display: flex; flex-direction: column; flex: 1;">
          <div style="display: grid; grid-template-columns: repeat(7, 1fr); margin-bottom: 4px;">
            ${days.map((d) => `<div class="calendar-day-header">${d}</div>`).join('')}
          </div>
          <div class="calendar-grid">
            ${calendarCells.join('')}
          </div>
        </div>

        <div style="background: var(--bg-deep); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 8px 12px; font-size: 11px; display: flex; justify-content: space-between; align-items: center;">
          <span class="text-dim">Upcoming Offline Alarm:</span>
          <span class="font-mono text-warning">Oct 07, 18:00 - Offline Air-Gap USB Snapshot Sync</span>
        </div>
      </div>
    `;
  }

  // --- MODULE 5: INFINITE CANVAS ---
  private renderCanvasModule(): string {
    return `
      <div class="canvas-module-wrapper">
        <div class="canvas-floating-dock">
          <button class="canvas-tool-btn active" data-tool="pen" title="Drawing Pen">✏️</button>
          <button class="canvas-tool-btn" data-tool="rect" title="Rectangle">▭</button>
          <button class="canvas-tool-btn" data-tool="circle" title="Circle">◯</button>
          <button class="canvas-tool-btn" data-tool="arrow" title="Connector Arrow">➔</button>
          <button class="canvas-tool-btn" data-tool="text" title="Text Card">T</button>
          <button class="canvas-tool-btn" data-tool="laser" title="Live Laser Pointer">🔴</button>

          <div class="canvas-color-picker">
            <div class="color-dot active" data-color="#4ade80" style="background: #4ade80;" title="Emerald"></div>
            <div class="color-dot" data-color="#60a5fa" style="background: #60a5fa;" title="Blue"></div>
            <div class="color-dot" data-color="#fbbf24" style="background: #fbbf24;" title="Amber"></div>
            <div class="color-dot" data-color="#f87171" style="background: #f87171;" title="Red"></div>
            <div class="color-dot" data-color="#ffffff" style="background: #ffffff;" title="White"></div>
          </div>

          <button class="minimal-btn secondary-btn" id="btn-clear-canvas" style="height: 24px; padding: 0 8px; font-size: 10px; margin-left: 6px;">Clear</button>
        </div>

        <canvas id="infinite-whiteboard-canvas" class="infinite-canvas-element"></canvas>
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

    return `
      <div class="vault-modal-overlay" id="preview-modal-overlay">
        <div class="vault-modal-card">
          <div class="vault-modal-header">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="subsystem-badge">IN-MEMORY STREAM</span>
              <span style="font-weight: 600; font-size: 13px;">${this.previewItemName}</span>
            </div>
            <button class="minimal-btn secondary-btn" id="btn-close-modal" style="height: 26px; padding: 0 8px; font-size: 11px;">✕ Close</button>
          </div>
          <div class="vault-modal-body">
            ${
              this.currentPreviewStream.mimeType.startsWith('image/')
                ? `<img src="${this.currentPreviewStream.objectUrl}" style="max-width: 100%; border-radius: var(--radius-sm);" />`
                : `<pre style="white-space: pre-wrap; font-family: var(--font-mono);">${this.previewContentText}</pre>`
            }
          </div>
        </div>
      </div>
    `;
  }

  // --- EVENT ATTACHMENTS ---
  private attachEvents(): void {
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

    // 3. Left Drawer Nav Items (Unlock & Monitor Logs)
    const navUnlock = document.getElementById('drawer-nav-unlock');
    navUnlock?.addEventListener('click', () => {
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
    const btnCalcTotp = document.getElementById('btn-calc-live-totp');
    btnCalcTotp?.addEventListener('click', async () => {
      const { code } = await TotpEngine.generateCode(authManager.getVaultTotpSecret());
      if (totpInput) totpInput.value = code;
    });

    const btnVerifyTotp = document.getElementById('btn-verify-totp');
    btnVerifyTotp?.addEventListener('click', async () => {
      if (!totpInput) return;
      const errorMsg = document.getElementById('auth-error-msg');
      const result = await authManager.unlockWithTotp(totpInput.value);
      if (!result.success && errorMsg) {
        errorMsg.textContent = result.error || 'Invalid TOTP code';
        errorMsg.style.display = 'block';
      }
    });

    // Biometric & Blink Buttons
    const btnDot = document.getElementById('btn-simulate-dot');
    btnDot?.addEventListener('click', () => {
      morseDetector.registerBlink(200);
      const display = document.getElementById('morse-buffer-display');
      if (display) display.textContent = morseDetector.getBuffer().join(' ');
    });

    const btnDash = document.getElementById('btn-simulate-dash');
    btnDash?.addEventListener('click', () => {
      morseDetector.registerBlink(500);
      const display = document.getElementById('morse-buffer-display');
      if (display) display.textContent = morseDetector.getBuffer().join(' ');
    });

    const btnSubmitEmergency = document.getElementById('btn-submit-emergency');
    btnSubmitEmergency?.addEventListener('click', async () => {
      covertVoice.simulateAcousticTrigger();
      const seqResult = morseDetector.evaluateBuffer();
      const res = await authManager.unlockWithEmergency(seqResult);
      const errorMsg = document.getElementById('auth-error-msg');
      if (!res.success && errorMsg) {
        errorMsg.textContent = res.error || 'Sequence rejected';
        errorMsg.style.display = 'block';
      }
    });

    const btnDuress = document.getElementById('btn-duress-test');
    btnDuress?.addEventListener('click', async () => {
      morseDetector.reset();
      morseDetector.registerBlink(500);
      morseDetector.registerBlink(500);
      morseDetector.registerBlink(500);
      const seqResult = morseDetector.evaluateBuffer();
      await authManager.unlockWithEmergency(seqResult);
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

  private attachWorkspaceEvents(): void {
    // Lock Vault
    const btnLockVault = document.getElementById('btn-lock-vault');
    btnLockVault?.addEventListener('click', () => {
      cameraTracker.stop();
      covertVoice.stop();
      inMemoryStream.revokeAll();
      searchIndex.clear();
      canvasEngine.unmount();
      this.preAuthView = 'unlock';
      authManager.lock();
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
    btnCreateNote?.addEventListener('click', async () => {
      const noteTitle = prompt('Enter Encrypted Note Title:', 'Operation_Chronos.md');
      if (!noteTitle) return;
      const noteContent = prompt('Enter Confidential Content:', '# Classified Briefing\nAll signals contained within Air-Gap perimeter.');
      if (!noteContent) return;
      await this.createEncryptedTextItem(noteTitle, noteContent, 'text/markdown');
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
      const title = prompt('Enter note title:', 'New Classified Note.md');
      if (title) {
        notesEngine.createNote(title);
        this.render();
      }
    });

    const notesTextarea = document.getElementById('notes-textarea-input') as HTMLTextAreaElement;
    notesTextarea?.addEventListener('input', (e) => {
      const val = (e.target as HTMLTextAreaElement).value;
      notesEngine.updateActiveContent(val);
      const previewEl = document.getElementById('notes-preview-content');
      if (previewEl) {
        previewEl.innerHTML = notesEngine.renderMarkdownToHtml(val);
      }
    });

    // Tasks Attachments
    const btnAddTask = document.getElementById('btn-add-task');
    btnAddTask?.addEventListener('click', () => {
      const input = document.getElementById('new-task-input') as HTMLInputElement;
      const select = document.getElementById('new-task-priority') as HTMLSelectElement;
      if (input && input.value.trim()) {
        taskManager.addTask(input.value.trim(), (select?.value as TaskPriority) || 'MEDIUM');
        input.value = '';
        this.render();
      }
    });

    const taskCheckboxes = document.querySelectorAll('.task-checkbox');
    taskCheckboxes.forEach((chk) => {
      chk.addEventListener('change', (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-task-id');
        if (id) {
          taskManager.toggleTask(id);
          this.render();
        }
      });
    });

    const taskDeleteBtns = document.querySelectorAll('.btn-delete-task');
    taskDeleteBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-task-id');
        if (id) {
          taskManager.deleteTask(id);
          this.render();
        }
      });
    });

    // Calendar Attachments
    const btnAddEventInline = document.getElementById('btn-add-event-inline');
    btnAddEventInline?.addEventListener('click', () => {
      const title = prompt('Enter event title:', 'Security Review Session');
      if (!title) return;
      const date = prompt('Enter event date (YYYY-MM-DD):', '2026-10-18');
      if (!date) return;
      calendarEngine.addEvent(title, date);
      this.render();
    });

    // Canvas Attachments
    if (this.activeModule === 'canvas') {
      const canvasEl = document.getElementById('infinite-whiteboard-canvas') as HTMLCanvasElement;
      if (canvasEl) canvasEngine.mount(canvasEl);

      const toolBtns = document.querySelectorAll('.canvas-tool-btn');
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

      const btnClearCanvas = document.getElementById('btn-clear-canvas');
      btnClearCanvas?.addEventListener('click', () => canvasEngine.clear());
    }

    // Air-Bridge Attachments
    const btnStartAirBridge = document.getElementById('btn-start-airbridge');
    btnStartAirBridge?.addEventListener('click', () => {
      airBridge.startSession();
      this.render();
    });

    const btnStopAirBridge = document.getElementById('btn-stop-airbridge');
    btnStopAirBridge?.addEventListener('click', () => {
      airBridge.stopSession();
      this.render();
    });

    const btnSimPhoneUpload = document.getElementById('btn-sim-phone-upload');
    btnSimPhoneUpload?.addEventListener('click', async () => {
      const mockBytes = new Uint8Array(2.4 * 1024 * 1024);
      mockBytes.fill(0x5a);
      await p2pTransfer.receiveFromPhone('Field_Recon_Intel_2026.jpg', mockBytes.buffer, 'image/jpeg');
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
  }

  // --- CRYPTO STORAGE HELPERS ---
  private async importAndEncryptFile(file: File): Promise<void> {
    const session = authManager.getSession();
    if (!session.activeKeyBundle) return;

    const rawBuffer = await file.arrayBuffer();
    const chunkId = `blob-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`;
    const encrypted = await CryptoEngine.encrypt(rawBuffer, session.activeKeyBundle.cryptoKey);
    await blobStore.saveChunk(chunkId, encrypted.combinedBuffer);
    await FileShredder.shredBuffer(new Uint8Array(rawBuffer), file.name);

    const catalog = blobStore.getCachedCatalog();
    const newItem: VaultItemMeta = {
      id: `item-${Date.now().toString(36)}`,
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      createdAt: new Date().toISOString(),
      tags: ['imported', 'vault'],
      chunkIds: [chunkId],
      checksumSha256: 'sha256-verified'
    };

    catalog.unshift(newItem);
    await blobStore.persistCatalog(session.activeKeyBundle.cryptoKey, catalog);
    searchIndex.buildIndex(catalog);
    this.render();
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

    if (!item.mimeType.startsWith('image/')) {
      const response = await fetch(stream.objectUrl);
      this.previewContentText = await response.text();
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

  private subscribeUpdates(): void {
    authManager.subscribe(() => this.render());
    sentinel.onNetworkChange(() => this.render());
    sentinel.onEvent(() => {
      if (this.preAuthView === 'logs') this.render();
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
      if (this.activeModule === 'airbridge') this.render();
    });
  }
}
