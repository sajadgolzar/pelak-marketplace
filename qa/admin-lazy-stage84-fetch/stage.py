#!/usr/bin/env python3
"""Private W staging for reviewed admin lazy-load source only. Never deploys or changes DB/config/credentials."""
import argparse
import bisect
import copy
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import tempfile
import urllib.parse
from pathlib import Path, PurePosixPath

H = lambda b: hashlib.sha256(b).hexdigest()
SOURCE = Path(__file__).resolve().parent
REPO = 'sajadgolzar/pelak-marketplace'
BASE = 'b1fb3a4549efbccb3400356369273b6ff66664a3'
HEAD = 'f48f684facf2ae9a8ff9c17c993a31bc9e370be9'
MERGED = '38c6c4931d9ed1b7ee04db753a7cb6973395c73d'
TREE = '6cda3c051f064e8ccc7bae5b7ddd8ed688779d33'
INDEX = 'index.html'
CORE = 'pelak-admin-review-core.js'
MODE_REFERENCE = 'pelak-owner-health.js'  # existing same-origin lazy public script
PATHS = {INDEX, CORE}
AUTH_OLD = b'if(publicRows.length)renderPublic();}\n// 5.26:'
AUTH_NEW = b'if(publicRows.length)renderPublic();window.pelakMaybeLoadAdmin?.();}\n// 5.26:'
ADMIN_OLD = b'<script>\n/* PELAK admin extension. Authorization MUST be enforced by database RPCs. */'
ADMIN_NEW = b'<script id="pelak-admin-review-lazy-entry">'
TOKEN = re.compile(rb'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|sb_publishable_[A-Za-z0-9_-]+')
FIELDS = {'path', 'sha256', 'bytes'}


def ck(ok, msg):
    if not ok:
        raise ValueError(msg)


def hexsha(s, n=64):
    return isinstance(s, str) and len(s) == n and all(c in '0123456789abcdef' for c in s)


def file(root, rel):
    q = PurePosixPath(rel)
    ck(isinstance(rel, str) and not q.is_absolute() and q.parts and not ({'.', '..'} & set(q.parts)) and str(q) == rel and '\\' not in rel, 'invalid path')
    p = root
    for part in q.parts:
        p = p / part
        ck(not p.is_symlink(), 'symlink rejected ' + rel)
    ck(p.is_file(), 'missing ' + rel)
    return p


def fetch(url, dest, maxbytes=3000000):
    cmd = ['curl', '-q', '--fail', '--silent', '--show-error', '--connect-timeout', '10', '--max-time', '40', '--retry', '2', '--retry-delay', '1', '--retry-max-time', '85', '--proto', '=https', '--tlsv1.2', '--compressed', '--header', 'User-Agent: PELAK-public-source-stage', '--max-filesize', str(maxbytes), '--output', str(dest), '--write-out', '%{http_code}', url]
    rc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    ck(rc.returncode == 0 and rc.stdout.strip() == '200' and dest.is_file() and dest.stat().st_size <= maxbytes, 'Public source unavailable; stop')


def ancestry(base, head, tmp):
    dest = tmp / 'compare.json'
    fetch(f'https://api.github.com/repos/{REPO}/compare/{base}...{head}?per_page=1', dest, 4000000)
    j = json.loads(dest.read_bytes())
    ck(j.get('status') in ('ahead', 'identical') and j.get('behind_by') == 0 and j.get('base_commit', {}).get('sha') == base and j.get('merge_base_commit', {}).get('sha') == base, 'Merged commit not in current main ancestry; stop')


def verified_sources(meta, merged, tmp):
    ck(merged == MERGED, 'Only the reviewed exact merge is allowed')
    # Squash merges need not retain the PR HEAD as an ancestor. Equality of both
    # exact commit trees, and merged ancestry from main, is the intended gate.
    ancestry(merged, 'main', tmp)
    for ref, label in [(HEAD, 'reviewed'), (merged, 'merged')]:
        dest = tmp / (label + '.json')
        fetch(f'https://api.github.com/repos/{REPO}/git/commits/{ref}', dest, 4000000)
        j = json.loads(dest.read_bytes())
        ck(j.get('sha') == ref and j.get('tree', {}).get('sha') == TREE, 'Reviewed/merged tree mismatch')
        ck(BASE in [p.get('sha') for p in j.get('parents', [])], 'Reviewed source base mismatch')
    for path, refs in [(INDEX, [('old', BASE), ('new', merged)]), (CORE, [('new', merged)])]:
        for label, ref in refs:
            dest = tmp / label / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            fetch(f'https://raw.githubusercontent.com/{REPO}/{ref}/' + urllib.parse.quote(path, safe='/'), dest)
            ck(H(file(tmp / label, path).read_bytes()) == meta[path][label], 'Public source hash mismatch ' + path)
    return (file(tmp / 'old', INDEX).read_bytes(), file(tmp / 'new', INDEX).read_bytes(), file(tmp / 'new', CORE).read_bytes())


