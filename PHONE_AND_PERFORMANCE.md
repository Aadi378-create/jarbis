# Faster visuals and phone access

The default scene now uses three simple CSS rings, with no WebGL renderer or
particle shader mounted. HUD level updates run at 10 Hz. The Three.js scene is
loaded separately only when ?quality=high is added to the URL. Startup skips
the elaborate boot animation in the default mode. Device frame rate still
needs measurement; the production build passes.

## Fully local operation and device sync: proposed next stage

This is not implemented yet. PC and Android would each need a local model
runtime, selected after checking RAM, CPU/GPU and phone model. A local PC chat
server can retain a loaded model and stream tokens without launching a CLI
per question. Android needs an on-device inference runtime and a model that
fits its memory and thermal limits; the current browser remote interface does
not provide that by itself.

Sync should replicate selected chat messages, notes, tasks and settings between
paired devices. Each device keeps its own database and queues offline changes,
then exchanges them over an authenticated encrypted connection when reachable.
Models and in-memory inference caches do not need to be synchronized. Deletes
and conflicting edits need explicit merge rules before sync is enabled.

Fully offline voice also needs local speech recognition and speech synthesis.
The current browser recognition and Antigravity backend are not a fully offline
assistant. No local models have been downloaded and no sync service is running.

Antigravity now uses low reasoning effort by default and a shorter voice
persona. JARVIS_EFFORT can override it. The native agent now remains warm between questions. The first turn still
has startup, tool discovery and cloud inference latency. See PC_ACTIONS.md.
These changes are not a measured latency guarantee.

For a faster production frontend, stop the server and run in its folder:

    npm.cmd run build
    npm.cmd run start:fast

Then refresh http://127.0.0.1:5173. A touch button starts or interrupts a turn.
No backend model computation runs on the phone; the PC must stay on.

## Private phone access

1. Install Tailscale on the Windows PC and phone from https://tailscale.com/download.
2. Sign in to the same private Tailscale network on both devices.
3. Stop the old JARVIS server with Ctrl+C.
4. In normal PowerShell, in the JARVIS project folder, run:

    tailscale serve --bg http://127.0.0.1:5173
    $status = tailscale status --json | ConvertFrom-Json
    $env:JARVIS_PUBLIC_ORIGIN = "https://" + $status.Self.DNSName.TrimEnd(".")
    npm.cmd run build
    npm.cmd run start:fast

Tailscale may ask you to enable HTTPS for your network. Complete that step.
Open the HTTPS URL printed by Tailscale on your phone while Tailscale is
connected. Click INITIALISE and allow microphone access.

The public-origin variable must be set in the same terminal that starts JARVIS.
It permits that exact hostname and WebSocket Origin. The bridge and frontend
continue to bind to loopback; this setup does not make them public on the internet.

## Home-screen shortcut

On Android Chrome, use its menu to add JARVIS to the home screen. On iPhone,
open the private HTTPS URL in Safari and use Share > Add to Home Screen.
This is a web app shortcut, not a standalone native assistant. Keep it open
while talking: background listening is not implemented. Browser speech,
microphone, sound and camera compatibility still need testing on your phone.

To stop phone sharing later:

    tailscale serve reset

Phone access has been prepared but not enabled or tested on your devices.
Tailscale is not currently installed in the inspected command environment.

References:
- https://tailscale.com/docs/features/tailscale-serve
- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia


## Private paired mode
Start Jarvis with the **Jarvis Paired Devices** desktop shortcut. Enter the Bedrock key in its hidden prompt. The shortcut prints a private HTTPS address and shows the phone pairing code only on first setup. Keep that code out of chat and other services. To display it again, run Start-Jarvis-Bedrock.ps1 with -PairPhone -ShowPairingCode locally.

Connect Tailscale on both devices. Open the private HTTPS address on your phone for voice/text access while the laptop is awake and unlocked. For laptop-to-phone, install and open the native Jarvis Companion and enter that address and local pairing code. Android supports the explicitly listed actions only, while the screen is interactive and unlocked. The foreground app is required; Android does not relay behind its lock screen or auto-approve privileged app actions.

Private sharing requires Tailscale HTTPS and respects the existing tailnet policy plus Jarvis's exact Tailscale account check. This launcher does not use Funnel. Jarvis refuses new remote turns when Windows is not verified unlocked. Different profiles store their model pickers locally. No phone installer or real commands are run by this launcher on your behalf.

On the PC, `tailscale serve --https=443 off` disables this specific private HTTPS listener if it was configured on this default port; check `tailscale serve status` before removing an unrelated service.
