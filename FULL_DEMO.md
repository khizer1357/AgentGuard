# AgentGuard guest dashboard

From the project root run `python start_full_demo.py` with the virtual environment active.
The script uses DEMO_GEMINI_KEY if provided. To explicitly reuse the existing owner Gemini key when a demo key is absent, run `python start_full_demo.py --share-key`. This shares provider quota. The option applies to this launch and does not edit .env. Keep billing disabled for a zero spending target. A separate free project for the demo isolates owner quota if available.

Use the combined access build at localhost port 8080. The standalone 8081 preview remains unchanged. Rebuilding signs the owner out. The guest frontend uses the same React App, browser builder, AI draft, API, evaluation and suite components. Guest reports are computed from the current tab. The demo server only runs checks on approved samples and never reads private history. Use sample inputs only. The feedback URL identifies an in-memory HTML document in Chromium. JSONPlaceholder writes are simulated by the sample service. Gemini receives the goal and discovered control IDs. Review drafts before applying or running.

Guest limits per network include two draft attempts and three provider requests per UTC day. All guests together have ten provider requests per UTC day, including retries, on one server with the existing persistent limits volume. A provider may impose tighter quotas. The limits do not apply to owner calls. Browser execution allows two per minute and twelve daily per network. API checks allow six per minute. A suite stops when a limit is reached. Successful earlier checks remain in history. Keep one demo worker and the access gateway. Before deploying with a reverse proxy configure trusted client addresses and HTTPS.

Try the Feedback Form template, then change the expected text to see a failure. Create a suite, save a test and run it twice. Inspect history and performance. Reload to clear guest records. Only the most recent 100 runs are retained per tab. Guest reports show timing changes and pass-to-fail transitions, with no private screenshot access.

This update is for the access build at commit 4f23160. It changes compose.access.yaml, frontend/Dockerfile.access and agentguard/ai_generator.py. The optional callback counts provider attempts only for guest drafts. Owner authentication and the database are unchanged.
