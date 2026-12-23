# Gemini backup and local chat

Groq remains the quick cloud provider. If it has an active cooldown or a temporary failure before producing text or tool calls, JARVIS switches immediately to a configured Gemini API backup, then the configured local model. Without a configured backup, the existing bounded retries remain. Partial replies and completed tool actions are never replayed. Invalid credentials are reported rather than repeatedly retried. Coding still routes to Codex using your ChatGPT subscription.

## Gemini setup

Open Gemini-Setup.exe. Create or retrieve your own Gemini API key in Google AI Studio and paste it into the masked field. Keep the API project on the Free tier with billing disabled; your Gemini app subscription does not supply unlimited API usage. Confirm the project tier, then save and restart JARVIS. The key is encrypted for your Windows account. JARVIS cannot verify Google's billing configuration and does not change it. Default model: gemini-2.5-flash-lite; the setup field can be changed when model availability changes. Conversations and tool results are shared with Google when this backup is used.

## Local setup

Initial model: qwen3:1.7b (about 1.4 GB). It runs through Ollama on 127.0.0.1:11434, with thinking off, a 4096-token context and 256-token answer limit. Four CPU threads and one loaded model limit resource use. Model loading on the first turn takes longer. CPU speed depends on other running applications; this small model is not equivalent to a frontier cloud model.

Open Local-AI-Setup.exe after installing Ollama from its official Windows download if local setup has not already completed. The download can be resumed by rerunning setup. In this PC's portable deployment, the runtime and model cache live in the local-ai folder beside this project. Other installations use the installed Ollama runtime and JARVIS workspace/local-models. No cloud Ollama models are used.

Choose Text chat > Local / offline chat to force local inference. It does not send requests to Groq, Gemini or Codex. Local mode supports text chat only, including code suggestions; PC tool execution, camera analysis, browser control and cloud coding are not available in this first local version. Local fallback can summarize the latest cloud tool results as reference data but cannot execute tools itself. The existing voice transcription and voice selection may require browser or network services, so this does not make the whole voice system offline.

Gemini and local status labels are shown in text chat. Stop cancels inference. Runtime/model downloads are not included in the small JARVIS update package.
