# AgentGuard isolated preview

From the repository root run `docker compose -p agentguard-preview -f compose.demo.yaml up -d --build`.
Open http://localhost:8081/ and check /api/health for public-demo. Stop with
`docker compose -p agentguard-preview -f compose.demo.yaml down`. Keep the volume for limits.

The preview has its own React dashboard and FastAPI entry point. Vite substitutes
the demo dashboard and demo forms only inside its build image.
Only GET /posts/1 on JSONPlaceholder and the three TodoMVC actions are accepted.
The overview shows labeled samples until the first real result. It keeps up to 50 summaries in React state and clears them on refresh. No saved suites or database
history are available. Run numbers are random display references. The backend
uses SQLite only for hashed network counters and a local salt. Browser failure
screenshots use bounded RAM storage until the backend stops. Use synthetic data.

One backend worker and one replica. Keep the backend private and use the supplied
proxy. Nginx overwrites the client header with its direct peer. NAT or a hosting
proxy can group visitors together. Configure trusted ingress before deployment.
SQLite uses fixed UTC windows and a persistent volume. Browser checks allow 2 per
IP and 6 total per minute, 12 per IP and 100 total per day. Drafts allow 2 per
IP and 10 total per day including failures. A draft can make up to three provider
requests. Counts apply to this instance only. The demo does not inherit the
local Gemini key. To opt in set DEMO_GEMINI_KEY privately and recreate the backend.
The draft generator uses a fixed Todo input ID. No live page discovery is needed.
The local compose file, normal dashboard and PostgreSQL database are unchanged.

This is a localhost preview. Before Internet exposure verify HTTPS, ingress
identity, limits across restarts, browser isolation and network egress, memory,
log retention and provider quotas. Do not publish the regular backend or database.
