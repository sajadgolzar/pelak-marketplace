"""One-request-per-commit publisher. The bot credential never leaves the runner."""
from __future__ import annotations
import datetime as dt, hashlib, json, os, re, subprocess, sys
from pathlib import Path
from urllib.request import Request, urlopen
import uuid

ROOT = Path(__file__).resolve().parents[2]
PREFIX = 'ops/telegram-publisher/'
REQUESTS = PREFIX + 'requests/'
MEDIA = PREFIX + 'media/'
CHANNEL = '@pelakauto'
BOT_NAME = 'pelakautonewsbot'
UTC = dt.timezone.utc

def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True).strip()

def select_request(event, head):
    if event.get('deleted') or event.get('forced') or event.get('ref') != 'refs/heads/ops/telegram-publisher':
        raise ValueError('Not an ordinary push to the publisher branch')
    if event.get('after') != head:
        raise ValueError('Event commit does not match checked-out commit')
    parent = git('rev-parse', head+'^')
    if not event.get('created') and event.get('before') != parent:
        raise ValueError('Exactly one new request commit is required')
    diff = git('diff','--name-status','--no-renames',parent,head)
    added = []
    for line in diff.splitlines():
        status,path = line.split('\t',1)
        if path.startswith(REQUESTS):
            if status != 'A':
                raise ValueError('Requests are append-only')
            if not re.fullmatch(r'ops/telegram-publisher/requests/[a-z0-9][a-z0-9-]{0,80}\.json',path):
                raise ValueError('Invalid request filename')
            added.append(path)
    if len(added) != 1:
        raise ValueError('Exactly one new request must be added')
    return ROOT/added[0]

def validate(path, now=None):
    now = now or dt.datetime.now(UTC)
    doc = json.loads(path.read_text(encoding='utf-8'))
    allowed = {'id','expires_at','kind','caption','media_path','sha256'}
    if set(doc)-allowed or doc.get('id') != path.stem:
        raise ValueError('Invalid request fields or identifier')
    expiry=dt.datetime.fromisoformat(doc['expires_at'].replace('Z','+00:00'))
    if expiry.tzinfo is None or not now < expiry <= now+dt.timedelta(hours=2):
        raise ValueError('Request expired or window too large')
    kind=doc['kind']
    caption=doc['caption']
    if kind not in ('text','video','photo') or not isinstance(caption,str) or not caption.strip():
        raise ValueError('Invalid content')
    if len(caption.encode('utf-16-le'))//2 > (4096 if kind=='text' else 1024):
        raise ValueError('Caption too long')
    if kind == 'text':
        if 'media_path' in doc or 'sha256' in doc: raise ValueError('Text has media fields')
        return doc,None
    mp=doc['media_path']
    suffixes=('.mp4',) if kind=='video' else ('.jpg','.jpeg','.png')
    if not re.fullmatch(r'ops/telegram-publisher/media/[a-zA-Z0-9][a-zA-Z0-9_.-]{0,120}', mp) or not mp.lower().endswith(suffixes):
        raise ValueError('Media is not an allowed repository file')
    f=ROOT/mp
    if not f.is_file() or f.is_symlink() or f.resolve().parent!=(ROOT/MEDIA).resolve():
        raise ValueError('Media not found')
    size=f.stat().st_size
    maxsize=50_000_000 if kind=='video' else 10_000_000
    if not 0<size<=maxsize: raise ValueError('Invalid media size')
    if hashlib.sha256(f.read_bytes()).hexdigest()!=doc['sha256']:
        raise ValueError('Media checksum mismatch')
    return doc,f

def telegram(token,method,payload=None,file=None):
    if file is None:
        data=json.dumps(payload,ensure_ascii=False).encode()
        content_type='application/json'
    else:
        field,path=file
        boundary=uuid.uuid4().hex; parts=[]
        for key,value in payload.items():
            parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode())
        mime={'video':'video/mp4','photo':'image/png' if path.suffix=='.png' else 'image/jpeg'}[field]
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{field}"; filename="{path.name}"\r\nContent-Type: {mime}\r\n\r\n'.encode()+path.read_bytes()+b'\r\n')
        parts.append(f'--{boundary}--\r\n'.encode())
        data=b''.join(parts); content_type='multipart/form-data; boundary='+boundary
    req=Request('https://api.telegram.org/bot'+token+'/'+method,data=data,headers={'Content-Type':content_type})
    try:
        with urlopen(req,timeout=80) as r: body=json.load(r)
    except Exception as e:
        # Never disclose request URLs, response bodies, or the token.
        raise RuntimeError(f'{method}: unconfirmed ({type(e).__name__} {getattr(e,"code","")}); inspect channel before any retry') from None
    if not body.get('ok'): raise RuntimeError(method+': not confirmed; inspect channel')
    return body['result']

def publish(doc,file,token):
    if not token: raise ValueError('Configured bot credential unavailable')
    bot=telegram(token,'getMe',{})
    if not bot.get('is_bot') or bot.get('username','').lower()!=BOT_NAME:
        raise ValueError('Bot identity mismatch')
    chat=telegram(token,'getChat',{'chat_id':CHANNEL})
    if chat.get('username','').lower()!=CHANNEL[1:] or chat.get('type')!='channel':
        raise ValueError('Channel identity mismatch')
    member=telegram(token,'getChatMember',{'chat_id':chat['id'],'user_id':bot['id']})
    if member.get('status')!='creator' and not (member.get('status')=='administrator' and member.get('can_post_messages')):
        raise ValueError('Bot cannot post in this channel')
    kind=doc['kind']
    if kind=='text':
        result=telegram(token,'sendMessage',{'chat_id':chat['id'],'text':doc['caption']})
    else:
        params={'chat_id':chat['id'],'caption':doc['caption']}
        if kind=='video': params['supports_streaming']='true'
        result=telegram(token,'sendVideo' if kind=='video' else 'sendPhoto',params,(kind,file))
    if result.get('chat',{}).get('id')!=chat['id'] or not isinstance(result.get('message_id'),int):
        raise RuntimeError('Send result not confirmed; inspect channel before retrying')
    print(f"Published {doc['id']}: https://t.me/{CHANNEL[1:]}/{result['message_id']}")

def main():
    if os.environ.get('GITHUB_REPOSITORY')!='sajadgolzar/pelak-marketplace' or os.environ.get('GITHUB_RUN_ATTEMPT')!='1':
        raise ValueError('Unexpected repository or run attempt')
    event=json.loads(Path(os.environ['GITHUB_EVENT_PATH']).read_text())
    path=select_request(event,os.environ['GITHUB_SHA'])
    doc,file=validate(path)
    if '--validate-only' in sys.argv:
        print('Validated request',doc['id'],doc['kind'])
    else:
        publish(doc,file,os.environ.get('BOT_TOKEN',''))

if __name__=='__main__':
    try: main()
    except Exception as e:
        print(f'Publication stopped: {type(e).__name__}: {e}',file=sys.stderr)
        sys.exit(1)
