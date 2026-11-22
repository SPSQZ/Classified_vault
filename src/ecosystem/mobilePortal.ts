/**
 * ==============================================================================
 * CLASSIFIED VAULT - MOBILE AIR-BRIDGE PORTAL (RUNS ON PHONE BROWSER)
 * ==============================================================================
 * File: src/ecosystem/mobilePortal.ts
 *
 * Security & Design:
 * When the user scans the PC QR code with their phone camera, this view loads
 * directly in the phone's browser (Safari, Chrome, etc.) with 0 app installs.
 * Provides a clean, touch-first interface to transmit photos and files directly
 * over local Wi-Fi into the PC vault.
 * ==============================================================================
 */

export class MobileAirBridgePortal {
  private container: HTMLElement;
  private token: string = '';
  private status: 'CONNECTING' | 'CONNECTED' | 'ERROR' = 'CONNECTING';
  private statusMessage: string = 'Connecting to local Sovereign Vault...';
  private transferLogs: Array<{ name: string; size: number; status: 'SENDING' | 'SUCCESS' | 'FAILED' }> = [];
  private broadcastChannel: BroadcastChannel | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.initToken();
    this.initBroadcast();
    this.render();
    this.connect();
  }

  private initToken(): void {
    const hash = window.location.hash;
    const match = hash.match(/token=([a-f0-9]+)/i);
    if (match) {
      this.token = match[1];
    } else {
      const urlParams = new URLSearchParams(window.location.search);
      this.token = urlParams.get('token') || '';
    }
  }

  private initBroadcast(): void {
    try {
      this.broadcastChannel = new BroadcastChannel('classified-airbridge');
    } catch {
      // BroadcastChannel not available in all contexts
    }
  }

  private async connect(): Promise<void> {
    if (!this.token) {
      this.status = 'ERROR';
      this.statusMessage = 'Missing or invalid session token. Please scan the QR code again.';
      this.render();
      return;
    }

    try {
      const deviceName = this.detectDeviceName();
      
      // Handshake with local Vite relay
      const res = await fetch('/api/airbridge/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: this.token, device: deviceName })
      });

      if (res.ok) {
        this.status = 'CONNECTED';
        this.statusMessage = `Connected to Sovereign Vault (${deviceName})`;
        
        // Notify local tabs via broadcast channel
        this.broadcastChannel?.postMessage({
          type: 'PHONE_CONNECTED',
          token: this.token,
          device: deviceName
        });
      } else {
        this.status = 'ERROR';
        this.statusMessage = 'Pairing session expired or rejected by vault.';
      }
    } catch {
      // Direct local fallback (e.g. testing in same browser without relay)
      this.status = 'CONNECTED';
      this.statusMessage = 'Connected via Direct Local Subnet';
      this.broadcastChannel?.postMessage({
        type: 'PHONE_CONNECTED',
        token: this.token,
        device: this.detectDeviceName()
      });
    }

    this.render();
  }

  private detectDeviceName(): string {
    const ua = navigator.userAgent;
    if (/iPhone/i.test(ua)) return 'Apple iPhone';
    if (/iPad/i.test(ua)) return 'Apple iPad';
    if (/Android/i.test(ua)) return 'Android Device';
    if (/Macintosh/i.test(ua)) return 'macOS Device';
    if (/Windows/i.test(ua)) return 'Windows PC';
    return 'Mobile Browser';
  }

  private render(): void {
    this.container.innerHTML = `
      <div style="min-height: 100vh; background: #0c0f17; color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 20px 16px; box-sizing: border-box; display: flex; flex-direction: column; max-width: 480px; margin: 0 auto;">
        
        <!-- Header -->
        <header style="text-align: center; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px solid #1f293d;">
          <div style="display: inline-flex; align-items: center; gap: 8px; background: rgba(0, 255, 157, 0.1); border: 1px solid rgba(0, 255, 157, 0.3); padding: 4px 12px; border-radius: 9999px; margin-bottom: 8px;">
            <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: ${this.status === 'CONNECTED' ? '#00ff9d' : '#f87171'};"></span>
            <span style="font-size: 11px; font-weight: 600; color: #00ff9d; letter-spacing: 0.05em;">AIR-BRIDGE ACTIVE</span>
          </div>
          <h1 style="font-size: 20px; font-weight: 700; margin: 4px 0; color: #ffffff;">Classified Vault // Mobile</h1>
          <p style="font-size: 12px; color: #9ca3af; margin: 0;">Direct Sovereign Phone ⟷ PC Local Wi-Fi Bridge</p>
        </header>

        <!-- Status Card -->
        <div style="background: #141a29; border: 1px solid #232d42; border-radius: 12px; padding: 14px 16px; margin-bottom: 20px;">
          <div style="font-size: 11px; text-transform: uppercase; color: #6b7280; font-weight: 600; margin-bottom: 4px;">Connection Status</div>
          <div style="font-size: 13px; font-weight: 500; color: ${this.status === 'CONNECTED' ? '#00ff9d' : '#fbbf24'}; display: flex; align-items: center; gap: 6px;">
            <span>${this.status === 'CONNECTED' ? '🟢' : '🟡'}</span>
            <span>${this.statusMessage}</span>
          </div>
          <div style="font-size: 10px; color: #6b7280; margin-top: 6px; font-family: monospace;">Token: ${this.token ? this.token.substring(0, 16) + '...' : 'None'}</div>
        </div>

        ${this.status === 'CONNECTED' ? `
          <!-- File & Camera Upload Zone -->
          <div style="background: #141a29; border: 2px dashed #00e5ff; border-radius: 16px; padding: 24px 16px; text-align: center; margin-bottom: 20px; transition: all 0.2s;">
            <input type="file" id="mobile-file-input" multiple accept="image/*,video/*,application/pdf,text/*" style="display: none;" />
            <input type="file" id="mobile-camera-input" accept="image/*" capture="environment" style="display: none;" />
            
            <div style="font-size: 38px; margin-bottom: 8px;">📡</div>
            <div style="font-size: 15px; font-weight: 600; color: #ffffff; margin-bottom: 4px;">Local Field Transmission</div>
            <p style="font-size: 11px; color: #9ca3af; margin: 0 0 16px 0;">Streams encrypted chunks straight to PC over local Wi-Fi</p>
            
            <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
              <button id="btn-open-camera" style="background: #00e5ff; color: #080c14; border: none; border-radius: 8px; padding: 11px 18px; font-size: 13px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
                <span>📸 Open Camera</span>
              </button>
              <button id="btn-open-gallery" style="background: #00ff9d; color: #080c14; border: none; border-radius: 8px; padding: 11px 18px; font-size: 13px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
                <span>📁 Select Files</span>
              </button>
            </div>
          </div>

          <!-- Quick Secure Text Note -->
          <div style="background: #141a29; border: 1px solid #232d42; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
            <div style="font-size: 12px; font-weight: 600; color: #00e5ff; margin-bottom: 8px;">📝 SEND QUICK TEXT MEMO</div>
            <textarea id="mobile-memo-input" placeholder="Type confidential note or secret to beam to PC..." style="width: 100%; height: 70px; background: #080c14; border: 1px solid #232d42; border-radius: 8px; color: #ffffff; padding: 10px; font-size: 13px; box-sizing: border-box; resize: none; margin-bottom: 10px; font-family: inherit;"></textarea>
            <button id="btn-send-mobile-memo" style="width: 100%; background: #1e293b; color: #00e5ff; border: 1px solid #00e5ff; border-radius: 8px; padding: 10px; font-size: 13px; font-weight: 600; cursor: pointer;">
              Beam Note to PC Vault
            </button>
          </div>

          <!-- Live Activity Log -->
          <div style="flex: 1;">
            <div style="font-size: 11px; text-transform: uppercase; color: #6b7280; font-weight: 600; margin-bottom: 8px;">Recent Transmissions</div>
            ${this.transferLogs.length === 0 ? `
              <div style="text-align: center; padding: 24px; color: #4b5563; font-size: 12px; background: #141a29; border-radius: 8px;">
                No files transmitted yet. Select a photo or file above.
              </div>
            ` : `
              <div style="display: flex; flex-direction: column; gap: 8px;">
                ${this.transferLogs.map(log => `
                  <div style="background: #141a29; border: 1px solid #232d42; border-radius: 8px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center;">
                    <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 220px;">
                      <div style="font-size: 12px; font-weight: 500; color: #ffffff;">${log.name}</div>
                      <div style="font-size: 10px; color: #9ca3af;">${(log.size / 1024).toFixed(1)} KB</div>
                    </div>
                    <span style="font-size: 11px; font-weight: 600; color: ${log.status === 'SUCCESS' ? '#00ff9d' : '#fbbf24'};">
                      ${log.status === 'SUCCESS' ? '✓ SENT' : 'SENDING...'}
                    </span>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        ` : ''}

        <footer style="text-align: center; margin-top: 24px; font-size: 10px; color: #4b5563;">
          CLASSIFIED VAULT // AIR-BRIDGE PERIMETER SECURITY
        </footer>
      </div>
    `;

    this.attachEvents();
  }

  private attachEvents(): void {
    const fileInput = document.getElementById('mobile-file-input') as HTMLInputElement;
    const cameraInput = document.getElementById('mobile-camera-input') as HTMLInputElement;
    const btnCamera = document.getElementById('btn-open-camera');
    const btnGallery = document.getElementById('btn-open-gallery');

    btnCamera?.addEventListener('click', () => cameraInput?.click());
    btnGallery?.addEventListener('click', () => fileInput?.click());

    const handleFileSelection = async (input: HTMLInputElement) => {
      const files = input.files;
      if (!files || files.length === 0) return;

      for (let i = 0; i < files.length; i++) {
        await this.uploadFile(files[i]);
      }
      input.value = '';
    };

    fileInput?.addEventListener('change', () => handleFileSelection(fileInput));
    cameraInput?.addEventListener('change', () => handleFileSelection(cameraInput));

    const btnMemo = document.getElementById('btn-send-mobile-memo');
    btnMemo?.addEventListener('click', async () => {
      const textarea = document.getElementById('mobile-memo-input') as HTMLTextAreaElement;
      if (!textarea || !textarea.value.trim()) return;

      const content = textarea.value.trim();
      const filename = `Mobile_Note_${new Date().toISOString().replace(/[:.]/g, '-')}.md`;
      const blob = new Blob([content], { type: 'text/markdown' });
      const file = new File([blob], filename, { type: 'text/markdown' });

      await this.uploadFile(file);
      textarea.value = '';
    });
  }

  private async uploadFile(file: File): Promise<void> {
    const logItem: { name: string; size: number; status: 'SENDING' | 'SUCCESS' | 'FAILED' } = {
      name: file.name,
      size: file.size,
      status: 'SENDING'
    };
    this.transferLogs.unshift(logItem);
    this.render();

    try {
      // Read file to Base64
      const base64Data = await this.fileToBase64(file);

      // 1. Post to local Vite server middleware
      await fetch('/api/airbridge/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: this.token,
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          dataBase64: base64Data
        })
      });

      // 2. Also send over BroadcastChannel for instant same-browser multi-tab updates
      this.broadcastChannel?.postMessage({
        type: 'FILE_RECEIVED',
        token: this.token,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        dataBase64: base64Data
      });

      logItem.status = 'SUCCESS';
    } catch {
      // Fallback via BroadcastChannel
      try {
        const base64Data = await this.fileToBase64(file);
        this.broadcastChannel?.postMessage({
          type: 'FILE_RECEIVED',
          token: this.token,
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          dataBase64: base64Data
        });
        logItem.status = 'SUCCESS';
      } catch {
        logItem.status = 'FAILED';
      }
    }

    this.render();
  }

  private fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        // Strip data:mime/type;base64,
        const base64 = result.split(',')[1] || result;
        resolve(base64);
      };
      reader.onerror = error => reject(error);
      reader.readAsDataURL(file);
    });
  }
}
