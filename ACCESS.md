# AgentGuard owner access

Use this overlay in your existing AgentGuard checkout with the original Compose
project name and .env. It takes over localhost:8080, removes the direct 8001
port, and uses your existing db service and named volume. It adds an isolated
demo backend with its own counters. The independent preview on 8081 is unchanged.
Use a recent Docker Compose v2 with !reset support.

Run `sh start_access.sh` from the project root in your activated Python environment.
The first run creates an owner password verifier in the ignored .env using scrypt
and a random salt. Use a unique password of at least 15 characters. Keep .env
private and excluded from Docker builds. Never share compose config, inspect output,
.env or password screenshots. To reset the password run `python setup_owner.py`
and then `sh start_access.sh`. Starting this way revokes old sessions.

Open http://localhost:8080/ exactly. The configured local origin is localhost,
so 127.0.0.1 or a LAN address will fail authentication. Try Demo uses /api/ and
cannot access the private database. Sign In opens /signin.html. After signing
in, check /owner/#overview and the existing suites. Sign Out, then verify
/owner/ prompts for sign-in again. The dashboard fetches /owner/api/ and the
gateway separately requires a session to serve the private static files.
One active session lasts one hour, with no automatic renewal. Failed login
attempts and successful logins share a five-per-minute backend limit across
visitors. The frontend also limits by network address. Use one backend worker.
The private key for Gemini stays in the backend. Demo generation is disabled
unless DEMO_GEMINI_KEY is explicitly supplied. The other preview has separate quotas.

Use the overlay every time you start or rebuild. Plain docker compose up uses
the original unprotected local app. To stop without deleting data use
`docker compose -f compose.yaml -f compose.access.yaml stop`.
To return to the original local setup run the stop command above followed by
`docker compose -f compose.yaml up -d --build`. Do not delete the postgres volume.

This package is for local verification. It does not deploy anything. Before going
online use TLS with an exact OWNER_ORIGIN such as https://your-domain.example,
preserve the public Host header through ingress, deny public access to internal
ports, use managed secrets, protect persistent counters, verify egress isolation
and check production database backups. Do not expose either local Compose setup
through a tunnel. Remote hosting resources and costs have not been verified.
