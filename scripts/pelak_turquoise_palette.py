"""One-time deterministic PELAK brand palette migration; no third-party or semantic red/green colors.
Run against tracked web source (and generated pages); excludes native Android, vendor files and tests.
"""
from pathlib import Path
import colorsys
import re
import subprocess
from collections import Counter

PRIMARY = '#087b91'
SPECIAL = {'10233f': '087b91', '11243d': '0b6174', '172d43': '184e5a',
           '172a43': '184a56', '173451': '145365', '193450': '175466'}
EXCLUDE = {'android', 'android-native', 'vendor', 'staging', 'supabase', 'tests', 'docs', 'price-history-archive', 'downloads'}
EXCLUDE_FILES = {'pelak-brand-logos.css', 'pelak-leaflet-1.9.4.css', 'pelak-leaflet-1.9.4.mjs', 'pelak_turquoise_palette.py', 'pelak-admin-plate-editor.js'}
HEX = re.compile(r'(?<![a-zA-Z0-9_])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6})(?![0-9a-fA-F_])')
RGB = re.compile(r'\b(rgba?\(\s*)(\d{1,3})(\s*,\s*)(\d{1,3})(\s*,\s*)(\d{1,3})(?=\s*[,\)])', re.I)
def luminance(rgb):
    channels = [v / 255 for v in rgb]
    linear = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in channels]
    return sum(v*c for v,c in zip(linear, (.2126, .7152, .0722)))
def contrast(rgb):
    return 1.05 / (luminance(rgb) + .05)
def rgbhex(h):
    return tuple(int(h[i:i+2],16) for i in (0,2,4))
def hexrgb(rgb):
    return ''.join(f'{v:02x}' for v in rgb)
def newcolor(rgb):
    if max(rgb) > 255: return rgb
    key=hexrgb(rgb)
    if key in SPECIAL: return rgbhex(SPECIAL[key])
    h,l,s = colorsys.rgb_to_hls(*(v / 255 for v in rgb))
    # Brand navy/blue only. Do not recolor purple, neutral slate, red, green or logos from OEMs.
    if not (200/360 <= h <= 231/360 and s >= .23 and l <= .64): return rgb
    new_l = l if l > .30 else min(.34, max(.10, l * 1.22))
    new_s = max(.26, min(.82, s))
    out = tuple(round(v * 255) for v in colorsys.hls_to_rgb(190/360, new_l, new_s))
    if contrast(rgb) >= 4.5:
        while contrast(out) < 4.5:
            new_l -= .005
            out = tuple(round(v * 255) for v in colorsys.hls_to_rgb(190/360,new_l,new_s))
    return out
def recolor_text(text, path):
    if path == 'pelak-sw.js':
        text=text.replace('pelak-public-shell-v52','pelak-public-shell-v53',1)
        if '/pelak-wordmark-original-turquoise-20261231.png' not in text:
            text=text.replace("'/pelak-logo.jpg',","'/pelak-logo.jpg', '/pelak-wordmark-original-turquoise-20261231.png',",1)
    def hex_sub(m):
        raw=m.group(1); old=rgbhex(raw[:6]); new=newcolor(old)
        return '#'+hexrgb(new)+raw[6:] if new!=old else m.group()
    def rgb_sub(m):
        old=tuple(int(m.group(i)) for i in (2,4,6));new=newcolor(old)
        return m.group(1)+str(new[0])+m.group(3)+str(new[1])+m.group(5)+str(new[2]) if new!=old else m.group()
    text=RGB.sub(rgb_sub,HEX.sub(hex_sub,text))
    if path == 'index.html':
        # Primary service tab selection is branding, not a success state.
        before, sep, after = text.partition('<style id="pelak-stage9-public-shell">')
        assert sep
        section, end, rest=after.partition('</style>')
        assert end
        for a,b in {'#111719':'#e8f7fa','#99d5b6':'#9edce4','#16965d':'#087b91','#edf9f2':'#eaf8fa',
                    '#116e48':'#096c80','#d9f3e7':'#d6f1f5','#367c5c':'#216c7c','#16845b':'#087b91',
                    '#b2d8c6':'#91d5df','#f8faf8':'#f6fbfc','#213b33':'#184e5a'}.items():section=section.replace(a,b)
        text=before+sep+section+end+rest
        if '/pelak-wordmark-original-turquoise-20261231.png' not in text:
            text=text.replace('src="/pelak-wordmark-original-20261208.png"','src="/pelak-wordmark-original-turquoise-20261231.png"',1)
    if path == 'about/intro.css':text=text.replace('background:#111719','background:#087b91')
    if path.startswith('tools/') and path.endswith('/index.html') or path=='scripts/build-tools.mjs':
        text=text.replace('/pelak-wordmark-original-20261208.png','/pelak-wordmark-original-turquoise-20261231.png')
    return text
def eligible(path):
    if path.parts[:2] == ('staging','category-listings'):
        return path.suffix=='.mjs' and path.name.startswith('pelak-')
    if set(path.parts) & EXCLUDE or path.name in EXCLUDE_FILES: return False
    if path.parts[0]=='scripts':
        return path.name.startswith('build_') or path.name in ('build-tools.mjs','price-history-template.html')
    return path.suffix in ('.html','.css','.js','.mjs','.webmanifest')
def main():
    root=Path(__file__).resolve().parents[1]
    paths=subprocess.check_output(['git','ls-files','-z'],cwd=root).decode().split('\0')
    changed=[]
    for name in paths:
        if not name or not eligible(Path(name)): continue
        p=root/name;old=p.read_bytes().decode('utf-8');new=recolor_text(old,name)
        if old!=new:
            p.write_bytes(new.encode('utf-8'));changed.append(name)
    print(f'{len(changed)} web files recolored (native untouched)')
if __name__=='__main__':main()
