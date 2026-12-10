#!/usr/bin/env python3
"""Copy every original saved Codex JSONL record with privacy-only redactions.

Run after the chat finishes to include its final response:
    python3 prompts/export-session.py /absolute/path/to/this-session.jsonl
"""
from pathlib import Path
import json
import re
import subprocess
import sys

source = Path(sys.argv[1]).expanduser()
destination = Path(__file__).with_name("codex-session.jsonl")
raw = source.read_text()
raw = raw.replace(str(Path.home()), "[HOME]").replace("/tmp/", "[TEMP]/")
for key, replacement in [
    ("user.name", "[PERSON]"),
    ("user.email", "[PERSONAL_EMAIL]"),
]:
    identity = subprocess.check_output(["git", "config", key], text=True).strip()
    if identity:
        raw = raw.replace(identity, replacement)
remote = subprocess.check_output(
    ["git", "remote", "get-url", "origin"], text=True
).strip()
owner = re.search(r"github\.com[:/]([^/]+)/", remote)
if owner:
    raw = raw.replace(owner.group(1), "[GITHUB_USER]")
for credential in (
    "Admin@123",
    "User@123",
    "test-only-secret-at-least-32-characters",
):
    raw = raw.replace(credential, "[REDACTED_CREDENTIAL]")
for line in raw.splitlines():
    json.loads(line)
destination.write_text(raw)
print(f"Saved {len(raw.splitlines())} original records with privacy redactions.")
