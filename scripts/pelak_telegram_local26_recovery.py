"""One owner-confirmed missing post, never re-send an uncertain recovery."""
from datetime import datetime
import base64
import os
from pathlib import Path
import tempfile
import time
import re
from pelak_telegram_prices import (
    TEHRAN, GROUPS, CHANNEL, BOT, SECRET_RE, build_pdf, get_state,
    load_prices, persist, telegram, KnownRejection,
)
DAY = '2026-12-17'
LOCAL, IMPORTS, RECOVERY = (f'{DAY}:{k}' for k in ('local', 'imports', 'local-recovery'))
repo = Path('publication-state').resolve()
workspace = Path('workspace').resolve()
def state_is_eligible(state):
    return (RECOVERY not in state and state.get(LOCAL, {}).get('status') == 'attempting'
            and state.get(IMPORTS, {}).get('status') == 'sent'
            and isinstance(state.get(IMPORTS, {}).get('message_id'), int))
def preflight(token, method, params):
    # Only read-only validation calls are retried; never retry the send.
    for delay in (0, 3, 10):
        time.sleep(delay)
        try:
            return telegram(token, method, params)
        except RuntimeError:
            if delay == 10:
                raise
def main():
    now = datetime.now(TEHRAN)
    if now.date().isoformat() != DAY:
        raise RuntimeError('Not the intended publication date')
    parsed = load_prices((workspace/'prices/index.html').read_text(encoding='utf-8'), now)
    if parsed is None:
        raise RuntimeError('Current production table not found')
    stamp, groups = parsed
    if stamp.isoformat()[:16] != '2026-12-17T13:31':
        raise RuntimeError('Unexpected source timestamp')
    state = get_state(repo)
    if not state_is_eligible(state):
        print('Already handled or prior state no longer matches. No send.')
        return
    token = os.environ.get('TELEGRAM_BOT_TOKEN', '').strip()
    if not re.fullmatch(SECRET_RE, token):
        raise RuntimeError('Missing Telegram connector credential')
    bot = preflight(token,'getMe',{})
    channel = preflight(token,'getChat',{'chat_id':CHANNEL})
    member = preflight(token,'getChatMember',{'chat_id':CHANNEL,'user_id':bot['id']})
    if (str(bot.get('username','')).lower() != BOT or bot.get('is_bot') is not True or
        str(channel.get('username','')).lower() != CHANNEL[1:] or channel.get('type') != 'channel' or
        member.get('status') != 'administrator' or member.get('can_post_messages') is not True):
        raise RuntimeError('Telegram channel authorization did not match')
    with tempfile.TemporaryDirectory() as work:
        font = base64.b64encode((workspace/'fonts/Vazirmatn-variable.woff2').read_bytes()).decode('ascii')
        pdf, caption, rows = build_pdf(Path(work), GROUPS[0], stamp, groups, font)
        if rows != 220 or datetime.now(TEHRAN).date().isoformat() != DAY:
            raise RuntimeError('Unexpected number of current domestic/assembled rows or date')
        state = get_state(repo)
        if not state_is_eligible(state):
            raise RuntimeError('Publication state changed before send')
        state[RECOVERY] = {'status':'attempting'}
        persist(repo, state)
        result = telegram(token,'sendDocument',{'chat_id':CHANNEL,'caption':caption,'disable_notification':'true'},pdf)
        mid = result.get('message_id')
        if not isinstance(mid,int) or mid <= 0 or result.get('chat',{}).get('id') != channel.get('id'):
            raise RuntimeError('Telegram receipt uncertain; do not resend.')
        state[LOCAL] = {'status':'sent','message_id':mid,'rows':rows}
        state[RECOVERY] = {'status':'sent','message_id':mid,'rows':rows}
        persist(repo,state)
        print(f'Published {rows} rows: https://t.me/{CHANNEL[1:]}/{mid}',flush=True)
if __name__ == '__main__':
    try: main()
    except (RuntimeError, ValueError, KnownRejection) as e:
        raise SystemExit(str(e)) from None
