# JARVIS - Gemini through Antigravity

This version uses the supported Antigravity CLI (agy) for personal Google AI Pro
accounts. Google discontinued Gemini CLI access for these accounts on June 18,
2026. A successful Gemini CLI browser login does not restore that access.

## On this PC

Antigravity CLI was found at:
C:/Users/Aadi Jain/AppData/Local/agy/bin/agy.exe

1. Open a normal PowerShell tab, run **agy**, and complete the Google sign-in
   with the personal account that has Google AI Pro.
2. In the PowerShell tab running JARVIS, press Ctrl+C, then run **npm.cmd start**.
3. Open http://127.0.0.1:5173 in Chrome or Edge, click INITIALISE, allow the
   microphone and say "Hey Jarvis, can you hear me?"

Login-Gemini.cmd now launches Antigravity despite its retained filename.
Do not use the old node_modules/@google/gemini-cli command for this edition.

## New installation

- Install Node.js 20 or newer.
- Install Antigravity CLI from https://antigravity.google/docs/install?tab=cli.
- Extract this project and open Install-JARVIS.cmd.
- Open Login-Gemini.cmd to sign in through Antigravity.
- Open Start-JARVIS.cmd, or run npm.cmd start.

Use the localhost URL Vite prints if port 5173 is already occupied. Keep the
server terminal open. No separate Gemini API key is required for this path.

## Current capabilities and limits

The original visual interface, microphone capture, wake word and browser speech
are retained. The adapter translates Antigravity's streaming protocol, includes
the current voice conversation, and connects the JARVIS display/interface/camera
tools through a per-conversation local MCP gateway.

A workspace hook permits the JARVIS gateway and search, and denies other native
tools. Gateway calls also pass the original JARVIS policy. The adapter does not
change your global permissions or enable automatic approval for all tools.
Actual hook discovery and MCP operation still require live validation with your
signed-in Antigravity session.

Email, calendar, phone, smart-home control and unrestricted computer automation
have not been connected. Antigravity may write its own local session records.
The optional ElevenLabs bridge voice remains available via ELEVENLABS_API_KEY.

The default model follows Antigravity's account availability. Use agy models to
inspect available slugs; set JARVIS_MODEL before npm.cmd start to select one.
Set JARVIS_AGY_EXECUTABLE if agy is installed in a different location.

## Verification

    npm.cmd run test:gemini
    npm.cmd run build

Mocked protocol, conversation, interrupt, error handling and tool-gate checks
pass. A production build passed before the backend migration; the frontend has
not changed. Antigravity 1.1.20 was detected. Live model replies, hook discovery,
MCP camera/tools and audio still require end-to-end verification after the new
Antigravity sign-in. The restricted build environment cannot perform that login.

The old gemini.mjs transport is retained as an internal lifecycle utility.
The default server imports antigravity.mjs and does not launch Gemini CLI.

Sources:
- https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/
- https://antigravity.google/docs/cli/headless/
- https://antigravity.google/docs/mcp/
- https://antigravity.google/docs/hooks/

The upstream MIT license remains in LICENSE.

