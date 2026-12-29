"""Create or rotate the single owner's credential without printing it."""
from getpass import getpass
from pathlib import Path
import os
import secrets
import subprocess
import sys
from dotenv import set_key
from agentguard.owner_access import password_digest

if __name__ == "__main__":
    os.chdir(Path(__file__).resolve().parent)
    if not Path(".env").is_file() or subprocess.run(
        ["git", "check-ignore", "-q", ".env"]
    ).returncode:
        sys.exit("The project .env must exist, be untracked and be ignored by Git.")
    if not sys.stdin.isatty():
        sys.exit("Run this directly in a terminal.")
    if 'OWNER_CREDENTIAL' in os.environ:
        sys.exit("Unset the exported OWNER_CREDENTIAL before using the .env setup.")
    password = getpass("Choose a new AgentGuard owner password (at least 15 characters): ")
    if len(password) < 15 or len(password.encode()) > 512 or not password.strip():
        sys.exit("Choose a longer unique password, up to 512 bytes.")
    if password != getpass("Repeat password: "):
        sys.exit("Passwords did not match. Nothing changed.")
    salt = secrets.token_bytes(16)
    value = salt.hex() + ":" + password_digest(password, salt).hex()
    set_key(".env", "OWNER_CREDENTIAL", value, quote_mode="never")
    print("Owner credential saved. Restart the access stack to apply it.")
