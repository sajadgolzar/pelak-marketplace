"""Generate public locality reference data from GeoNames IR.zip (CC BY 4.0)
and Natural Earth 1:50m country outlines (public domain). No user records."""
import collections, json, math, re, sys, unicodedata, zipfile, hashlib
from pathlib import Path
root=Path(__file__).resolve().parents[1]
src=Path(sys.argv[1]); outline=Path(sys.argv[2])
def norm(s):
    s=unicodedata.normalize("NFKC",s).translate(str.maketrans({'ي':'ی','ى':'ی','ك':'ک','أ':'ا','إ':'ا','ۀ':'ه','ة':'ه','\u200c':' ','\u200d':' ','ـ':''}))
    return re.sub(r'\s+',' ',''.join(c for c in s if unicodedata.category(c)!='Mn')).strip()
def key(s): return norm(s).replace(' ','').replace('-','')
def names(r):return list(dict.fromkeys(norm(n) for n in r[3].split(',') if re.fullmatch(r'[\u0600-\u06ff\s\u200c-]+',n) and n.strip()))
codes=dict(zip('34 26 44 01 33 32 28 22 03 41 42 43 15 36 25 04 07 38 39 16 29 13 05 37 08 23 35 11 09 40 10'.split(),'مرکزی|تهران|البرز|آذربایجان غربی|آذربایجان شرقی|اردبیل|اصفهان|بوشهر|چهارمحال و بختیاری|خراسان جنوبی|خراسان رضوی|خراسان شمالی|خوزستان|زنجان|سمنان|سیستان و بلوچستان|فارس|قزوین|قم|کردستان|کرمان|کرمانشاه|کهگیلویه و بویراحمد|گلستان|گیلان|لرستان|مازندران|هرمزگان|همدان|یزد|ایلام'.split('|')))
def display_norm(s):
    return re.sub(r'\s+',' ',unicodedata.normalize('NFKC',s).translate(str.maketrans({'ي':'ی','ك':'ک','\u200c':' ','\u200d':' ','ـ':' '}))).strip()
official={display_norm(p):list(dict.fromkeys(display_norm(c) for c in cc)) for p,cc in json.loads((root/'staging/category-listings/iran-provinces-cities.json').read_text()).items()}
actual={key(p):p for p in official}
codes={k:actual[key(v)] for k,v in codes.items()}
def distance(a,b):
    lat1,lon1,lat2,lon2=map(math.radians,(*a,*b))
    h=math.sin((lat2-lat1)/2)**2+math.cos(lat1)*math.cos(lat2)*math.sin((lon2-lon1)/2)**2
    return 6371*2*math.asin(min(1,math.sqrt(h)))
idx=collections.defaultdict(list); sections=[]
with zipfile.ZipFile(src) as z:
 for line in z.open('IR.txt'):
    r=line.decode().rstrip('\n').split('\t')
    if r[6]!='P' or r[10] not in codes:continue
    pt=[round(float(r[4]),4),round(float(r[5]),4)]
    if not (24<=pt[0]<=41 and 44<=pt[1]<=64):continue
    aliases=names(r)
    if r[7]=='PPLX':
      if aliases:sections.append((r,aliases,pt))
    elif r[7] in ('PPLC','PPLA','PPLA2','PPLA3','PPLA4','PPL'):
      for a in aliases:idx[codes[r[10]],key(a)].append((r,pt))
result=[];missing=[];uncertain=[]
priority={'PPLC':6,'PPLA':5,'PPLA2':4,'PPLA3':3,'PPLA4':2,'PPL':1}
for p,cc in official.items():
 for city in cc:
  candidates={r[0]:(r,pt) for r,pt in idx[p,key(city)]}
  if not candidates: missing.append((p,city));continue
  ranked=sorted(candidates.values(),key=lambda x:(priority[x[0][7]],int(x[0][14] or 0)),reverse=True)
  r,pt=ranked[0]; pop=int(r[14] or 0)
  # Never choose between similar, distant candidates merely by row order.
  if any(priority[o[7]]==priority[r[7]] and distance(pt,op)>4 and (int(o[14] or 0)>=max(100,pop*.65) or pop==0) for o,op in ranked[1:]):
    uncertain.append((p,city));continue
  result.append([p,city,*pt,int(r[0]),pop,[]])
byprov=collections.defaultdict(list)
for item in result:byprov[item[0]].append(item)
for r,aliases,pt in sections:
    # PPLX is a section of a populated place. GeoNames lacks municipal parent IDs
    # for most sections, so assign conservatively to the nearest matched city.
    nearest=sorted(((distance(pt,i[2:4]),i) for i in byprov[codes[r[10]]]),key=lambda v:v[0])
    if not nearest:continue
    d,i=nearest[0]; pop=i[5]; radius=14 if pop>=500000 else 8 if pop>=100000 else 4 if pop>=20000 else 2
    if d>radius or len(nearest)>1 and nearest[1][0]<d*1.25+0.6:continue
    preferred=next((x for x in aliases if x.startswith('محله ')),aliases[0]); n=re.sub(r'^محله\s+', '', preferred).strip()
    if not n or key(n)==key(i[1]) or len(n)>65:continue
    if any(key(n)==key(x[0]) for x in i[6]):continue
    i[6].append([n,*pt,int(r[0])])
for i in result:i[6].sort(key=lambda x:x[0])
country=json.loads(outline.read_text())
f=next(f for f in country['features'] if f['properties'].get('ADM0_A3',f['properties'].get('adm0_a3'))=='IRN')
g=f['geometry']; polygons=[g['coordinates']] if g['type']=='Polygon' else g['coordinates']
# preserve geographic order, simplify public regional outline; not a legal boundary
rings=[[[round(x,3),round(y,3)] for x,y,*_ in poly[0]] for poly in polygons]
payload={'version':1,'sources':{'coordinates':'GeoNames country dump IR 2026-12-23','license':'CC BY 4.0','source_url':'https://download.geonames.org/export/dump/IR.zip','sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'outline':'Natural Earth 1:50m (public domain)','outline_sha256':hashlib.sha256(outline.read_bytes()).hexdigest()},'cities':[[*i[:5],i[6]] for i in result],'outline':rings}
(root/'pelak-geography-data.json').write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':'))+'\n')
print('official',sum(len(x) for x in official.values()),'mapped',len(result),'missing',len(missing),'ambiguous',len(uncertain),'named areas',sum(len(i[6]) for i in result),'cities with areas',sum(bool(i[6]) for i in result))
for p,c in [('گیلان','رشت'),('گیلان','فومن'),('تهران','تهران'),('البرز','کرج')]:
 i=next((i for i in result if i[:2]==[p,c]),None);print(p,c, i[2:6] if i else None, [x[0] for x in i[6]][:12] if i else None)
