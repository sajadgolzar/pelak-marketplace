#!/usr/bin/env python3
"""Private W staging for reviewed owner edit source only. Never deploys or changes DB/config/credentials."""
import argparse
import difflib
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
BASE = '38c6c4931d9ed1b7ee04db753a7cb6973395c73d'
HEAD = 'b68d1535c7d0cb13e967c740ff10ea7a3d036861'
TREE = '8988e522074b3bb52307c104b274df5c5ba3b5cf'
INDEX = 'index.html'
BUNDLES = ('pelak-category-home.js', 'pelak-category-live.js')
PATHS = {INDEX, *BUNDLES}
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
    ck(hexsha(merged, 40), 'Exact merged commit required')
    # Squash merges need not retain the PR HEAD as an ancestor. Equality of both
    # exact commit trees, and merged ancestry from main, is the intended gate.
    ancestry(merged, 'main', tmp)
    for ref, label in [(HEAD, 'reviewed'), (merged, 'merged')]:
        dest = tmp / (label + '.json')
        fetch(f'https://api.github.com/repos/{REPO}/git/commits/{ref}', dest, 4000000)
        j = json.loads(dest.read_bytes())
        ck(j.get('sha') == ref and j.get('tree', {}).get('sha') == TREE, 'Reviewed/merged tree mismatch')
        ck(BASE in [p.get('sha') for p in j.get('parents', [])], 'Reviewed source base mismatch')
    for path in sorted(PATHS):
        for label, ref in [('old', BASE), ('new', merged)]:
            dest = tmp / label / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            fetch(f'https://raw.githubusercontent.com/{REPO}/{ref}/' + urllib.parse.quote(path, safe='/'), dest)
            ck(H(file(tmp / label, path).read_bytes()) == meta[path][label], 'Public source hash mismatch ' + path)
    return {path:(file(tmp/'old',path).read_bytes(),file(tmp/'new',path).read_bytes()) for path in PATHS}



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


def replace_exact(b, old, new):
    ck(old and new and old != new and b.count(old)==1 and b.count(new)==0, 'Unexpected pre/post patch anchor; stop')
    ck(TOKEN.findall(old)==TOKEN.findall(new), 'Source token delta; stop')
    return b.replace(old,new,1)


def transform(old,new,live):
    a,b=old.splitlines(keepends=True),new.splitlines(keepends=True)
    groups=list(difflib.SequenceMatcher(a=a,b=b,autojunk=False).get_grouped_opcodes(n=1))
    ck(1<=len(groups)<=20,'Unexpected HTML hunk count')
    hunks=[(b''.join(a[g[0][1]:g[-1][2]]),b''.join(b[g[0][3]:g[-1][4]])) for g in groups]
    def apply(data, hs):
        for x,y in hs:data=replace_exact(data,x,y)
        return data
    ck(apply(old,hunks)==new,'Source delta mismatch')
    candidate=apply(live,hunks)
    ck(apply(candidate,[(y,x) for x,y in reversed(hunks)])==live,'Unexpected runtime HTML delta')
    ck(TOKEN.findall(live)==TOKEN.findall(candidate),'Runtime token bytes changed')
    return candidate


def plan(w,m,d,sources):
    ck(set(sources)==PATHS and all('/'+p in d for p in PATHS),'Required existing assets absent')
    candidates={}
    for path in sorted(PATHS):
        old,new=sources[path]; live=file(w/'served',path).read_bytes()
        if path==INDEX: candidate=transform(old,new,live)
        else:
            ck(live==old,'Existing bundle does not match exact reviewed base '+path)
            candidate=new
        ck(live!=candidate and TOKEN.findall(live)==TOKEN.findall(candidate),'Invalid or token-changing asset delta '+path)
        candidates[path]=(live,candidate)
    nm=copy.deepcopy(m);nd={e['path']:e for e in nm}
    for path,(_,candidate) in candidates.items():nd['/'+path].update(sha256=H(candidate),bytes=len(candidate))
    ck(len(nm)==len(m) and [e['path'] for e in nm]==[e['path'] for e in m],'Manifest paths changed')
    ck({p for p in d if d[p]!=nd[p]}=={'/'+p for p in PATHS},'Unexpected manifest metadata delta')
    return json.dumps(nm,ensure_ascii=False,separators=(',',':')).encode(),candidates


def safe_output(a, output):
    ck(not output.exists() and not output.is_symlink() and output.parent.is_dir() and not output.parent.is_symlink(), 'Unsafe output')
    x, y = a.resolve(), output.resolve()
    ck(x != y and x not in y.parents and y not in x.parents, 'Output and input must be disjoint')


def stage(a,raw,m,d,sources):
    nr,candidates=plan(a.input,m,d,sources)
    if a.output:
        safe_output(a.input,a.output)
        with tempfile.TemporaryDirectory(prefix='.pelak-owner-edit-private-',dir=a.output.parent) as tmp:
            q=Path(tmp)/'candidate';shutil.copytree(a.input,q,symlinks=True)
            verify(q,H(raw))
            for path,(_,candidate) in candidates.items():
                f=file(q/'served',path);before=f.stat();f.write_bytes(candidate);after=f.stat()
                ck((before.st_uid,before.st_gid,stat.S_IMODE(before.st_mode))==(after.st_uid,after.st_gid,stat.S_IMODE(after.st_mode)),'Asset file metadata changed')
            file(q,'manifest.json').write_bytes(nr)
            _,_,nd=verify(q,H(nr))
            for p in d:
                if p[1:] not in PATHS:ck(nd[p]==d[p],'Unexpected copied asset change')
            ck(not a.output.exists() and not a.output.is_symlink(),'Output appeared during staging')
            os.rename(q,a.output)
    print(json.dumps({'status':'PRIVATE_STAGE_ONLY' if a.output else 'DRY_RUN_ONLY','reviewed_head':HEAD,'merged_commit_verified':a.merged_commit,'merged_tree_verified':TREE,'old_manifest_sha256':H(raw),'new_manifest_sha256':H(nr),'old_assets':len(m),'assets':len(m),'changed_count':3,'runtime_existing_tokens_unchanged':True,'changes':[{'path':p,'old_sha256':H(v[0]),'new_sha256':H(v[1]),'bytes':len(v[1])} for p,v in sorted(candidates.items())]},ensure_ascii=False,indent=2))


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--input',required=True,type=Path);p.add_argument('--manifest-sha256',required=True);p.add_argument('--source-metadata-sha256',required=True);p.add_argument('--merged-commit',required=True);p.add_argument('--confirm-merged-tree-reviewed',required=True,choices=['YES']);p.add_argument('--output',type=Path);a=p.parse_args();os.umask(0o077)
    ck(hexsha(a.merged_commit,40),'Exact merged commit required')
    meta_raw=file(SOURCE,'meta.json').read_bytes();ck(hexsha(a.source_metadata_sha256) and H(meta_raw)==a.source_metadata_sha256,'source manifest mismatch');meta=json.loads(meta_raw)
    ck(set(meta)==PATHS and all(set(e)=={'old','new'} and hexsha(e['old']) and hexsha(e['new']) for e in meta.values()),'source path mismatch')
    raw,m,d=verify(a.input,a.manifest_sha256)
    if a.output:safe_output(a.input,a.output)
    with tempfile.TemporaryDirectory(prefix='pelak-source-private-') as tmp:stage(a,raw,m,d,verified_sources(meta,a.merged_commit,Path(tmp)))


if __name__=='__main__':
    try:main()
    except (ValueError,OSError,KeyError,TypeError) as e:raise SystemExit(str(e))
