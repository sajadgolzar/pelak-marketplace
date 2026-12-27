# Pelak Telegram approved publisher
This isolated operations branch must never be merged into main or used for deployment.
The workflow is triggered only by a new request manifest committed to this branch.
Every future publication requires the owner's approval for the specific content.
Add exactly one new immutable JSON request and (for media) its exact media file,
atomically in one commit; do not amend, force-push, or rerun a publication.
Use a lower-case unique ID matching the manifest filename, an ISO UTC expiry
within two hours, kind text/video/photo, caption, and for media a path under
ops/telegram-publisher/media/ and SHA-256. The bot token remains in repository
secrets, the account and channel are fixed and independently verified before send.
On uncertainty, check the channel before creating any new request. Media and
request manifests are public in this repository; never put private files or
credentials here. Daily price/news workflows remain unchanged.