def verify(w, sha):
    ck(hexsha(sha), 'Exact manifest SHA-256 required')
    ck(w.is_dir() and not w.is_symlink() and (w/'served').is_dir() and not (w/'served').is_symlink(), 'invalid W')
    raw = file(w, 'manifest.json').read_bytes()
    ck(H(raw) == sha, 'manifest mismatch')
    m = json.loads(raw)
    ck(isinstance(m, list) and m, 'bad manifest')
    d = {}
    for e in m:
        ck(isinstance(e, dict) and set(e) == FIELDS, 'Unknown manifest metadata; stop rather than infer new-asset headers')
        p = e['path']
        ck(isinstance(p, str) and p.startswith('/') and p not in d and hexsha(e['sha256']) and type(e['bytes']) is int and e['bytes'] >= 0, 'bad manifest entry')
        b = file(w/'served', p[1:]).read_bytes()
        ck(H(b) == e['sha256'] and len(b) == e['bytes'], 'asset mismatch ' + p)
        d[p] = e
    # No hidden or unmanifested served files may be silently carried or shadow
    # the newly reviewed asset. Only the exact public manifest is staged.
    observed = set()
    for p in (w/'served').rglob('*'):
        ck(not p.is_symlink() and (p.is_dir() or p.is_file()), 'Nonregular served path rejected')
        if p.is_file():
            observed.add('/' + p.relative_to(w/'served').as_posix())
    ck(observed == set(d), 'Served tree differs from manifest; stop')
    return raw, m, d


def script_block(b, marker):
    ck(b.count(marker) == 1, 'Expected one source admin block')
    a = b.index(marker)
    z = b.index(b'</script>', a) + len(b'</script>')
    return b[a:z]


def replace_exact(b, old, new):
    ck(b.count(old) == 1 and b.count(new) == 0, 'Unexpected pre/post patch anchor; stop')
    return b.replace(old, new, 1)


def reviewed_transform(old, new, core, live):
    oldblock = script_block(old, ADMIN_OLD)
    newblock = script_block(new, ADMIN_NEW)
    # The new versioned asset must contain only the old reviewed admin script,
    # plus the exact idempotence guard at entry and readiness marker at exit.
    before = oldblock[len(b'<script>\n'):-len(b'</script>')]
    expect = replace_exact(before, b'(function(){\n', b'(function(){\n if(window.pelakAdminReviewCoreReady)return;\n')
    expect = replace_exact(expect, b'})();\n', b' window.pelakAdminReviewCoreReady=true;\n})();\n')
    ck(core == expect and not TOKEN.search(core), 'New core is not exact reviewed non-key source')
    def apply(b):
        return replace_exact(replace_exact(b, AUTH_OLD, AUTH_NEW), oldblock, newblock)
    ck(apply(old) == new, 'Unexpected source delta; stop')
    candidate = apply(live)
    # Exact inverse proves all unrelated HTML/runtime bytes unchanged, including
    # any key substitutions. Token equality is an additional guard; never log tokens.
    rev = replace_exact(replace_exact(candidate, newblock, oldblock), AUTH_NEW, AUTH_OLD)
    ck(rev == live, 'Unexpected runtime HTML delta')
    ck(TOKEN.findall(live) == TOKEN.findall(candidate), 'Runtime token bytes changed')
    return candidate


def plan(w, m, d, old, new, core):
    ck('/' + INDEX in d and '/' + MODE_REFERENCE in d and '/' + CORE not in d and not (w/'served'/CORE).exists() and not (w/'served'/CORE).is_symlink(), 'Expected active index, existing lazy script reference and absent new asset')
    ref_mode = stat.S_IMODE(file(w/'served', MODE_REFERENCE).stat().st_mode)
    ck(ref_mode & 0o400 and not (ref_mode & 0o7133), 'Unsafe reference public script mode; stop')
    live = file(w/'served', INDEX).read_bytes()
    candidate = reviewed_transform(old, new, core, live)
    nm = copy.deepcopy(m)
    nd = {e['path']: e for e in nm}
    nd['/' + INDEX].update(sha256=H(candidate), bytes=len(candidate))
    entry = {'path': '/' + CORE, 'sha256': H(core), 'bytes': len(core)}
    # Preserve existing entry order; if the old manifest was sorted, insert in
    # sorted position so the candidate remains sorted and deterministic.
    oldpaths = [e['path'] for e in m]
    if oldpaths == sorted(oldpaths):
        nm.insert(bisect.bisect_left(oldpaths, entry['path']), entry)
    else:
        nm.append(entry)
    ck([e['path'] for e in nm if e['path'] != entry['path']] == oldpaths, 'Existing path order changed')
    final = {e['path']: e for e in nm}
    ck(set(final) == set(d) | {entry['path']} and len(nm) == len(m) + 1, 'Unexpected manifest addition/removal')
    for p in d:
        if p != '/' + INDEX:
            ck(final[p] == d[p], 'Unrelated asset metadata changed ' + p)
    return json.dumps(nm, ensure_ascii=False, separators=(',', ':')).encode(), live, candidate


