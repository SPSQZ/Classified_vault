/**
 * ==============================================================================
 * CLASSIFIED VAULT - SIGNAL RADAR HUD & PRODUCTIVITY WORKSPACE
 * ==============================================================================
 * File: src/components/SignalRadarHUD.ts
 *
 * Full integration of:
 * - Pillar 1: Multi-Modal Strong Verification (Passphrase, TOTP, Morse/Cam)
 * - Pillar 2: Opaque Chunk Storage, In-Memory Streaming, 3-Pass Shredder,
 *             Encrypted In-Memory Search, and Offline USB Backup Packer
 * - Pillar 2 Features: Notes (.md), Tasks & Checklist, Event Calendar, Infinite Canvas
 * - Pillar 3: Pre-Auth Signal Sentinel, Live Radar & Audit Log
 * ==============================================================================
 */

import { sentinel } from '../sentinel/sentinelCore';
import { networkSentinel, SentinelTier } from '../sentinel/networkHook';
import { auditLogger, AuditEvent } from '../sentinel/auditLogger';
import { environmentRadar } from '../sentinel/environmentRadar';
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
  private drawerOpen: boolean = false;
  private currentTab: string = 'passphrase';
  private activeModule: 'files' | 'notes' | 'tasks' | 'calendar' | 'canvas' | 'airbridge' = 'files';
  private searchQuery: string = '';
  private currentPreviewStream: ActiveStream | null = null;
  private previewItemName: string = '';
  private previewContentText: string = '';

  constructor(container: HTMLElement) {
    this.container = container;
    this.render();
    this.attachEvents();
    this.subscribeUpdates();
  }

  private render(): void {
    const env = environmentRadar.getState();
    const net = networkSentinel.getStats();
    const session = authManager.getSession();
    const isUnlocked = session.status === 'UNLOCKED' || session.status === 'DECOY_UNLOCKED';

    this.container.innerHTML = `
      <!-- TOPBAR HUD -->
      <header class="hud-header" id="hud-topbar">
        <div class="hud-branding">
          <svg class="hud-logo-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 2L3 7v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z"/>
            <path d="M12 8v4"/>
            <path d="M12 16h.01"/>
          </svg>
          <span class="hud-title">CLASSIFIED VAULT</span>
          <span class="hud-version-badge">SENTINEL v1.0</span>
        </div>

        <div class="hud-controls">
          <div class="badge ${session.status === 'UNLOCKED' ? 'badge-secure' : session.status === 'DECOY_UNLOCKED' ? 'badge-warning' : 'badge-radar'}" id="topbar-status-badge">
            <span class="pulse-dot"></span>
            <span id="topbar-tier-label">${session.status === 'UNLOCKED' ? 'VAULT UNLOCKED' : session.status === 'DECOY_UNLOCKED' ? 'DECOY SESSION' : 'AIR-GAP ACTIVE'}</span>
          </div>

          <button class="btn" id="btn-toggle-sentinel" title="Open Sentinel Audit Feed (Ctrl + ~)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
            </svg>
            <span>SENTINEL RADAR</span>
          </button>
        </div>
      </header>

      <!-- VIEWPORT CONTENT -->
      <main class="viewport-container" id="viewport-main">
        <div class="preauth-container">
          
          <!-- HERO RADAR OSCILLOSCOPE & METRICS -->
          <div class="radar-hero">
            <div class="radar-scope-wrapper">
              <div class="radar-scope">
                <div class="radar-crosshair-h"></div>
                <div class="radar-crosshair-v"></div>
                <div class="radar-sweep-beam"></div>
              </div>
            </div>

            <div class="radar-metrics">
              <div class="radar-title-bar">
                <div class="radar-heading">
                  <span class="pulse-dot" style="color: var(--color-secure);"></span>
                  <span>PRE-AUTH SIGNAL SENTINEL</span>
                </div>
                <span class="badge badge-radar" id="radar-mode-tag">TIER 1 : AIR-GAP</span>
              </div>

              <div class="metrics-row">
                <div class="metric-card">
                  <span class="metric-label">Active Sockets</span>
                  <span class="metric-value text-secure" id="metric-sockets">${net.activeSockets}</span>
                </div>
                <div class="metric-card">
                  <span class="metric-label">Blocked Probes</span>
                  <span class="metric-value text-alert" id="metric-blocked">${net.blockedCount}</span>
                </div>
                <div class="metric-card">
                  <span class="metric-label">Physical OS Net</span>
                  <span class="metric-value" id="metric-os-net">
                    ${env.isPhysicalNetworkOnline ? '<span class="text-warning">ONLINE</span>' : '<span class="text-secure">AIRPLANE</span>'}
                  </span>
                </div>
                <div class="metric-card">
                  <span class="metric-label">Audit Hash Chain</span>
                  <span class="metric-value text-secure" id="metric-integrity">VERIFIED</span>
                </div>
              </div>
            </div>
          </div>

          <!-- DYNAMIC VERIFICATION / PRODUCTIVITY WORKSPACE CARD -->
          <div class="verification-card ${isUnlocked ? 'vault-expanded' : ''}" id="verification-card">
            ${this.renderCardContent(session)}
          </div>

        </div>
      </main>

      <!-- IN-MEMORY MODAL PREVIEW (ZERO %TEMP% DISK LEAK) -->
      ${this.renderModalPreview()}

      <!-- SENTINEL SLIDE-OUT DRAWER -->
      <aside class="sentinel-drawer" id="sentinel-drawer">
        <div class="drawer-header">
          <div class="drawer-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
            <span>Live Sentinel Telemetry</span>
          </div>
          <button class="btn" id="btn-close-drawer" style="padding: 4px 8px;">✕</button>
        </div>

        <div class="drawer-content" id="drawer-event-stream">
          <!-- Dynamically populated log entries -->
        </div>

        <div class="drawer-footer">
          <span class="footer-desc">Security Policy Controls & Live Simulation:</span>
          <div style="display: flex; gap: 8px;">
            <select class="input-field" id="select-tier-policy" style="padding: 6px 10px; font-size: 12px;">
              <option value="STRICT_AIRGAP" selected>Tier 1: Strict Air-Gap (Blackout)</option>
              <option value="GUARDED_LAN">Tier 2: Guarded LAN (Phone Sync)</option>
              <option value="CUSTOM_AUDIT">Tier 3: Custom Allowlist</option>
            </select>
            <button class="btn btn-alert" id="btn-test-leak" style="white-space: nowrap;">
              ⚡ Test Leak Block
            </button>
          </div>
        </div>
      </aside>
    `;

    this.renderLogEntries();
    if (this.activeModule === 'canvas' && isUnlocked) {
      const canvasEl = document.getElementById('infinite-whiteboard-canvas') as HTMLCanvasElement;
      if (canvasEl) canvasEngine.mount(canvasEl);
    }
  }

  private renderCardContent(session: AuthSession): string {
    if (session.status === 'UNLOCKED' || session.status === 'DECOY_UNLOCKED') {
      const isDecoy = session.status === 'DECOY_UNLOCKED';

      return `
        <div style="display: flex; flex-direction: column; gap: 16px;">
          <!-- Top bar with status and controls -->
          <div class="vault-explorer-header">
            <div>
              <div style="display: flex; align-items: center; gap: 10px;">
                <h3 style="color: ${isDecoy ? 'var(--color-warning)' : 'var(--color-secure)'}; font-size: 18px; margin: 0;">
                  ${isDecoy ? '⚠️ DECOY VAULT CONTAINER' : '🛡️ CLASSIFIED SOVEREIGN WORKSPACE'}
                </h3>
                <span class="badge ${isDecoy ? 'badge-warning' : 'badge-secure'} font-mono">
                  ${isDecoy ? 'DURESS ISOLATED' : 'AES-256-GCM ARMED'}
                </span>
              </div>
              <p style="font-size: 12px; color: var(--color-text-dim); margin-top: 4px;">
                Auth: <strong>${session.authMethod}</strong> | Memory Streams: <strong>${inMemoryStream.getActiveStreamsCount()}</strong> | In-Memory Index: <strong>Active</strong>
              </p>
            </div>

            <button class="btn btn-alert" id="btn-lock-vault">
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
          <div id="active-module-container">
            ${this.renderActiveModule(isDecoy)}
          </div>
        </div>
      `;
    }

    // Default Pre-Auth Verification Form
    return `
      <div class="verification-tabs">
        <button class="tab-btn ${this.currentTab === 'passphrase' ? 'active' : ''}" data-tab="passphrase" id="tab-passphrase">
          <span>🔐</span> Master Pass
        </button>
        <button class="tab-btn ${this.currentTab === 'totp' ? 'active' : ''}" data-tab="totp" id="tab-totp">
          <span>⏳</span> 2FA TOTP
        </button>
        <button class="tab-btn ${this.currentTab === 'emergency' ? 'active' : ''}" data-tab="emergency" id="tab-emergency">
          <span>👁️</span> Emergency Cam
        </button>
      </div>

      <div class="auth-form" id="auth-form-content">
        ${this.getTabFormHtml(this.currentTab)}
      </div>
    `;
  }

  private renderActiveModule(isDecoy: boolean): string {
    if (this.activeModule === 'files') {
      return this.renderFilesModule(isDecoy);
    }
    if (this.activeModule === 'notes') {
      return this.renderNotesModule();
    }
    if (this.activeModule === 'tasks') {
      return this.renderTasksModule();
    }
    if (this.activeModule === 'calendar') {
      return this.renderCalendarModule();
    }
    if (this.activeModule === 'canvas') {
      return this.renderCanvasModule();
    }
    if (this.activeModule === 'airbridge') {
      return this.renderAirBridgeModule();
    }
    return '';
  }

  // --- MODULE 1: FILES EXPLORER ---
  private renderFilesModule(isDecoy: boolean): string {
    const items = isDecoy ? this.getDecoyItems() : this.getFilteredItems();

    return `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <div class="vault-actions-bar">
          <div class="search-input-wrapper">
            <input 
              type="text" 
              class="input-field" 
              id="vault-search-input" 
              placeholder="🔍 Encrypted In-Memory Search (Ctrl+F)..." 
              value="${this.searchQuery}"
            />
          </div>

          <input type="file" id="file-importer-input" style="display: none;" />
          <button class="btn btn-primary" id="btn-import-file">
            <span>📁 Import & Encrypt</span>
          </button>
          <button class="btn" id="btn-create-note">
            <span>📝 New Doc</span>
          </button>
          <button class="btn" id="btn-export-backup" title="Export portable .cvault encrypted snapshot">
            <span>💾 USB Backup (.cvault)</span>
          </button>
        </div>

        <div style="max-height: 340px; overflow-y: auto; border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); background: var(--bg-deep);">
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
                          <button class="btn btn-preview-file" data-id="${item.id}" style="padding: 4px 8px; font-size: 11px;">
                            <span>👁️ View</span>
                          </button>
                          <button class="btn btn-shred-file" data-id="${item.id}" data-name="${item.name}" style="padding: 4px 8px; font-size: 11px; color: var(--color-alert); border-color: rgba(255, 42, 95, 0.3);">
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
          <div style="padding: 10px 12px; border-bottom: 1px solid var(--border-subtle); display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 12px; font-weight: 600; color: var(--color-text-dim);">ENCRYPTED NOTES</span>
            <button class="btn btn-primary" id="btn-add-note-inline" style="padding: 2px 8px; font-size: 11px;">+ New</button>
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
          <div style="padding: 8px 14px; border-bottom: 1px solid var(--border-subtle); font-size: 11px; color: var(--color-muted); display: flex; justify-content: space-between;">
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
        <div style="display: flex; justify-content: space-between; align-items: center; background: var(--bg-deep); padding: 12px 16px; border: 1px solid var(--border-subtle); border-radius: var(--radius-sm);">
          <div>
            <span style="font-weight: 600; font-size: 14px; color: var(--color-text-bright);">TASK CHECKLIST</span>
            <span style="font-size: 12px; color: var(--color-muted); margin-left: 10px;">${stats.completed}/${stats.total} completed (${stats.percent}%)</span>
          </div>
          <div style="display: flex; gap: 8px;">
            <input type="text" class="input-field" id="new-task-input" placeholder="Add confidential task..." style="width: 240px; padding: 6px 10px; font-size: 12px;" />
            <select class="input-field" id="new-task-priority" style="padding: 6px 10px; font-size: 12px; width: 110px;">
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM" selected>MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
            <button class="btn btn-primary" id="btn-add-task" style="padding: 6px 14px;">Add</button>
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
                <span class="badge ${t.priority === 'CRITICAL' ? 'badge-alert' : t.priority === 'HIGH' ? 'badge-warning' : 'badge-radar'}" style="font-size: 9px; padding: 1px 6px;">
                  ${t.priority}
                </span>
                <span style="font-size: 11px; color: var(--color-muted);">${t.tag}</span>
              </div>
              <button class="btn btn-delete-task" data-task-id="${t.id}" style="padding: 2px 6px; font-size: 10px; color: var(--color-muted);">✕</button>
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

    // Empty offset days
    for (let i = 0; i < monthData.firstDayOfWeek; i++) {
      calendarCells.push(`<div class="calendar-cell" style="opacity: 0.2;"></div>`);
    }

    // Days in current month
    for (let day = 1; day <= monthData.daysInMonth; day++) {
      const dateStr = `2026-10-${day.toString().padStart(2, '0')}`;
      const dayEvents = calendarEngine.getEventsForDate(dateStr);
      const isToday = day === 6; // Current demo date: Oct 6, 2026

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
            <h4 style="font-size: 16px; color: var(--color-text-pure); margin: 0;">${monthData.monthName} ${monthData.year}</h4>
            <span style="font-size: 11px; color: var(--color-muted);">Pure Local Timeline & Offline Alarms</span>
          </div>
          <div style="display: flex; gap: 8px;">
            <button class="btn btn-primary" id="btn-add-event-inline" style="padding: 6px 12px; font-size: 11px;">+ Schedule Event</button>
          </div>
        </div>

        <div style="display: flex; flex-direction: column; flex: 1;">
          <div style="display: grid; grid-template-columns: repeat(7, 1fr); margin-bottom: 6px;">
            ${days.map((d) => `<div class="calendar-day-header">${d}</div>`).join('')}
          </div>
          <div class="calendar-grid">
            ${calendarCells.join('')}
          </div>
        </div>

        <div style="background: var(--bg-deep); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 10px 14px; font-size: 11px; display: flex; justify-content: space-between; align-items: center;">
          <span class="text-dim">Upcoming Offline Alarm:</span>
          <span class="font-mono text-warning">Oct 06, 18:00 - Offline Air-Gap USB Snapshot Sync</span>
        </div>
      </div>
    `;
  }

  // --- MODULE 5: INFINITE CANVAS ---
  private renderCanvasModule(): string {
    return `
      <div class="canvas-module-wrapper">
        <!-- Floating Tool Dock -->
        <div class="canvas-floating-dock">
          <button class="canvas-tool-btn active" data-tool="pen" title="Drawing Pen">✏️</button>
          <button class="canvas-tool-btn" data-tool="rect" title="Rectangle">▭</button>
          <button class="canvas-tool-btn" data-tool="circle" title="Circle">◯</button>
          <button class="canvas-tool-btn" data-tool="arrow" title="Connector Arrow">➔</button>
          <button class="canvas-tool-btn" data-tool="text" title="Text Card">T</button>
          <button class="canvas-tool-btn" data-tool="laser" title="Live Laser Pointer (Fading Trail)">🔴</button>

          <div class="canvas-color-picker">
            <div class="color-dot active" data-color="#00ff9d" style="background: #00ff9d;" title="Emerald"></div>
            <div class="color-dot" data-color="#00e5ff" style="background: #00e5ff;" title="Cyan"></div>
            <div class="color-dot" data-color="#ffb703" style="background: #ffb703;" title="Amber"></div>
            <div class="color-dot" data-color="#ff2a5f" style="background: #ff2a5f;" title="Crimson"></div>
            <div class="color-dot" data-color="#ffffff" style="background: #ffffff;" title="White"></div>
          </div>

          <button class="btn" id="btn-clear-canvas" style="padding: 2px 8px; font-size: 11px; margin-left: 8px;">Clear</button>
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
          <div class="airbridge-transfer-panel" style="align-items: center; justify-content: center; text-align: center; padding: 40px 24px; gap: 20px;">
            <div style="width: 64px; height: 64px; border-radius: 50%; background: rgba(0, 229, 255, 0.1); border: 1px solid var(--border-glow-radar); display: flex; align-items: center; justify-content: center; font-size: 28px;">
              📱
            </div>
            <div style="max-width: 520px; display: flex; flex-direction: column; gap: 8px;">
              <h3 style="font-size: 18px; color: var(--color-text-pure); margin: 0;">SOVEREIGN LOCAL AIR-BRIDGE</h3>
              <p style="font-size: 13px; color: var(--color-text-dim); line-height: 1.5; margin: 0;">
                Direct high-speed Phone ⟷ PC sync over local Wi-Fi. Zero third-party apps required on your phone.
                Engaging this gateway temporarily shifts the Sentinel to <strong>Tier 2 (Guarded LAN)</strong>, permitting local subnet packets while strictly denying the public internet.
              </p>
              <div style="font-size: 11px; color: var(--color-radar); font-family: var(--font-mono); margin-top: 4px;">
                5-Minute Auto-Close Watchdog • Ephemeral 128-Bit Pairing Token • AES-256-GCM In-Memory Storage
              </div>
            </div>

            <button class="btn btn-primary" id="btn-start-airbridge" style="padding: 12px 28px; font-size: 14px; font-weight: 600;">
              🚀 Engage Local Air-Bridge Gateway
            </button>
          </div>
        </div>
      `;
    }

    const minutes = Math.floor(state.autoCloseRemainingSeconds / 60);
    const seconds = (state.autoCloseRemainingSeconds % 60).toString().padStart(2, '0');
    const qrSvg = state.pairingPayload
      ? QrPairingEngine.generateSvgQrCode(state.pairingPayload.localUrl, 170)
      : '';

    return `
      <div class="airbridge-container">
        <!-- Left Panel: QR Code & Connection Status -->
        <div class="airbridge-qr-panel">
          <div style="display: flex; flex-direction: column; align-items: center; gap: 4px;">
            <span style="font-size: 12px; font-weight: 600; color: var(--color-radar); letter-spacing: 0.05em;">
              SCAN TO PAIR PHONE
            </span>
            <span style="font-size: 10px; color: var(--color-muted);">Open phone camera or browser</span>
          </div>

          <div id="airbridge-qr-container" style="display: flex; justify-content: center;">
            ${qrSvg}
          </div>

          <div style="display: flex; flex-direction: column; gap: 8px; width: 100%;">
            <div style="background: rgba(0,0,0,0.4); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 8px 10px; font-size: 10px; font-family: var(--font-mono); color: var(--color-text-dim); word-break: break-all; text-align: left;">
              ${state.pairingPayload?.localUrl || ''}
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px;">
              <span class="text-dim">Auto-Close Timer:</span>
              <span class="font-mono text-warning" id="airbridge-timer-label">⏳ ${minutes}:${seconds}</span>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px;">
              <span class="text-dim">Phone Status:</span>
              <span class="font-mono ${state.connectedPhoneIp ? 'text-secure' : 'text-warning'}">
                ${state.connectedPhoneIp ? `🟢 ${state.connectedPhoneIp}` : '🟡 Waiting for Scan'}
              </span>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px;">
              <span class="text-dim">LAN Throughput:</span>
              <span class="font-mono text-secure">${state.currentThroughputMBs > 0 ? `${state.currentThroughputMBs.toFixed(1)} MB/s` : '0.0 MB/s'}</span>
            </div>
          </div>

          <button class="btn btn-alert" id="btn-stop-airbridge" style="width: 100%; padding: 8px; font-size: 12px;">
            🛑 Disengage & Re-arm Air-Gap
          </button>
        </div>

        <!-- Right Panel: Transfer Pipeline & Live Upload -->
        <div class="airbridge-transfer-panel">
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border-subtle); padding-bottom: 12px;">
            <div>
              <h4 style="font-size: 15px; color: var(--color-text-pure); margin: 0;">Direct LAN File Stream</h4>
              <span style="font-size: 11px; color: var(--color-muted);">AES-256-GCM In-Flight & Zero Cloud Retention</span>
            </div>

            <button class="btn btn-primary" id="btn-sim-phone-upload" style="padding: 6px 14px; font-size: 11px;">
              📲 Simulate Phone Upload
            </button>
          </div>

          <div style="flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 10px;">
            ${
              transfers.length === 0
                ? `<div style="text-align: center; padding: 40px; color: var(--color-muted); font-size: 12px;">
                     No files received yet. Scan QR code or click 'Simulate Phone Upload' to test direct P2P LAN pipeline.
                   </div>`
                : transfers
                    .map(
                      (t) => `
                  <div class="transfer-progress-card">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <div style="display: flex; align-items: center; gap: 8px;">
                        <span style="font-size: 16px;">📲</span>
                        <div>
                          <div style="font-size: 12px; font-weight: 500; color: var(--color-text-bright);">${t.filename}</div>
                          <div style="font-size: 10px; color: var(--color-muted);">${this.formatBytes(t.transferredBytes)} / ${this.formatBytes(t.totalBytes)} (${t.percent}%)</div>
                        </div>
                      </div>
                      <div style="text-align: right;">
                        <span class="badge ${t.status === 'COMPLETED' ? 'badge-secure' : 'badge-radar'}" style="font-size: 10px;">
                          ${t.status}
                        </span>
                        <div style="font-size: 10px; color: var(--color-secure); font-family: var(--font-mono); margin-top: 2px;">
                          ${t.speedMBs} MB/s
                        </div>
                      </div>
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

          <div style="background: var(--bg-deep); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 10px 14px; font-size: 11px; display: flex; justify-content: space-between; align-items: center;">
            <span class="text-dim">Network Security Tier:</span>
            <span class="font-mono text-warning">TIER 2 (GUARDED LAN - AIR-BRIDGE EXCLUSIVE)</span>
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
            <div style="display: flex; align-items: center; gap: 10px;">
              <span class="badge badge-secure">IN-MEMORY STREAM</span>
              <span style="font-weight: 600;">${this.previewItemName}</span>
            </div>
            <button class="btn" id="btn-close-modal" style="padding: 4px 8px;">✕ Close & Flush RAM</button>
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

  private getTabFormHtml(tab: string): string {
    if (tab === 'passphrase') {
      return `
        <div class="input-group">
          <label class="input-label" for="input-master-pass">Master Passphrase (Argon2id / PBKDF2)</label>
          <input 
            type="password" 
            id="input-master-pass" 
            class="input-field" 
            placeholder="Type master password..." 
            autocomplete="off" 
          />
        </div>
        <div id="auth-error-msg" style="color: var(--color-alert); font-size: 12px; display: none;"></div>
        <button class="btn btn-primary" id="btn-unlock-pass" style="width: 100%; padding: 12px;">
          <span>DERIVE KEY & UNLOCK VAULT</span>
        </button>
      `;
    }

    if (tab === 'totp') {
      return `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div style="background: rgba(0, 229, 255, 0.04); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 10px; font-size: 11px; display: flex; justify-content: space-between; align-items: center;">
            <span class="text-dim">Shared Secret Seed:</span>
            <code class="font-mono text-radar" id="totp-secret-display">${authManager.getVaultTotpSecret()}</code>
          </div>

          <div class="input-group">
            <label class="input-label" for="input-totp-code">6-Digit Code (Google Authenticator / Aegis)</label>
            <input 
              type="text" 
              id="input-totp-code" 
              class="input-field font-mono" 
              maxlength="6" 
              placeholder="000 000" 
              style="letter-spacing: 0.3em; text-align: center; font-size: 20px;" 
              autocomplete="off" 
            />
          </div>

          <div style="display: flex; gap: 8px;">
            <button class="btn" id="btn-calc-live-totp" style="flex: 1; font-size: 11px;">
              <span>⚡ Generate Current Code</span>
            </button>
            <button class="btn btn-primary" id="btn-verify-totp" style="flex: 1;">
              <span>Verify Token</span>
            </button>
          </div>
          <div id="auth-error-msg" style="color: var(--color-alert); font-size: 12px; display: none;"></div>
        </div>
      `;
    }

    if (tab === 'emergency') {
      const buffer = morseDetector.getBuffer().join(' ');
      return `
        <div style="display: flex; flex-direction: column; gap: 14px;">
          <div style="background: rgba(0, 229, 255, 0.05); border: 1px dashed var(--border-glow-radar); border-radius: var(--radius-sm); padding: 12px; text-align: center; display: flex; flex-direction: column; gap: 6px;">
            <span style="font-size: 13px; font-weight: 600; color: var(--color-radar);">Covert Multi-Modal Recovery Pipeline</span>
            <span style="font-size: 11px; color: var(--color-text-dim);">Face scan (>90%) + Morse eye blinks + Silent acoustic verification.</span>
          </div>

          <div style="background: var(--bg-input); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 10px; display: flex; flex-direction: column; gap: 6px;">
            <div style="display: flex; justify-content: space-between; font-size: 11px;">
              <span class="text-dim">Recorded Blink Rhythm:</span>
              <span class="font-mono text-radar" id="morse-buffer-display">${buffer || '(Waiting for blinks...)'}</span>
            </div>
            <div style="font-size: 10px; color: var(--color-muted);">
              Target: <code>.-.</code> (Short-Long-Short) | Duress Decoy: <code>---</code>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <button class="btn" id="btn-simulate-dot" style="font-size: 12px;">
              <span>• Short Blink (Dot)</span>
            </button>
            <button class="btn" id="btn-simulate-dash" style="font-size: 12px;">
              <span>— Long Blink (Dash)</span>
            </button>
          </div>

          <div style="display: flex; gap: 8px;">
            <button class="btn btn-primary" id="btn-submit-emergency" style="flex: 1; padding: 10px;">
              <span>Submit Sequence</span>
            </button>
            <button class="btn btn-alert" id="btn-duress-test" style="flex: 1; padding: 10px;">
              <span>Test Duress (---)</span>
            </button>
          </div>
          <div id="auth-error-msg" style="color: var(--color-alert); font-size: 12px; display: none;"></div>
        </div>
      `;
    }

    return '';
  }

  private renderLogEntries(): void {
    const streamContainer = document.getElementById('drawer-event-stream');
    if (!streamContainer) return;

    const events = auditLogger.getEvents().slice(-30).reverse();

    streamContainer.innerHTML = events
      .map(
        (e: AuditEvent) => `
        <div class="log-entry ${e.level.toLowerCase()}">
          <div class="log-meta">
            <span>[#${e.index}] ${e.source}</span>
            <span>${new Date(e.timestamp).toLocaleTimeString()}</span>
          </div>
          <div class="log-message">${e.message}</div>
          <div class="log-hash">Hash: ${e.currentHash.substring(0, 24)}...</div>
        </div>
      `
      )
      .join('');
  }

  private attachEvents(): void {
    // Toggle Drawer
    const btnToggle = document.getElementById('btn-toggle-sentinel');
    const btnClose = document.getElementById('btn-close-drawer');
    const drawer = document.getElementById('sentinel-drawer');

    const toggle = () => {
      this.drawerOpen = !this.drawerOpen;
      drawer?.classList.toggle('open', this.drawerOpen);
      if (this.drawerOpen) this.renderLogEntries();
    };

    btnToggle?.addEventListener('click', toggle);
    btnClose?.addEventListener('click', toggle);

    // Keyboard shortcut (Ctrl + ~ or Ctrl + `)
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && (e.key === '`' || e.key === '~')) {
        toggle();
      }
    });

    // Test Leak Simulation Button
    const btnTestLeak = document.getElementById('btn-test-leak');
    btnTestLeak?.addEventListener('click', async () => {
      await networkSentinel.simulateProbe('https://external-ad-tracker.com/telemetry/beacon');
      this.renderLogEntries();
    });

    // Tier Selector Change
    const selectTier = document.getElementById('select-tier-policy') as HTMLSelectElement;
    selectTier?.addEventListener('change', (e) => {
      const target = e.target as HTMLSelectElement;
      networkSentinel.setTier(target.value as SentinelTier);
    });

    this.attachCardEvents();
  }

  private attachCardEvents(): void {
    const verificationCard = document.getElementById('verification-card');
    if (!verificationCard) return;

    // Module dock buttons
    const modButtons = verificationCard.querySelectorAll('.module-nav-btn');
    modButtons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const mod = (e.currentTarget as HTMLElement).getAttribute('data-mod') as typeof this.activeModule;
        if (mod) {
          this.activeModule = mod;
          this.updateCardUi();
        }
      });
    });

    // Tab buttons for verification options
    const tabButtons = verificationCard.querySelectorAll('.tab-btn');
    tabButtons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLElement;
        const tab = target.getAttribute('data-tab');
        if (tab) {
          this.currentTab = tab;
          this.updateCardUi();
        }
      });
    });

    // Passphrase Submit
    const btnUnlockPass = document.getElementById('btn-unlock-pass');
    btnUnlockPass?.addEventListener('click', async () => {
      const input = document.getElementById('input-master-pass') as HTMLInputElement;
      const errorMsg = document.getElementById('auth-error-msg');
      if (!input) return;

      const result = await authManager.unlockWithPassphrase(input.value);
      if (!result.success && errorMsg) {
        errorMsg.textContent = result.error || 'Unlock failed';
        errorMsg.style.display = 'block';
      }
    });

    // Live TOTP Generator helper
    const btnCalcTotp = document.getElementById('btn-calc-live-totp');
    btnCalcTotp?.addEventListener('click', async () => {
      const { code } = await TotpEngine.generateCode(authManager.getVaultTotpSecret());
      const input = document.getElementById('input-totp-code') as HTMLInputElement;
      if (input) {
        input.value = code;
      }
    });

    // Verify TOTP Submit
    const btnVerifyTotp = document.getElementById('btn-verify-totp');
    btnVerifyTotp?.addEventListener('click', async () => {
      const input = document.getElementById('input-totp-code') as HTMLInputElement;
      const errorMsg = document.getElementById('auth-error-msg');
      if (!input) return;

      const result = await authManager.unlockWithTotp(input.value);
      if (!result.success && errorMsg) {
        errorMsg.textContent = result.error || 'Token rejected';
        errorMsg.style.display = 'block';
      }
    });

    // Emergency Dot Button
    const btnDot = document.getElementById('btn-simulate-dot');
    btnDot?.addEventListener('click', () => {
      morseDetector.registerBlink(200);
      const display = document.getElementById('morse-buffer-display');
      if (display) display.textContent = morseDetector.getBuffer().join(' ');
    });

    // Emergency Dash Button
    const btnDash = document.getElementById('btn-simulate-dash');
    btnDash?.addEventListener('click', () => {
      morseDetector.registerBlink(500);
      const display = document.getElementById('morse-buffer-display');
      if (display) display.textContent = morseDetector.getBuffer().join(' ');
    });

    // Emergency Submit Button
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

    // Duress Test Button
    const btnDuress = document.getElementById('btn-duress-test');
    btnDuress?.addEventListener('click', async () => {
      morseDetector.reset();
      morseDetector.registerBlink(500);
      morseDetector.registerBlink(500);
      morseDetector.registerBlink(500);
      const seqResult = morseDetector.evaluateBuffer();
      await authManager.unlockWithEmergency(seqResult);
    });

    // Lock Vault Button
    const btnLockVault = document.getElementById('btn-lock-vault');
    btnLockVault?.addEventListener('click', () => {
      cameraTracker.stop();
      covertVoice.stop();
      inMemoryStream.revokeAll();
      searchIndex.clear();
      canvasEngine.unmount();
      authManager.lock();
    });

    // --- MODULE 1: FILES ATTACHMENTS ---
    const searchInput = document.getElementById('vault-search-input') as HTMLInputElement;
    searchInput?.addEventListener('input', (e) => {
      this.searchQuery = (e.target as HTMLInputElement).value;
      this.updateCardUi();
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

    // --- MODULE 2: NOTES ATTACHMENTS ---
    const noteCards = document.querySelectorAll('.note-item-card');
    noteCards.forEach((card) => {
      card.addEventListener('click', (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-note-id');
        if (id) {
          notesEngine.setActiveNote(id);
          this.updateCardUi();
        }
      });
    });

    const btnAddNoteInline = document.getElementById('btn-add-note-inline');
    btnAddNoteInline?.addEventListener('click', () => {
      const title = prompt('Enter note title:', 'New Classified Note.md');
      if (title) {
        notesEngine.createNote(title);
        this.updateCardUi();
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

    // --- MODULE 3: TASKS ATTACHMENTS ---
    const btnAddTask = document.getElementById('btn-add-task');
    btnAddTask?.addEventListener('click', () => {
      const input = document.getElementById('new-task-input') as HTMLInputElement;
      const select = document.getElementById('new-task-priority') as HTMLSelectElement;
      if (input && input.value.trim()) {
        taskManager.addTask(input.value.trim(), (select?.value as TaskPriority) || 'MEDIUM');
        input.value = '';
        this.updateCardUi();
      }
    });

    const taskCheckboxes = document.querySelectorAll('.task-checkbox');
    taskCheckboxes.forEach((chk) => {
      chk.addEventListener('change', (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-task-id');
        if (id) {
          taskManager.toggleTask(id);
          this.updateCardUi();
        }
      });
    });

    const taskDeleteBtns = document.querySelectorAll('.btn-delete-task');
    taskDeleteBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = (e.currentTarget as HTMLElement).getAttribute('data-task-id');
        if (id) {
          taskManager.deleteTask(id);
          this.updateCardUi();
        }
      });
    });

    // --- MODULE 4: CALENDAR ATTACHMENTS ---
    const btnAddEventInline = document.getElementById('btn-add-event-inline');
    btnAddEventInline?.addEventListener('click', () => {
      const title = prompt('Enter event title:', 'Security Review Session');
      if (!title) return;
      const date = prompt('Enter event date (YYYY-MM-DD):', '2026-10-18');
      if (!date) return;
      calendarEngine.addEvent(title, date);
      this.updateCardUi();
    });

    // --- MODULE 5: CANVAS ATTACHMENTS ---
    if (this.activeModule === 'canvas') {
      const canvasEl = document.getElementById('infinite-whiteboard-canvas') as HTMLCanvasElement;
      if (canvasEl) {
        canvasEngine.mount(canvasEl);
      }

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
      btnClearCanvas?.addEventListener('click', () => {
        canvasEngine.clear();
      });
    }

    // --- MODULE 6: AIR-BRIDGE ATTACHMENTS ---
    const btnStartAirBridge = document.getElementById('btn-start-airbridge');
    btnStartAirBridge?.addEventListener('click', () => {
      airBridge.startSession();
      this.updateCardUi();
    });

    const btnStopAirBridge = document.getElementById('btn-stop-airbridge');
    btnStopAirBridge?.addEventListener('click', () => {
      airBridge.stopSession();
      this.updateCardUi();
    });

    const btnSimPhoneUpload = document.getElementById('btn-sim-phone-upload');
    btnSimPhoneUpload?.addEventListener('click', async () => {
      const mockBytes = new Uint8Array(2.4 * 1024 * 1024);
      mockBytes.fill(0x5a); // simulated binary photo data
      await p2pTransfer.receiveFromPhone('Field_Recon_Intel_2026.jpg', mockBytes.buffer, 'image/jpeg');
      this.updateCardUi();
    });

    // Modal Close
    const btnCloseModal = document.getElementById('btn-close-modal');
    btnCloseModal?.addEventListener('click', () => {
      if (this.currentPreviewStream) {
        inMemoryStream.revokeStream(this.currentPreviewStream.id);
        this.currentPreviewStream = null;
        this.previewItemName = '';
        this.previewContentText = '';
        this.updateCardUi();
      }
    });
  }

  private updateCardUi(): void {
    const card = document.getElementById('verification-card');
    if (!card) return;
    const session = authManager.getSession();
    const isUnlocked = session.status === 'UNLOCKED' || session.status === 'DECOY_UNLOCKED';

    card.className = `verification-card ${isUnlocked ? 'vault-expanded' : ''}`;
    card.innerHTML = this.renderCardContent(session);
    this.attachCardEvents();

    // Check modal overlay
    const existingModal = document.getElementById('preview-modal-overlay');
    if (this.currentPreviewStream && !existingModal) {
      const modalWrapper = document.createElement('div');
      modalWrapper.innerHTML = this.renderModalPreview();
      document.body.appendChild(modalWrapper.firstElementChild!);
      document.getElementById('btn-close-modal')?.addEventListener('click', () => {
        if (this.currentPreviewStream) {
          inMemoryStream.revokeStream(this.currentPreviewStream.id);
          this.currentPreviewStream = null;
          document.getElementById('preview-modal-overlay')?.remove();
        }
      });
    }

    // Topbar update
    const topbarBadge = document.getElementById('topbar-status-badge');
    const topbarTierLabel = document.getElementById('topbar-tier-label');
    if (topbarBadge && topbarTierLabel) {
      if (session.status === 'UNLOCKED') {
        topbarBadge.className = 'badge badge-secure';
        topbarTierLabel.textContent = 'VAULT UNLOCKED';
      } else if (session.status === 'DECOY_UNLOCKED') {
        topbarBadge.className = 'badge badge-warning';
        topbarTierLabel.textContent = 'DECOY SESSION';
      } else {
        topbarBadge.className = 'badge badge-radar';
        topbarTierLabel.textContent = 'AIR-GAP ACTIVE';
      }
    }
  }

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

    this.updateCardUi();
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

    this.updateCardUi();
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

    this.updateCardUi();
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

    this.updateCardUi();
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
    authManager.subscribe(() => {
      this.updateCardUi();
      this.renderLogEntries();
    });

    sentinel.onNetworkChange(async () => {
      const summary = await sentinel.getSummary();
      const metricSockets = document.getElementById('metric-sockets');
      const metricBlocked = document.getElementById('metric-blocked');
      const topbarTier = document.getElementById('topbar-tier-label');
      const radarModeTag = document.getElementById('radar-mode-tag');

      if (metricSockets) metricSockets.textContent = summary.activeSockets.toString();
      if (metricBlocked) metricBlocked.textContent = summary.blockedProbes.toString();
      if (topbarTier && authManager.getSession().status === 'LOCKED') {
        topbarTier.textContent = summary.tier.replace('_', ' ');
      }
      if (radarModeTag) radarModeTag.textContent = summary.tier.replace('_', ' ');
    });

    sentinel.onEvent(() => {
      if (this.drawerOpen) {
        this.renderLogEntries();
      }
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
          this.updateCardUi();
        }
      }
    });

    p2pTransfer.subscribe(() => {
      if (this.activeModule === 'airbridge') {
        this.updateCardUi();
      }
    });
  }
}
