# Jarvis / Jarbis source snapshot
This private repository contains the current Bedrock desktop assistant, the Android companion source, backend, UI, build scripts, tests, original comparison snapshots and attributed audio. Generated binaries, dependencies, local model weights, private workspace state, account data, logs and credentials are intentionally not part of source control.

## Setup (Windows)
1. Install Node.js 24 and run `npm ci`.
2. Run `npm run build` and `npm test`.
3. Start `Start-Jarvis-Bedrock.ps1 -AppWindow` from Windows PowerShell. Enter a Bedrock key once via the masked prompt. Current-user DPAPI encrypts it outside the repo. Use `Replace-Jarvis-Bedrock-Key.cmd` to replace it.
4. Optional Gemini backup: use `Save-Jarvis-Gemini-Key.ps1`, confirm an eligible free-tier project with billing disabled, and enter the key privately. Restart the assistant; first-round Bedrock request failures can fall back to Gemini text only, without passing memory or executing tools. No actual Gemini inference access is assumed.
5. Optional local-only mode: configure existing Ollama model with `Local-AI-Setup.cmd` then run `Start-Jarvis-Local.cmd`. Local text mode uses ports 5180 and 8798; the Bedrock instance uses 5173 and 8787.
6. Launchers may be rebuilt from the C# files in scripts; Android companion build steps are in android-companion/README.md. Use only your own keys and local/private deployment.

The historic documentation may refer to earlier providers; this page describes the current entry points. Existing Windows PC controls and phone pairing require explicit user authorization. Do not expose the localhost control server publicly. The AWS account eligibility issue is external to this app.

Run .\Build-Windows-Launchers.ps1 using Windows PowerShell to rebuild the nine native launchers from source. The installer source needs an embedded release ZIP and is intentionally not built by this script. The npm prebuild step automatically vendors the MediaPipe WASM assets from the locked dependency before creating dist.
