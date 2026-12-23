# Direct Groq voice mode

Run Groq-Setup.exe in the installed JARVIS folder. Create a key at https://console.groq.com/keys on the Free plan and paste it into the masked local box. Never paste the key into chat. Save, exit JARVIS from the tray and reopen.

The key is encrypted with Windows DPAPI for your current Windows account in workspace/groq-key.dat. It is never included in the application package or sent to the browser. GROQ_API_KEY can alternatively be set in the launch environment. Conversations and requested tool results go to Groq.

The checked PC-access setting runs project file actions and PowerShell commands without per-action prompts, as requested. Commands have your account's Windows access. Uncheck it in setup to restore prompts. Stop cancels inference and pending actions and terminates directly tracked command processes; independently launched applications or descendants can remain running.

GPT-OSS 20B receives direct streaming requests at low reasoning effort. No CLI process launches for conversation. Replies stream into existing system speech. The Free plan has rate limits; 429 errors are surfaced without automatic retry or paid fallback. Live latency and account access require testing with your key. See FEATURES_AND_MEMORY.md for Windows accessibility, managed browser, camera, hand control, persistent memory and private phone setup. This is not ChatGPT Voice or a native Android automation agent.

Fallback: set JARVIS_PROVIDER=antigravity in the launch environment. Remove workspace/groq.json and workspace/groq-key.dat to remove saved Groq setup (keep a backup only if you need it).
