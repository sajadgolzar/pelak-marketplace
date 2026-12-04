# PELAK disaster recovery (owner-operated, not deployed)
 
The current Supabase organization is Free as verified 2026-12-04. Do not assume that accessible managed daily backups exist. The script makes no changes to production, creates no cloud resources, and uploads nothing to GitHub. It must be run on an owner-controlled trusted Linux/macOS machine or private runner, with Docker, Supabase CLI, PostgreSQL 17 client, rclone, age, Python 3 and sufficient private encrypted disk space. Never commit credentials or any output. Never send DB passwords or S3 keys in chat.

## First backup
1. Create two owner-controlled directories outside all repositories, chmod 700, on encrypted storage. Keep an offline second copy of the resulting ciphertext. Generate an age identity offline (age-keygen); store the private identity separately and use only its public age1 recipient for backup.
2. Get the session-pooler or direct PostgreSQL connection string in Supabase Connect, configured as PELAK_BACKUP_DB_URL in the local process environment. Never print it. Configure a local rclone S3 remote using the Supabase S3 endpoint and region shown in Storage settings; S3 keys are server-side credentials with full storage access. Use an owner-only rclone config. Do not share the keys. Use the exact project, not another remote.
3. At a quiet time, run:
```sh
python3 ops/backup/pelak_backup.py backup --output-dir "$HOME/pelak-backups" --work-dir "$HOME/pelak-work" --remote pelak-s3 --recipient "$PELAK_AGE_RECIPIENT"
python3 ops/backup/pelak_backup.py verify --work-dir "$HOME/pelak-work" --archive /path/to/backup.tar.gz.age --identity /offline/path/to/age-key.txt
```
The script creates roles, schema, data and migration history exports, an Auth/Storage schema reference, downloads and verifies every listed bucket and checks the four known buckets are present. It encrypts the archive and verifies internal SHA-256 manifests. The Auth/Storage reference is not an executable restore script. Dumps and objects are taken sequentially, not one atomic snapshot; use a low-write window, and validate consistency on restoration. Full object copies and download-based verification consume bandwidth and disk; do not schedule this full approach daily at 10,000 images/day without sizing incremental/versioned offsite storage and egress.

## Recovery drill (never on production)
Create a separate authorized target only after checking costs. Follow the Supabase CLI backup/restore guide, restore roles/schema/data in the documented order (with the specified trigger handling), review custom Auth/Storage grants, triggers and policies against the reference, restore migration history and re-upload objects via Storage API/S3. Reconfigure Edge Functions, Auth provider settings, secrets, email/FCM and scheduled jobs separately from trusted configuration; these are not guaranteed covered by the dump. Compare row counts, storage object counts/checksums, verify guest cannot read draft photos, test new sign-in, draft submission, publication, admin access and rollback before any DNS/application switch. Do not use the production restore button as a test.

Targets proposed, not measured: RPO <=24h, RTO <=4h; first encrypted backup and isolated restore drill are required before claiming readiness. For growth, move to incremental/versioned backups and monitoring; choose retention (proposed 7 daily, 4 weekly, 3 monthly) after privacy, capacity and cost review. Do not auto-delete anything yet. Record last successful backup and verified restore date, not just job execution.
 
Official references:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/docs/guides/storage/s3/authentication
