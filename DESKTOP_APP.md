# JARVIS desktop window

Close the previous PowerShell/CMD server with Ctrl+C first.

Recommended: double-click **JARVIS.exe**, or **JARVIS.lnk**, in this folder.
The executable is a compiled Windows launcher with a tray icon. Right-click
the tray icon for Open JARVIS, Open logs, or Stop JARVIS and exit. Startup
errors appear in a dialog, and launcher output is recorded in
workspace/launcher.log. Keep the executable beside the scripts folder.

The executable compiled successfully, but launching it in the normal Windows
session was blocked by the execution environment's approval policy. Its live
window, camera permissions and phone networking remain unverified.

Legacy fallback: double-click **JARVIS.vbs**. It starts JARVIS in the background
and opens a separate Edge application window, without an address bar or CMD
window. The first launch builds the frontend if dist is missing.

This is a web-backed application window, not an MSI installer or a new native
desktop automation agent. Your existing Antigravity sign-in is reused.

Closing the app window leaves the server running for your phone. Double-click
**Stop-JARVIS.vbs** to stop that background server. Double-click JARVIS.vbs again
to reopen its window. Startup errors appear in a dialog; logs are in
workspace/desktop.log. Camera and microphone access still require browser approval.

For a shortcut, right-click JARVIS.vbs, choose Show more options > Send to >
Desktop (create shortcut). You can rename that shortcut JARVIS.

## Phone connection

See PHONE_AND_PERFORMANCE.md for Tailscale setup on the PC and Android phone.
Use private Tailscale Serve HTTPS, not a public tunnel.

To preserve the phone origin for desktop launches, create phone-origin.txt
in this folder containing just your exact Tailscale HTTPS origin, for example:

    https://your-pc.your-tailnet.ts.net

No trailing slash. Stop and relaunch JARVIS after changing it. The frontend,
HTTP API and WebSocket use the same HTTPS origin.

The PC must be awake and its background JARVIS service running. The phone web
interface can be added to its home screen. This is shared access to the laptop
assistant, not independent offline Android inference or chat database sync.

Phone pairing and full Windows screen control are not implemented. Approved
PC command/project tools and persistent agent sessions are described in PC_ACTIONS.md. The native desktop launcher
needs live Windows testing outside the restricted build environment.

