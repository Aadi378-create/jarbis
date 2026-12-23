# Coding, Logisim and typed chat

## Chat improvements

Opening Text chat now stops the voice recognizer and releases JARVIS's shared microphone stream; Tap to talk starts voice again. Camera/hand tracking is separate and is not disabled by this switch. Code fences are displayed in separate scrollable code blocks with Copy code buttons. The panel also offers draft-only Code/Logisim/Memory starters, an explicit Export chat action, elapsed working status and a local provider-cooldown countdown. There are no automatic retries of PC actions.

Quick replies uses the configured Groq model (normally GPT-OSS 20B). Deeper reasoning uses GPT-OSS 120B with medium reasoning effort for that message. This is a candidate for harder work, not a verified GPT-6.1 equivalent, and can take longer or hit quota sooner. Both models are listed on Groq's free tier as of 11 November 2026, but API billing depends on the user's account remaining on the Free plan. This update does not change the billing plan or add a paid-provider fallback. Kimi's separate paid developer API is not enabled.

Click Text chat near the top-right of JARVIS. Type and press Enter to send; Shift+Enter adds a line. Replies stream into the panel without speech. Microphone access is not required for typed chat. Copy reply copies the raw reply, including code. Tap to talk switches back to voice mode. Chat history is kept in the current page session; selected facts can still be saved with the persistent memory tools.

Try “Create a C program that merges two sorted arrays using pointer arithmetic, save it in a project folder, and test it if a C compiler is installed.” Coding tools save multiple files under workspace/projects. Existing files are not overwritten by default. The command tool can inspect available runtimes and run builds/tests. JARVIS must report actual failures and missing compilers; saving code alone does not prove it runs. Dependencies are not installed automatically by this update. Larger coding requests use a higher output limit and may reach Groq's free-plan quota sooner.

Try “Create a half-adder Logisim circuit and its truth table” or “Create a 4-bit ripple adder.” The structured circuit tool supports half adders, full adders, four-bit ripple adders and custom single-bit acyclic AND/OR/NOT netlists with at most 10 inputs and 80 gates. It writes Logisim 2.7.1 XML plus a reference truth-table CSV. XOR is constructed from AND/OR/NOT. Named tunnels keep the diagram organized.

The reference evaluator exhaustively checks every input combination; tests compare the adder templates with independent integer arithmetic. This verifies the Boolean netlist, not the Logisim GUI rendering or native simulator. Open the generated .circ file in Logisim and inspect/test it before submission. Sequential components, counters and custom appearances are outside this structured generator; JARVIS can still author .circ XML through the coding/file tools, but must validate those separately rather than claim automatic support.

The circuit file and code files are local on the PC. Phone text chat accesses the same backend and project folder when connected privately. Separate pages have separate short-term chats. No offline Android coding runtime or automatic device replication is added here.
