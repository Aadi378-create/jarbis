# Codex and Groq

Quick conversations and PC tools use Groq. Clear requests to write, build, fix or test code, scripts, apps and projects route directly to the official installed Codex CLI. Logisim circuit requests keep using the existing circuit generator. The chat selector can explicitly choose Codex for follow-up coding requests that do not contain routing keywords.

Codex reuses the CLI's saved ChatGPT login; if needed, double-click Login-Codex.cmd. The official Codex Windows app must be installed. No credentials are copied into JARVIS. API-key environment variables are removed, user configuration is not loaded for coding runs, the OpenAI provider and ChatGPT login are explicitly required. No paid API fallback occurs. Your subscription limits apply; coding jobs can take longer than quick Groq answers.

Coding starts in workspace/projects with bounded recent conversation context. The existing fullAccess preference chooses normal-account full disk access or a workspace-write sandbox; no additional per-action prompts are introduced. Stop aborts the tracked Codex process, but separately spawned descendants may remain. A task has a ten-minute limit and reports failure instead of silently repeating work. Completed assistant messages stream to chat as Codex emits them. This is coding integration, not ChatGPT Voice or universal GUI control.
