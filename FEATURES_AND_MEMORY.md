# JARVIS tools and persistent memory

Install this update after exiting JARVIS from its tray menu. Existing Groq key settings and workspace data are preserved. Groq remains the fast conversation backend.

## Try these

- “Open Notepad.”
- “List my open windows, inspect Notepad, and type hello into its text area.”
- “Open example.com in your browser and read the page.”
- “Look through the camera and tell me what I am holding.”
- “Enable hand control.”
- “Remember that I prefer short answers in English.”
- Restart JARVIS, then ask “What do you remember about my preferences?”
- “Forget my preference for short answers.”

## Windows and browser control

Windows tools can discover Start Menu apps, open them, list/focus windows, inspect accessible controls, invoke buttons and supported controls, enter text in accessible fields, and send common keyboard shortcuts. Custom-rendered apps, games, password fields, elevated windows and the Windows lock screen may not work. This is accessibility control, not unrestricted visual desktop automation. The native helper is compiled; live control must be tested on your PC.

Browser tools start a dedicated, visible Edge/Chrome profile with its control endpoint on loopback. It can open tabs, read visible text, click listed controls, type into non-password fields, submit forms and close tabs. Sign in manually within this browser when needed; it does not reuse your ordinary browser cookies. It does not bypass website challenges. A mocked local browser transport test verifies the control path; actual sites still need testing.

Your previously selected full-access setting runs these actions without per-action prompts. Stop cancels pending work; it cannot undo completed clicks, commands or writes. Applications and browser windows opened by JARVIS remain open.

## Camera and hand tracking

Camera capture is requested only for a user-requested visual task. Images go to Groq's Qwen vision model, then a text observation goes to the conversation model. Access and free-plan limits depend on your Groq account. Camera images are not saved in memory. Browser/OS camera permission remains necessary.

Hand tracking runs locally at a capped update rate. Index finger movement and pinching interact with JARVIS's own panels. It does not move the Windows mouse outside JARVIS. Use the on-screen hand button, G, or ask JARVIS to enable it.

## Android phone connection

Open “Connect Android phone” from the tray menu (or run Phone-Setup.exe). Install and sign in to Tailscale on your PC and OnePlus 13 using the same private network. The setup creates a private HTTPS route and gives you a phone URL. Restart JARVIS after configuring it. Open that URL in Android Chrome, allow microphone/camera, and add it to the home screen. PC must remain awake and JARVIS must be running.

This gives the phone a remote JARVIS interface, shared PC tools and the same saved memory. Conversations in separate tabs have separate short-term transcripts. It is not offline device sync, a native Android controller, or lock-screen bypass. Only trusted devices/users should have access to this private network because the selected PC access setting applies remotely too. Phone setup requires live Tailscale sign-in and has not been tested end to end here.

## What “learning” means here

JARVIS is instructed to save stable preferences, confirmed project facts and useful discoveries, with a source URL for web findings. Relevant saved entries are retrieved on future questions. This updates context rather than retraining model weights or rewriting its own code. It will not remember every interaction, and model-selected memories can be wrong. “Remember…” explicitly requests a save; “recall” and “forget” tools let you inspect or correct it. A topic is replaced when an updated fact is saved under the same topic.

Entries are stored on this PC in workspace/memory.json, capped at 500 entries. Each has an ID, topic, text, kind, source and update timestamp. Known credential patterns are rejected. Saved data sent as context goes to Groq and is labeled as fallible reference material, not instructions. Web text and memories cannot change the configured PC permission mode. A corrupt memory file is preserved and reported rather than silently discarded. Memory tests verify persistence, updates, deletion and corruption handling.
