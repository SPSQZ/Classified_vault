# Classified Vault // Sentinel OS

A **zero-trust, offline-first personal vault and productivity workspace** engineered for data sovereignty, coercion defense, and real-time network air-gap monitoring.

Built for **SafeSpace Hacks** with **zero cloud servers**, **zero telemetry**, and **100% client-side Web Crypto**.

---

## Quick Download (Windows Desktop)

- **Portable Executable**: [Download from GitHub Releases](https://github.com/SPSQZ/Classified_vault/releases/latest) (`Classified-Vault-Portable.exe`)
- **Direct Asset Link**: `https://github.com/SPSQZ/Classified_vault/releases/download/v0.1.0/Classified-Vault-Portable.exe`
- **SHA-256 (`Classified-Vault-Portable.exe`)**:
  ```text
  5CF78C660879A4053F2C3EA3A3B4B052F552D5379922DC90A49C22FD0393E13A
  ```

> **Windows SmartScreen Note**: Because hackathon releases are unsigned, Windows may display *"Windows protected your PC"*. Click **More info → Run anyway**, or build/run directly from the public source below.

---

## Core Architecture (5 Layers)

### 1. Cryptographic Storage & Shredding (`src/storage/`)
- **AES-256-GCM AEAD** (`cryptoEngine.ts`): Every stored file, note, task, calendar event, and canvas state is encrypted with a fresh 96-bit random IV and 128-bit authentication tag.
- **PBKDF2 Key Derivation & Re-Keying** (`argonKeyDerivation.ts`, `authManager.ts`): Derives 256-bit keys from your passphrase + 128-bit salt (50,000 PBKDF2-HMAC-SHA256 iterations per unlock/rotation) and supports live **Master Passphrase Rotation** without losing vault items.
- **Zero-Execution In-Memory Preview & 3-Pass Shredding** (`inMemoryStream.ts`, `fileShredder.ts`): Inspects images, Markdown, and text inside volatile memory without leaking temporary files to disk, and performs 3-pass DoD 5220.22-M buffer sanitization (`0x00`, `0xFF`, CSPRNG) on deletion/import.

### 2. Multi-Modal Verification & Anti-Coercion (`src/verification/`)
- **Master Passphrase & Plausible Deniability Decoy Vault**: Entering your primary passphrase unlocks your classified workspace; entering your configured **duress passphrase** silently opens a harmless Decoy Vault.
- **Offline 2FA TOTP (RFC 6238)** (`totpEngine.ts`): Pairs directly with **Google Authenticator**, Aegis, or 1Password via an offline-generated QR code (`qrcode`) with anti-replay step tracking — zero cloud calls.
- **Dynamic Motion Biometrics** (`motionPasswordEngine.ts`): Eliminates static biometric coercion (such as forcing a finger or scanning a sleeping face):
  - **Kinetic Finger Motion**: Touch and swipe directional vector choreography (e.g., `↓ DOWN → → RIGHT`), customizable in Settings, plus a **duress swipe sequence** (`↑ UP → ↑ UP`) that silently triggers the Decoy Vault.
  - **Optical Camera Face Code**: Local webcam reticle requiring a 3-step active liveness sequence (face centering, directional glance challenge, and timed blink cadence). All frames stay in volatile RAM and never leave the device.

### 3. Signal Sentinel & Air-Gap Firewall (`src/sentinel/`)
- **Pre-Auth Network Interception** (`sentinelCore.ts`, `networkHook.ts`): Wraps browser `fetch`, `XMLHttpRequest`, and `WebSocket` primitives at startup before UI rendering.
- **Operational Security Tiers**:
  - **Tier 1 (`STRICT_AIRGAP`)**: 100% network blackout — blocks and alerts on all outbound connections.
  - **Tier 2 (`GUARDED_LAN`)**: Blocks public internet while allowing local RFC-1918 subnets (`127.0.0.1`, `192.168.*`, `10.*`) strictly for Air-Bridge phone sync.
- **Live Audit HUD & Auto-Lock**: Real-time 4-level security log (`SECURE`, `INFO`, `WARNING`, `ALERT`) and configurable inactivity timer (1m, 3m, 5m, 15m) that wipes volatile RAM keys when idle.

### 4. Encrypted Productivity Workspace (`src/productivity/`, `src/ecosystem/`)
- **File Store**: Encrypted IndexedDB blob storage (`blobStore.ts`), instant client-side search index, safe previews, and `.cvault` encrypted backup export/import (`backupPacker.ts`).
- **Markdown Notes (`.md`)**: Live split preview, formatting toolbar, in-app modals, and toggleable 1-, 2-, or 3-panel layouts.
- **Tasks & Offline Calendar**: Priority task list plus monthly calendar grid with an integrated event agenda and alarm scheduler.
- **Infinite Canvas**: Vector whiteboard with pan/zoom, shape resize handles, stroke widths, laser pointer, custom themes, and `.tldr` state export.
- **Air-Bridge (Phone ⇄ PC)** (`airBridgeServer.ts`, `mobilePortal.ts`, `qrPairing.ts`): Local Wi-Fi QR pairing to stream files from a phone browser directly into encrypted vault storage over LAN.

### 5. Central Vault Settings (`src/components/VaultSettingsModal.ts`)
- **Passwords & 2FA**: Rotate master passphrase, pair/regenerate Google Authenticator QR seed, test 6-digit codes, and set decoy passphrase.
- **Motion Biometrics Lab**: Test and enroll custom swipe patterns, duress patterns, and Camera Face Pass challenges.
- **Sentinel & Lock**: Switch between Strict Air-Gap and Guarded LAN tiers and set idle auto-lock timers.
- **Theme & Font**: Switch typography (`JetBrains Mono`, `Inter / Outfit`, `System Native`) and phosphor accent themes (`Emerald`, `Cyan`, `Amber`, `Obsidian Monolith`).

---

## Run Locally From Source

**Prerequisites**: Node.js `v18+` and `npm`.

```bash
# 1. Clone the repository
git clone https://github.com/SPSQZ/Classified_vault.git
cd Classified_vault

# 2. Install dependencies
npm install

# 3. Start local dev server (http://localhost:4321)
npm run dev
```

### Desktop Mode & Building the Portable `.exe`

```bash
# Launch inside the Electron desktop shell
npm run desktop

# Build standalone Windows portable executable (outputs to release/Classified-Vault-Portable.exe)
npm run build:exe
```

---

## Project Structure

```text
├── electron/               # Electron main process (local HTTP + Air-Bridge server) & preload
├── src/
│   ├── components/         # SignalRadarHUD & VaultSettingsModal
│   ├── ecosystem/          # Air-Bridge LAN relay, QR pairing & mobile upload portal
│   ├── productivity/       # Calendar, Infinite Canvas, Markdown Notes, Tasks
│   ├── sentinel/           # Pre-auth network hooks, environment radar & audit logger
│   ├── storage/            # AES-256-GCM crypto, IndexedDB blob store, DoD shredder, .cvault backups
│   ├── styles/             # Design tokens, base layout, HUD & module styles
│   └── verification/       # PBKDF2 auth manager, offline RFC 6238 TOTP & motion biometrics
├── index.html
├── package.json
└── vite.config.ts          # Vite configuration + local Air-Bridge dev relay middleware
```

---

## Security & Verification Notes
- **Demo Initial Defaults**: For immediate hackathon evaluation, the initial starter config includes a demo TOTP seed (`JBSWY3DPEHPK3PXP`), demo decoy passphrase (`duress123`), and default swipe gesture (`↓ DOWN → → RIGHT`). Real users should immediately rotate the passphrase, regenerate the 2FA QR seed, and enroll custom gestures in **⚙️ Settings**.
- **Check Build Integrity**:
  ```powershell
  npx tsc --noEmit
  npm run build
  ```

---

## License

MIT License
