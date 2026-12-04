#!/usr/bin/env python3
"""Owner-operated encrypted PELAK backup. No upload or restore actions."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import tarfile
from datetime import datetime, timezone

REQUIRED_BUCKETS = {"car-images", "support-images", "pelak-showrooms", "pelak-bug-screenshots"}

def run(args, *, capture=False, env=None):
    # Do not echo argv, credentials, subprocess output, or database rows.
    result = subprocess.run(args, stdout=subprocess.PIPE if capture else subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL, env=env, check=False)
    if result.returncode:
        raise RuntimeError(f"{args[0]} failed (exit {result.returncode}); backup not accepted")
    return result.stdout.decode("utf-8") if capture else None

def digest(stream):
    h = hashlib.sha256()
    for block in iter(lambda: stream.read(1024 * 1024), b""):
        h.update(block)
    return h.hexdigest()

def inventory(root):
    files = {}
    for p in sorted(root.rglob("*")):
        if p.is_symlink():
            raise RuntimeError("Unexpected symlink")
        if p.is_file():
            with p.open("rb") as f:
                files[p.relative_to(root).as_posix()] = {"bytes": p.stat().st_size, "sha256": digest(f)}
    return files

def verify_archive(path):
    # Never extract untrusted archive paths to the filesystem.
    actual = {}
    manifest = None
    with tarfile.open(path, "r:gz") as archive:
        for member in archive:
            if member.isdir():
                continue
            if not member.isfile() or member.name.startswith("/") or ".." in Path(member.name).parts:
                raise RuntimeError("Unsafe archive member")
            if member.name in actual or (member.name == "manifest.json" and manifest is not None):
                raise RuntimeError("Duplicate archive member")
            with archive.extractfile(member) as f:
                if member.name == "manifest.json":
                    manifest = json.load(f)
                else:
                    actual[member.name] = {"bytes": member.size, "sha256": digest(f)}
    if not isinstance(manifest, dict) or manifest.get("format") != 1 or manifest.get("files") != actual:
        raise RuntimeError("Backup integrity verification failed")
    if not REQUIRED_BUCKETS.issubset(set(manifest.get("buckets", []))):
        raise RuntimeError("Expected storage bucket missing")
    for name in ("roles.sql","schema.sql","data.sql","migration_schema.sql","migration_data.sql","managed_schema_reference.sql"):
        if not actual.get("database/"+name, {}).get("bytes"):
            raise RuntimeError("Database dump missing or empty")
    return manifest

def private_dir(raw):
    p = Path(raw).expanduser().resolve(strict=True)
    if not p.is_dir() or p.stat().st_mode & 0o077:
        raise RuntimeError("Use an existing private directory (chmod 700)")
    if any((parent / ".git").exists() for parent in (p, *p.parents)):
        raise RuntimeError("Never store backups inside a Git working tree")
    return p

def backup(args):
    output = private_dir(args.output_dir)
    work = private_dir(args.work_dir)
    db = os.environ.get("PELAK_BACKUP_DB_URL")
    if not db or not args.remote or not re.fullmatch(r"[A-Za-z0-9_-]+", args.remote):
        raise RuntimeError("Configure database connection and a local rclone S3 remote")
    if not args.recipient.startswith("age1"):
        raise RuntimeError("Use an age public recipient; keep the private identity offline")
    for command in ("supabase","rclone","pg_dump","age"):
        if not shutil.which(command):
            raise RuntimeError(f"Missing dependency: {command}")
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    final = output / f"pelak-{stamp}.tar.gz.age"
    if final.exists():
        raise RuntimeError("Backup filename already exists")
    with tempfile.TemporaryDirectory(prefix="pelak-backup-",dir=work) as temporary:
        temp = Path(temporary)
        root = temp / "payload"
        database = root / "database"
        database.mkdir(parents=True)
        started = datetime.now(timezone.utc).isoformat()
        dumps = {
            "roles.sql": ["--role-only"],
            "schema.sql": [],
            "data.sql": ["--data-only","--use-copy","-x","storage.buckets_vectors","-x","storage.vector_indexes"],
            "migration_schema.sql": ["--schema","supabase_migrations"],
            "migration_data.sql": ["--schema","supabase_migrations","--data-only","--use-copy"],
        }
        for name,flags in dumps.items():
            run(["supabase","db","dump","--db-url",db,"-f",str(database/name),*flags])
        # Reference only: custom Auth/Storage grants, triggers and policies need review before restore.
        run(["pg_dump","--dbname",db,"--schema-only","--schema=auth","--schema=storage",
             "--file",str(database/"managed_schema_reference.sql")])
        buckets = sorted(set(run(["rclone","lsf",args.remote+":","--dirs-only"],capture=True).splitlines()))
        buckets = [b.rstrip("/") for b in buckets]
        if not REQUIRED_BUCKETS.issubset(set(buckets)) or any(not re.fullmatch(r"[A-Za-z0-9._-]+",b) or b in (".","..") for b in buckets):
            raise RuntimeError("Bucket discovery incomplete or invalid")
        for bucket in buckets:
            target = root/"storage"/bucket
            target.mkdir(parents=True,exist_ok=True)
            source = args.remote+":"+bucket
            run(["rclone","copy",source,str(target),"--transfers","4","--checkers","4"])
            run(["rclone","check",source,str(target),"--download","--checkers","4"])
        manifest = {"format":1,"started_utc":started,"completed_utc":datetime.now(timezone.utc).isoformat(),
                    "buckets":buckets,"files":inventory(root)}
        (root/"manifest.json").write_text(json.dumps(manifest,sort_keys=True),encoding="utf-8")
        archive = temp/"payload.tar.gz"
        with tarfile.open(archive,"w:gz") as tar:
            for child in sorted(root.iterdir()):
                tar.add(child,arcname=child.name)
        verify_archive(archive)
        # Write partial ciphertext on the same filesystem as its destination.
        with tempfile.NamedTemporaryFile(prefix=".pelak-",suffix=".partial",dir=output,delete=False) as handle:
            partial = Path(handle.name)
        try:
            run(["age","-r",args.recipient,"-o",str(partial),str(archive)])
            if partial.stat().st_size <= 0:
                raise RuntimeError("Empty encrypted backup")
            # No overwrite, even if another run used the same timestamp.
            os.link(partial,final)
        finally:
            partial.unlink(missing_ok=True)
    print("Encrypted backup created; independent decrypt/restore verification still required.")

def verify(args):
    work = private_dir(args.work_dir)
    with tempfile.TemporaryDirectory(prefix="pelak-verify-",dir=work) as temporary:
        archive = Path(temporary)/"payload.tar.gz"
        run(["age","-d","-i",args.identity,"-o",str(archive),str(Path(args.archive).resolve(strict=True))])
        manifest = verify_archive(archive)
    print(f"Verified decrypted archive: {len(manifest['files'])} files. Database restore test still required.")

def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action",required=True)
    b = sub.add_parser("backup")
    b.add_argument("--output-dir",required=True)
    b.add_argument("--work-dir",required=True)
    b.add_argument("--recipient",required=True)
    b.add_argument("--remote",required=True)
    v = sub.add_parser("verify")
    v.add_argument("--work-dir",required=True)
    v.add_argument("--archive",required=True)
    v.add_argument("--identity",required=True)
    args = parser.parse_args()
    try:
        (backup if args.action=="backup" else verify)(args)
    except Exception as exc:
        # Only known, deliberately sanitized errors are printed.
        print(str(exc) if isinstance(exc,RuntimeError) else "Backup operation failed; inspect local setup securely.")
        return 1
    return 0

if __name__=="__main__":
    raise SystemExit(main())