def safe_output(a, output):
    ck(not output.exists() and not output.is_symlink() and output.parent.is_dir() and not output.parent.is_symlink(), 'Unsafe output')
    x, y = a.resolve(), output.resolve()
    ck(x != y and x not in y.parents and y not in x.parents, 'Output and input must be disjoint')


def stage(a, raw, m, d, old, new, core):
    nr, live, candidate = plan(a.input, m, d, old, new, core)
    if a.output:
        safe_output(a.input, a.output)
        with tempfile.TemporaryDirectory(prefix='.pelak-admin-lazy-private-', dir=a.output.parent) as tmp:
            q = Path(tmp)/'candidate'
            shutil.copytree(a.input, q, symlinks=True)
            # Detect any concurrent input change after planning, before touching the copy.
            verify(q, H(raw))
            file(q/'served', INDEX).write_bytes(candidate)
            with open(q/'served'/CORE, 'xb') as f:
                f.write(core)
            # Match the comparable lazy public script's mode and ownership in
            # the copied candidate, instead of leaving a root-only umask file.
            ref = file(q/'served', MODE_REFERENCE).stat()
            fresh = file(q/'served', CORE)
            actual = fresh.stat()
            if (actual.st_uid, actual.st_gid) != (ref.st_uid, ref.st_gid):
                os.chown(fresh, ref.st_uid, ref.st_gid)
            os.chmod(fresh, stat.S_IMODE(ref.st_mode))
            actual = fresh.stat()
            ck((actual.st_uid, actual.st_gid, stat.S_IMODE(actual.st_mode)) == (ref.st_uid, ref.st_gid, stat.S_IMODE(ref.st_mode)), 'New asset file metadata differs from existing lazy public script')
            file(q, 'manifest.json').write_bytes(nr)
            _, _, nd = verify(q, H(nr))
            for p in d:
                if p != '/' + INDEX:
                    ck(nd[p] == d[p], 'Unexpected copied asset change')
            ck(not a.output.exists() and not a.output.is_symlink(), 'Output appeared during staging')
            os.rename(q, a.output)
    print(json.dumps({'status': 'PRIVATE_STAGE_ONLY' if a.output else 'DRY_RUN_ONLY', 'reviewed_head': HEAD, 'merged_commit_verified': MERGED, 'merged_tree_verified': TREE, 'old_manifest_sha256': H(raw), 'new_manifest_sha256': H(nr), 'old_assets': len(m), 'assets': len(m) + 1, 'changed_count': 2, 'runtime_existing_tokens_unchanged': True, 'changes': [{'path': INDEX, 'old_sha256': H(live), 'new_sha256': H(candidate), 'bytes': len(candidate)}, {'path': CORE, 'old_sha256': None, 'new_sha256': H(core), 'bytes': len(core)}]}, ensure_ascii=False, indent=2))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--input', required=True, type=Path)
    p.add_argument('--manifest-sha256', required=True)
    p.add_argument('--source-metadata-sha256', required=True)
    p.add_argument('--merged-commit', required=True)
    p.add_argument('--confirm-merged-tree-reviewed', required=True, choices=['YES'])
    p.add_argument('--output', type=Path)
    a = p.parse_args()
    os.umask(0o077)
    ck(a.merged_commit == MERGED, 'Exact merged commit required')
    meta_raw = file(SOURCE, 'meta.json').read_bytes()
    ck(hexsha(a.source_metadata_sha256) and H(meta_raw) == a.source_metadata_sha256, 'source manifest mismatch')
    meta = json.loads(meta_raw)
    ck(set(meta) == PATHS and all(set(e) == {'old','new'} and hexsha(e['new']) for e in meta.values()) and hexsha(meta[INDEX]['old']) and meta[CORE]['old'] is None, 'source path mismatch')
    raw, m, d = verify(a.input, a.manifest_sha256)
    if a.output:
        safe_output(a.input, a.output)
    with tempfile.TemporaryDirectory(prefix='pelak-source-private-') as tmp:
        old, new, core = verified_sources(meta, a.merged_commit, Path(tmp))
        stage(a, raw, m, d, old, new, core)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError, TypeError) as e:
        raise SystemExit(str(e))
