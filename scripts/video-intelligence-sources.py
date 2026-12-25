#!/usr/bin/env python3
"""Acquire source snapshots without executing third-party code or downloading model weights."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "docs/VIDEO-INTELLIGENCE-SOURCES.json"
STORE = ROOT / ".external-libraries/video-intelligence"
ENV = dict(os.environ, GIT_TERMINAL_PROMPT="0", GIT_OPTIONAL_LOCKS="0", GIT_LFS_SKIP_SMUDGE="1")


def manifest():
    sources = json.loads(MANIFEST.read_text())["sources"]
    if len({s["id"] for s in sources}) != len(sources):
        raise ValueError("Duplicate source identifier")
    for s in sources:
        if not re.fullmatch(r"[a-z0-9-]+", s["id"]) or not re.fullmatch(r"[\w.-]+/[\w.-]+", s["repository"]):
            raise ValueError("Invalid repository identity")
    return sources


def git(*args, timeout=60):
    return subprocess.run(["git", "-c", "core.hooksPath=/dev/null", *args], capture_output=True, text=True, env=ENV, timeout=timeout)


def url(source):
    return "https://github.com/" + source["repository"] + ".git"


def inspect(source):
    checkout = STORE / "sources" / source["id"]
    if not checkout.exists():
        return {"status": "pending"}
    if checkout.is_symlink() or not (checkout / ".git").is_dir():
        return {"status": "conflict", "detail": "Existing path is not an independent checkout"}
    origin = git("-C", str(checkout), "remote", "get-url", "origin")
    rev = git("-C", str(checkout), "rev-parse", "HEAD")
    if origin.returncode or origin.stdout.strip() != url(source) or rev.returncode or not re.fullmatch(r"[0-9a-f]{40}", rev.stdout.strip()):
        return {"status": "conflict", "detail": "Could not verify expected origin and commit"}
    return {"status": "cloned", "revision": rev.stdout.strip()}


def progress(sources, as_json=False):
    items = [{**s, **inspect(s)} for s in sources]
    done = sum(x["status"] == "cloned" for x in items)
    percent = round(100 * done / len(items))
    result = {"cloned": done, "total": len(items), "percent": percent, "sources": items}
    if as_json:
        print(json.dumps(result, indent=2))
    else:
        filled = int(20 * done / len(items))
        print(f"Source acquisition [{'#' * filled}{'-' * (20-filled)}] {done}/{len(items)} ({percent}%)")
        for item in items:
            print(f"  {item['status']:8} {item['id']:18} {item.get('revision', '')[:12]} {item.get('detail', '')}")
    return result


def acquire(sources):
    parent = STORE / "sources"
    parent.mkdir(parents=True, exist_ok=True)
    for source in sources:
        existing = inspect(source)
        if existing["status"] == "cloned":
            continue
        if existing["status"] == "conflict":
            print(f"STOP: {source['id']}: {existing['detail']}")
            return 1
        print(f"Cloning {source['repository']} ...", flush=True)
        try:
            with tempfile.TemporaryDirectory(prefix=".stage-", dir=parent) as temporary:
                target = Path(temporary) / "checkout"
                result = git("clone", "--depth", "1", "--single-branch", "--no-recurse-submodules", url(source), str(target), timeout=600)
                if result.returncode:
                    print("STOP: " + (result.stderr.strip() or "Clone failed"))
                    return 1
                origin = git("-C", str(target), "remote", "get-url", "origin")
                rev = git("-C", str(target), "rev-parse", "HEAD")
                if origin.returncode or origin.stdout.strip() != url(source) or rev.returncode or not re.fullmatch(r"[0-9a-f]{40}", rev.stdout.strip()):
                    print("STOP: source checkout verification failed")
                    return 1
                dest = parent / source["id"]
                if dest.exists():
                    print("STOP: destination appeared during clone")
                    return 1
                target.rename(dest)
                print(f"Verified {source['id']} @ {rev.stdout.strip()[:12]}")
        except subprocess.TimeoutExpired:
            print("STOP: clone timed out; rerun when connectivity is available")
            return 1
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["status", "clone"])
    parser.add_argument("--all", action="store_true", help="Include all optional alternatives when cloning")
    parser.add_argument("--json", action="store_true", help="Machine-readable status")
    args = parser.parse_args()
    sources = manifest()
    if args.action == "status":
        progress(sources, args.json)
        return 0
    if not shutil.which("git"):
        print("Git is not installed")
        return 1
    selected = [s for s in sources if args.all or s["tier"] == "core"]
    code = acquire(selected)
    progress(sources, args.json)
    return code


if __name__ == "__main__":
    raise SystemExit(main())
