"""Emit a GPT Actions import file for a specific HTTPS host, without keys."""

import argparse
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from forge3d.server import create_app

parser = argparse.ArgumentParser()
parser.add_argument("origin")
args = parser.parse_args()
origin = urlsplit(args.origin)
if (
    origin.scheme != "https"
    or not origin.hostname
    or origin.username
    or origin.query
    or origin.fragment
):
    parser.error("Supply an HTTPS base URL without credentials, query or fragment")
schema = create_app("schema-generation-only-no-requests").openapi()
schema["servers"] = [{"url": args.origin.rstrip("/")}]
target = Path("dist/actions.json")
target.parent.mkdir(exist_ok=True)
target.write_text(json.dumps(schema, indent=2), encoding="utf-8")
print(target.resolve())
