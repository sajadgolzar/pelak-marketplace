# Generic renewal hook installation (source-only, not a production timer)

This implementation requires **root-local host configuration and three independently reviewed host-specific command families**, a real active-generation bootstrap and a native dry-run. The code itself is not a completed deployment. Do not enable a timer until actual privately rehearsed candidate stack and transaction verification succeed. Use the same existing publication lock; configure inherited environment only with private configuration file paths. Never use secrets in argv, output or repository. `--check-only` on the coordinator captures and verifies active generation, never launches a candidate or modifies production. The adapter now requires `verify_public_api`, executed after the API-only switch and before changing W/K, to prove both keys through real public ingress.

## Local private configuration

`PELAK_RENEWAL_HOOK_CONFIG` must point to a root-owned 0600 JSON file; the values below are deliberately placeholders. `python` and `systemctl` and command executables must be resolved, root-owned regular executables (not symlinks). The source W/S pointer is a reviewed Python assignment file; the adapter supports a `Path('/absolute/path')` or string literal. The source digest is computed from all source-tree paths, bytes and internal link targets. W manifest is verified for all served assets, and token-only staging rejects undeclared served files, symlinks, unsupported special files and old/new public key copies outside the known served tree. Native service paths/configuration are intentionally not encoded.

```
{
  "registry_dir": "/private/registry",
  "runtime_registry_dir": "/private/runtime-registry",
  "generations_dir": "/private/generations",
  "runtime_root": "/run/renewals",
  "pointer_file": "/private/display-pointer.py",
  "web_variable": "W", "source_variable": "S",
  "api_link": "/private/api.sock", "key_file": "/private/anon.jwt",
  "hosts": ["example.ir", "example.com"],
  "python": "/resolved/python3", "systemctl": "/resolved/systemctl",
  "display_unit": "example-display.service",
  "gate_launchers_dir": "/private/gate-module-dir", "gate_gid": 12345,
  "max_registered_generations": 4,
  "socket_owners": {
    "normal_public":{"uid":0,"gid":12345,"mode":432},
    "normal_internal":{"uid":0,"gid":12345,"mode":432},
    "front_public":{"uid":0,"gid":12345,"mode":432},
    "front_upload":{"uid":0,"gid":12345,"mode":432},
    "metrics":{"uid":12345,"gid":12345,"mode":432}
  },
  "helpers": {
    "overlap":{"path":"/private/stage-anon-overlap.py","sha256":"ACTUAL_REVIEWED_64_HEX"},
    "gate":{"path":"/private/stage-gate-sockets.py","sha256":"ACTUAL_REVIEWED_64_HEX"}
  },
  "commands": {
    "signer":["/private/sign-anon"],
    "gateway_start":["/private/gateway-start"],
    "gateway_health":["/private/gateway-health"],
    "private_probe":["/private/private-proof"]
  },
  "paths": {
    "listing":"/rest/v1/listings?select=id&listing_status=eq.published&limit=1",
    "category":"/rest/v1/EXACT_EXISTING_CATEGORY?select=id&limit=1",
    "auth":"/auth/v1/settings", "admin_auth":"/auth/v1/admin/users",
    "metrics_batch":"/rest/v1/rpc/EXACT_EXISTING_EMPTY_BATCH",
    "metrics_denials":["/rest/v1/rpc/EXACT_EXISTING_ADMIN_REPORT","/rest/v1/rpc/EXACT_EXISTING_OWNER_REPORT"],
    "sources":{"example.ir":"web_ir","example.com":"web_com"}
  }
}
```
`mode` is decimal 432 (octal 0660). Verify owners/roles on actual existing sockets; do not assume UID/GID values. `gate_launchers_dir` must be the exact existing gate launcher parent: the clone stays beside its existing import/marker dependencies, given 0640 root/gate group. The module directory itself must have suitable nonroot execute permissions and no group/world write. Runtime generation paths must be short enough for Unix sockets (<104 bytes); persistent private generations remain protected. Explicit cap on registry entries intentionally fails closed instead of silently accumulating resources indefinitely. Retirement of old stacks after expiry is a separate controlled procedure with pointer/overlap verification, not performed here.

## Initial bootstrap

Register the current live generation in existing adapter registry using exact current public anon backup, normal/front config and gate launcher's SHA and previous JWT's decoded exp. Registry and separate runtime registry entries are `<generation>.json` files root-only 0600, directories root-only 0700. Current runtime entries have this shape:

