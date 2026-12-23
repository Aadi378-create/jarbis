# PC actions and warm conversations

## Added

JARVIS now exposes a project-folder toolset: workspace_info, list_files,
read_file, write_file and run_command. File reads, writes, listings and all
commands require a visible approval dialog. Writes show the proposed content.
Commands show their working folder and exact PowerShell text. Approve once or
Deny; the agent is told not to repeat a declined request.

Project tools use workspace/projects under the installed application folder.
Known credential file names and traversal outside that folder are refused.
Commands run as your Windows account and can reach outside that folder, which
is stated in the approval dialog. They are not a filesystem sandbox.

The Stop action button interrupts the agent, closes pending approvals and
attempts to terminate PowerShell commands started by this tool. Child programs
launched by a command may remain running; Stop is not a universal process-tree
termination guarantee. Commands time out after two minutes.

Examples:
- "Show me the project work folder."
- "Create a simple calculator website in a new project folder."
- "Run its tests and explain any failures."
- "Open Notepad." (requires approving the proposed launch command)

## Reply speed

Each connected JARVIS session now keeps its native Antigravity agent alive
between requests. The next question is sent over the existing input stream,
and the agent retains conversation context. The persona and transcript are
not repeated on every warm turn. Interrupting kills the old agent so stale
answers cannot leak into the next request; a fresh process starts afterward.

The first question still has startup and cloud latency. No live timings are
promised. For rollback, set JARVIS_COLD_START=1 before starting JARVIS.

## Limits

This is project/terminal control comparable to a small coding agent. It is not
an arbitrary Windows screen-clicking or keyboard-control agent. Phone-native
control, offline model inference and independent device sync are not added by
this update. Camera gestures still operate within the JARVIS interface.

Cloud inference is still used. Approved read-file contents and command output
become model context. The approval dialog identifies this for file reads.

## Validation

The selected adapter, protocol, warm-session and PC-policy tests pass (23 checks).
The production frontend builds. Native Windows commands and the approval UI
still need live verification in the installed app outside the restricted
execution environment. Test with a harmless new project before relying on it.

