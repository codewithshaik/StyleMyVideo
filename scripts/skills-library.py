#!/usr/bin/env python3
"""Import and discover the private Claude Markdown library; never execute it."""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import tempfile
import zipfile

PROJECT = Path(__file__).resolve().parents[1]
STORE = PROJECT / ".external-libraries" / "claude-skills-library"
REPO = "https://github.com/codewithshaik/claude-skills-library"
MEDIA = PROJECT.parent / "kids-shorts-studio" / "_creative_assets"


def metadata(text):
    """Extract scalar front matter without running a YAML loader or skill code."""
    lines = text.splitlines()
    result = {}
    if not lines or lines[0] != "---":
        return result
    key = None
    for line in lines[1:]:
        if line == "---":
            break
        match = re.match(r"^(name|description|license|version|compatibility):\s*(.*)$", line)
        if match:
            key, value = match.groups()
            result[key] = "" if value in ("|", ">", "|-", ">-") else value.strip("'\"")
        elif line and not line[0].isspace():
            key = None
        elif key and line.strip():
            result[key] = (result[key] + " " + line.strip()).strip()
    return result


def import_archive(archive, store=STORE):
    """Keep the exact Markdown snapshot and publish its index only after validation."""
    with zipfile.ZipFile(archive) as source:
        revision = source.comment.decode("ascii").strip()
        if not re.fullmatch(r"[0-9a-f]{40}", revision):
            raise ValueError("Expected a GitHub ZIP with an embedded commit SHA.")
        files = {}
        total = 0
        for entry in source.infolist():
            parts = PurePosixPath(entry.filename).parts
            if (not parts or not parts[0].startswith("claude-skills-library-")
                    or any(p in (".", "..", "/") for p in parts)
                    or "\\" in entry.filename or stat.S_ISLNK(entry.external_attr >> 16)):
                raise ValueError("Unsafe archive entry: " + entry.filename)
            if entry.is_dir():
                continue
            relative = PurePosixPath(*parts[1:])
            if not relative.parts or (relative.suffix.lower() not in (".md", ".txt")
                                      and str(relative) != ".gitignore"):
                raise ValueError("Unexpected non-document file: " + str(relative))
            total += entry.file_size
            if total > 64 * 1024 * 1024 or entry.file_size > 4 * 1024 * 1024:
                raise ValueError("Skill archive exceeds size limit.")
            name = str(relative)
            if name in files:
                raise ValueError("Duplicate archive entry: " + name)
            files[name] = source.read(entry)
        skills = []
        for name, data in sorted(files.items()):
            if PurePosixPath(name).name != "SKILL.md":
                continue
            folder = str(PurePosixPath(name).parent)
            info = metadata(data.decode("utf-8-sig"))
            skills.append({
                "id": folder, "name": info.get("name", folder),
                "description": info.get("description", ""),
                "license": info.get("license", "See source license notices"),
                "entry": name, "references": sorted(p for p in files
                    if p.startswith(folder + "/") and p != name),
                "activation": "on-demand", "kind": "instruction-only"
            })
        if not skills or "INDEX.md" not in files:
            raise ValueError("Archive lacks skill entries or INDEX.md.")
        index = {
            "repository": REPO, "revision": revision,
            "archiveSha256": hashlib.sha256(Path(archive).read_bytes()).hexdigest(),
            "fileCount": len(files), "skillCount": len(skills), "skills": skills,
            "files": {name: hashlib.sha256(data).hexdigest()
                      for name, data in sorted(files.items())}
        }
        store.mkdir(parents=True, exist_ok=True)
        snapshots = store / "snapshots"
        snapshots.mkdir(exist_ok=True)
        destination = snapshots / revision
        if not destination.exists():
            with tempfile.TemporaryDirectory(dir=snapshots) as temp:
                staged = Path(temp) / "snapshot"
                staged.mkdir()
                for name, data in files.items():
                    target = staged / name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(data)
                staged.rename(destination)
        else:
            for name, digest in index["files"].items():
                target = destination / name
                if not target.is_file() or hashlib.sha256(target.read_bytes()).hexdigest() != digest:
                    raise ValueError("Existing snapshot differs; refusing to overwrite: " + name)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=store,
                                         delete=False) as stream:
            json.dump(index, stream, indent=2, ensure_ascii=False)
            stream.write("\n")
            temp_name = stream.name
        os.replace(temp_name, store / "index.json")
        return index


def load_index():
    return json.loads((STORE / "index.json").read_text(encoding="utf-8"))


def find_skills(index, query):
    terms = query.lower().split()
    return [s for s in index["skills"] if all(t in
            " ".join([s["id"], s["name"], s["description"], *s["references"]]).lower()
            for t in terms)]


def media_catalog():
    root = Path(os.environ.get("STYLE_MY_VIDEO_ASSET_LIBRARY", MEDIA))
    catalog = root / "ASSET_INDEX.csv"
    if not catalog.is_file():
        catalog = root / "_creative_assets" / "ASSET_INDEX.csv"
    return catalog


def media_summary():
    catalog = media_catalog()
    if not catalog.is_file():
        return {"status": "unavailable", "catalog": str(catalog)}
    with catalog.open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    return {"status": "available", "catalog": str(catalog), "entries": len(rows),
            "licenseFilteredRows": sum(r.get("license") in ("CC0-1.0", "SIL-OFL-1.1") for r in rows),
            "note": "Separate media catalog; editor still applies its own validation."}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    sync = commands.add_parser("sync", help="Import downloaded GitHub ZIP")
    sync.add_argument("archive", type=Path)
    search = commands.add_parser("search", help="Find matching skill metadata")
    search.add_argument("query", nargs="?", default="")
    show = commands.add_parser("show", help="Read one selected skill")
    show.add_argument("id")
    assets = commands.add_parser("assets", help="Search existing creative media metadata")
    assets.add_argument("query", nargs="?", default="")
    assets.add_argument("--limit", type=int, default=20)
    commands.add_parser("status", help="Show separate skill and asset catalog status")
    args = parser.parse_args()
    if args.command == "sync":
        index = import_archive(args.archive)
        print(f'Synced {index["skillCount"]} skills / {index["fileCount"]} files at {index["revision"]}')
        return
    if args.command == "assets":
        terms = args.query.lower().split()
        with media_catalog().open(encoding="utf-8-sig", newline="") as stream:
            rows = [r for r in csv.DictReader(stream)
                    if r.get("license") in ("CC0-1.0", "SIL-OFL-1.1")
                    and all(t in " ".join(r.get(k, "") for k in
                            ("path", "category", "creator", "format")).lower() for t in terms)]
        print(json.dumps({"total": len(rows), "items": rows[:max(1, min(args.limit, 100))]},
                         indent=2))
        return
    index = load_index()
    if args.command == "search":
        for skill in find_skills(index, args.query):
            print(f'{skill["id"]}: {skill["description"][:220]}')
    elif args.command == "show":
        skill = next((s for s in index["skills"] if s["id"] == args.id), None)
        if skill is None:
            parser.error("No skill with that ID.")
        entry = STORE / "snapshots" / index["revision"] / skill["entry"]
        data = entry.read_bytes()
        if hashlib.sha256(data).hexdigest() != index["files"][skill["entry"]]:
            raise ValueError("Skill differs from indexed snapshot.")
        print(data.decode("utf-8-sig"))
    else:
        print(json.dumps({"skills": {k: index[k] for k in
              ("repository", "revision", "skillCount", "fileCount")},
              "media": media_summary()}, indent=2))


if __name__ == "__main__":
    main()
