# InkDesk Native helper 1.0.0 — deployment for local testing

**Status in 1.1.0 (2026-11-27):** Live Zoom is hidden in the app as _Coming soon_ (`LIVE_ZOOM_ENABLED = false` in `electron/zoom-modes.cjs`); the app does not start the native helper or Windows Magnifier. This document describes the dormant implementation kept for re-enabling Live Zoom.

**Multiple-monitor fix:** the new helper no longer requires one connected monitor. Zoom targets the monitor containing InkDesk; physical monitor origins, input mapping and renderer DIP offsets were updated. Select a monitor in Settings → Phím tắt → Màn hình zoom. Older one-monitor restrictions below are historical. End-to-end mixed-DPI acceptance remains pending. See [current implementation](unscaled-live-zoom.md#multiple-monitor-update).

**2026-11-25 source update:** Fixed-size UI Live Zoom now uses a windowed Magnifier control and excludes InkDesk windows. This source change has NOT been built, signed, installed or tested. Existing helper binary evidence below applies to the previous fullscreen implementation. See [current design, shortcuts and deployment requirement](unscaled-live-zoom.md).

The user approved building a separate native helper. The Electron UI remains local/hot reload. This supersedes the Windows Magnifier fallback as the main app route: the new route does not open Magnify.exe.

## Built artifacts and signing state

- `native/artifacts/InkDesk.Native.exe`: x64 .NET Framework Windows helper; embedded manifest requests `asInvoker`, `uiAccess=true`, PerMonitorV2.
- `native/artifacts/InkDesk.Native.Probe.exe`: separately compiled **read-only** console test binary with `uiAccess=false`. Its compile-time guard refuses every mutating IPC command even if a client requests one.
- `native/artifacts/InkDesk.Local.cer`: public local-test certificate only. The private key is nonexportable in CurrentUser/My, not in this repository.
- `native/artifacts/deployment.json`: exact signed EXE SHA-256, certificate thumbprint and expiry.

The release helper has been Authenticode-signed using the newly generated **InkDesk Local Development** code-signing certificate, expiring 2026-12-20. At signing time Windows reported an untrusted root; the separately approved trust installation has now completed. The user subsequently explicitly approved machine trust and installation. The exact reviewed helper is now installed at C:/Program Files/InkDesk/Native/InkDesk.Native.exe, its Authenticode signature is Valid, and an actual authenticated handshake reports UIAccess=true. This is a local development certificate, not a publicly trusted production signing identity.

For the current reviewed artifact:

```text
SHA256: 896FB4F63EC3C27E62DDF52DCF9A601D3E26B06EDCEFB4C1F4ED4446F3AF88CA
Certificate: 7921C2360659F5E91719D16B3E956A2C20A0F3E4
Subject: CN=InkDesk Local Development
```

Rebuilding changes the executable and invalidates its signature. Re-sign, review the new hashes, and use the new exact installation parameters after every helper source change. React changes do not require rebuilding the helper.

## Installation boundary

Windows requires trusted Authenticode signing, the UIAccess manifest and an administrator-protected location. Merely building an EXE or running Electron as administrator is insufficient: https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-securityoverview . Mouse routing uses the protected input transform: https://learn.microsoft.com/en-us/windows/win32/api/magnification/nf-magnification-magsetinputtransform .

`scripts/install-native.ps1` was run elevated after explicit user approval, with the exact reviewed hash and certificate thumbprint. It requires Administrator and the exact reviewed SHA-256/certificate thumbprint. With the explicit `-TrustLocalDevelopmentCertificate` switch, it imports this public certificate into LocalMachine/Root and LocalMachine/TrustedPublisher, validates the signature, and copies only the helper EXE into `C:/Program Files/InkDesk/Native`. Its directory permits writes only to Administrators/SYSTEM; Users get ReadAndExecute. This changes machine trust for code signed by this certificate, so it needs separate explicit approval. It does not disable UAC, UIAccess checks, App Control or antivirus policies.

After approval, the installer arguments are:

```powershell
.\scripts\install-native.ps1 -TrustLocalDevelopmentCertificate `
  -ExpectedSha256 896FB4F63EC3C27E62DDF52DCF9A601D3E26B06EDCEFB4C1F4ED4446F3AF88CA `
  -ExpectedCertificateThumbprint 7921C2360659F5E91719D16B3E956A2C20A0F3E4
```

Use an elevated PowerShell for installation, then keep ordinary `npm run dev` for the UI. InkDesk launches the helper from the protected fixed path using the normal Windows shell. It checks the helper's actual token in the handshake; no guessed UIAccess flag is accepted. Windows App Control may impose additional approval; those restrictions are not bypassed.

## Protocol and recovery

- Random per-session local named pipe and 256-bit nonce. Pipe DACL allows the current user, denies network clients; its medium integrity label permits the ordinary Electron process to connect to a UIAccess helper.
- Helper checks owner SID, logon session and actual connected client PID. All DLL imports search System32. No plugins, scripts, URLs, files or arbitrary key injection can be passed to it.
- Allowlisted commands only: state/ping, enter mode, exit, zoom 1–8, start/end pan. Requests are capped at 8192 characters.
- Helper reads and retains both original Windows transforms before acquisition, refuses an existing magnifier, applies matching input/visual transforms and checks read-back.
- Native physical-cursor pan runs inside the helper, with no per-frame screenshot/PNG/IPC stream.
- The helper restores state on normal exit, EOF, owner process exit, display changes or a five-second missing heartbeat. Electron also closes/reconnects the helper after display changes so its physical geometry is refreshed. This protects against an Electron crash; actual restore under UIAccess still needs a native acceptance run.
- Emergency Esc remains registered in InkDesk during the native session. The startup handshake cannot accidentally unregister it.

## Verified and still pending

Verified: both EXEs compile with the installed Windows x64 C# compiler; manifests and AMD64 machine type; actual read-only Windows API probe; actual Node↔EXE named-pipe authentication; probe's rejection of mutating requests; unchanged Windows transforms after denied activation; helper exit on owner IPC close. Evidence: `work/native-helper-tests.json`.

Deployment verified: Administrator installation/trust, protected directory ACL, Authenticode Valid, and actual UIAccess=true IPC handshake. Evidence: work/native-install-result.json and work/installed-helper-verification.json. Pending: 200% visual/input operation, Notepad/browser typing and drawing alignment, recovery while truly magnified. No claim of native LiveZoom working end to end is made before those tests.

**The actual machine currently reports two connected monitors.** The first native helper version refuses multi-monitor sessions. Use one active monitor for the first acceptance run. Do not treat signed deployment as proof of mixed-DPI input correctness. No monitor configuration is changed automatically.

## Build, test and uninstall

```powershell
npm run build:native
npm run sign:native
npm run test:native-helper
npm run test:local
# With npm run dev running:
npm run test:ui
```

`scripts/uninstall-native.ps1` removes only exact known helper files. With `-RemoveLocalDevelopmentTrust`, it removes only the recorded local development certificate from the two machine trust stores. Close a native session before uninstalling. The certificate/private key in CurrentUser/My is not automatically deleted; no private key was exported.