```
{"generation":"boot-gen","normal_container":"actual-normal","front_container":"actual-front","gate_unit":"actual-gate.service","sockets":{
 "normal_public":{"host":"/run/current/normal/public.sock","normal":"/normal/public.sock","front":"/normal/public.sock"},
 "normal_internal":{"host":"/run/current/normal/internal.sock","normal":"/normal/internal.sock","front":null},
 "front_public":{"host":"/run/current/front/public.sock","normal":null,"front":"/front/public.sock"},
 "front_upload":{"host":"/run/current/front/upload.sock","normal":null,"front":"/front/upload.sock"},
 "metrics":{"host":"/run/current/metrics/gate.sock","normal":"/metrics/gate.sock","front":"/metrics/gate.sock"}
}}
```
The actual pipe values must be taken from the exact loaded Envoy configs; null means not referenced in that particular config. Distinct roles mapping to the same container path parent must have corresponding same host-parent group. The new runtime preserves old host parent groups, creates unique socket names and dynamically maps every reviewed pipe value; old listeners must not collide. Only recognized role name `normal_internal` feeds the gate launcher; confirm against actual old literal.

## Local executable contracts

These four executables must be explicitly configured and independently verified on the private server. The hook runner supplies private file **paths** only, never raw keys.

- `signer OUT_PATH`: creates a fresh root-owned 0600 file at a nonexistent path containing only an anon JWT, correct issuer/audience/role, exp later than the old exp. The signing secret remains local, never stdout/args; use existing authorized signer. A failure must not touch live K/configs.
- `gateway_start GENERATION_JSON RUNTIME_JSON`: creates only the listed, unique side-by-side socket directories and starts exact pinned native normal/front containers and private gate unit using configured current equivalent hardened launch settings. It must set actual ownership/modes, mount the exact newly staged configs read-only, and preserve current network/CPU/RAM/PIDs/no-new-privileges restrictions. Do not stop, restart or rewrite any old or production unit. Never mount root-private directories for the service's unrelated access. Candidate output paths are predetermined by descriptor; outputs must not include secret values. Any partial failure retains candidates for inspection.
- `gateway_health GENERATION_JSON RUNTIME_JSON`: read-only verifies actual native process config file hashes/mounts, running state, configured sandbox limits, gate main process, exact sockets and source config identity. Return `{"ok":true,"checks":["config_hashes_loaded","gate_healthy","normal_healthy","front_healthy"]}` only after those checks. Generic caller also validates config/launcher hashes and socket file mode/UID/GID and registry link. This must not be a static marker emitter.
- `private_probe JOURNAL TXN OLD_GENERATION_JSON NEW_GENERATION_JSON NEW_RUNTIME_JSON`: reads local keys, tests both private gateway keys via exact service UID/GID, read-only listing/category/auth, empty metrics batch accepted 0, privileged alias denial, anon upload denial; additionally run actual isolated synthetic native slow authenticated-upload and normal timeout proof on pinned image/config shape. Never write a customer row or fake view. Return `{"ok":true,"checks":["old_public_listings","new_public_listings","old_category_listings","new_category_listings","old_auth","new_auth","old_metrics_empty","new_metrics_empty","metrics_alias_denied","anon_upload_denied","authenticated_upload_timeout","normal_timeout"]}`. The generic wrapper verifies precise token delta, expiry, source unchanged, old stack live independently. If the real private probe cannot be completed, **return nonzero**; a synthetic source-only result is not enough.

Adapter config adds hook command `["/root-owned/renewal_local_hooks.py","verify_public_api"]`, plus each of the other hook names similarly. Use executable shebang or wrapper importing `PELAK_RENEWAL_HOOK_CONFIG` from local root-only service config. For the pre-web API gate, the new adapter requires both previous and candidate keys to return public HTTP 200 for listing/category/auth on both domains and expected privilege denials. Only then does it allow W/key change. If API-only verification fails while old W/K is unchanged, the coordinator rolls back the API immediately (adapter verifies exact old W/K first), without trying to verify through the rejected candidate or restarting display; exact dangling candidate symlinks can be reverted to the verified old socket. A dead candidate is retained as immutable artifacts rather than falsely reported as healthy. Later failures restore W/K and verify the old display before reverting API. Raw key never printed. Public final proof verifies exact homepage bytes, both keys while overlap valid, empty metrics no-op and scope denials. `restart_display` only restarts named active display unit. Rollback verification preserves exact prior W/K/API link and both domain read checks.

## Tests and prerequisites

`python3 test_renewal_local_hooks.py` exercises synthetic token-only staging, consistent metadata tampering, unlisted served file rejection, dynamic mount grouping, source pointer and hash. `python3 test-renewal-adapter.py` exercises symlink and Python pointer, check-only, verified rollback if private probe, dual-key public API (including missing candidate socket) or final public check fail. These are source-only, not a claim of live native renewal. Run actual host `--check-only` after bootstrap, expect `NOT_DUE` and matching active manifest/expiry. For a real rehearsal use a separate, synthetic fixture with no production listeners/pointers/data; use actual pinned binaries/settings and private socket proof. Only after successful native check and staged candidate proof may a reviewed timer trigger the coordinator at least 4h before expiry with a 30min rollback floor. If not ready, keep retired timer paused and schedule a read-only expiry guard alert at T-4h/T-1h.
