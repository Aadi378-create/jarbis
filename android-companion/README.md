# Jarvis Companion
Native Android test companion for Windows Jarvis. This does not add Android remote screen sharing or unattended control.

1. From a phone already connected to the same Tailscale tailnet, open the companion.
2. Enter the Windows Jarvis HTTPS `.ts.net` origin with no path or port, and its 64-character device pairing token. Do not share the token.
3. Use **Pair and listen**, then confirm the phone's Android screen-lock credential.
4. Keep the app visible, focused and the screen unlocked. From Windows, queue one supported action. The companion stops polling whenever it is out of front or not unlocked; opening another app puts it out of front. Reopen the companion to accept another job. Pairing is saved across restarts. Pause control without unpairing, or Forget pairing to clear it from this phone.

Supported actions: open Chrome, YouTube, Calculator or Android Settings; open an HTTPS URL in Chrome. No Android lock bypass, background execution, accessibility service, ADB, screen recording, uploads, privileged actions or arbitrary command execution. Endpoint TLS is verified and redirects are not followed. The token is encrypted with Android Keystore on the phone, bound to the paired HTTPS origin, excluded from app backups, and never printed. To revoke server-side, reset the laptop pairing token and restart paired mode. Network access is required; version 0.2.0 also requests microphone permission only when a voice feature is used.

Build on Windows using the existing JDK and Android tools:
`powershell -ExecutionPolicy Bypass -File .\Build.ps1 -PlatformJar <android-35\android.jar> -BuildTools <build-tools-directory>`
This emits a locally test-signed APK and verifies its archive signature. The local test-signing key stays under ignored `out/`. Do not distribute the key. No APK was installed as part of the build.

## Assistant on Android (0.2.0)

1. Connect the OnePlus and the Windows Jarvis PC to the same trusted Tailscale tailnet.
2. Open Jarvis Companion, enter the PC's Jarvis HTTPS origin (example: `https://laptop.example.ts.net`) and tap **Open Jarvis Assistant**. A valid screen lock must already be configured and the device must be awake and unlocked. The app verifies TLS and the Jarvis health endpoint before saving this origin.
3. Choose **Text chat** inside Jarvis to type a message. Use **Dictate** in the native header to review transcribed text before tapping Send. Android may prompt for microphone permission and may use its configured speech provider. Text chat does not require microphone permission. Jarvis's own web voice button depends on what Android System WebView and the Windows Jarvis voice configuration support.
4. To let Windows open a permitted app on Android, return to **Device controls** and finish the separate token-pairing flow. Phone actions intentionally don't poll from the assistant view.

The assistant itself opens inside Jarvis Companion, not Chrome. Its WebView is bound to the exact verified HTTPS origin and denies cross-origin navigation and requests, new windows, file/content access, file selection, downloads, camera and location. The Windows server's same-origin CSP is additional defense. In-app voice capture requests are granted only to the bound origin after Android permission is granted. No AWS key belongs on Android. Moving away destroys the WebView to stop media capture; wait for the page to reload upon return. APK build/signature tested on Windows, not installed or live-tested on the phone.

