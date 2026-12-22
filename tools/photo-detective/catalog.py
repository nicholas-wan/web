"""Generate a compact game index and lazy, per-journal records. Use only published photos and the journal sources."""
import calendar,collections,datetime as dt,hashlib,html,json,math,re,unicodedata,zlib
from pathlib import Path
from functools import lru_cache
from urllib.parse import quote,unquote
here=Path(__file__).resolve().parent
read=lambda p:p.read_text(encoding='utf8')
def dumps(obj):return json.dumps(obj,separators=(',',':'),ensure_ascii=False)
@lru_cache(maxsize=8192)
def norm(s):
    s=unicodedata.normalize('NFKD',str(s).casefold())
    return ' '.join(re.findall(r'[^\W_]+',''.join(c for c in s if not unicodedata.combining(c))))
def valid(point):
    return isinstance(point,(tuple,list)) and len(point)==2 and all(isinstance(v,(float,int)) and math.isfinite(v) and abs(v)<=bound for v,bound in zip(point,(90,180)))
def near(a,b):
    return 111*math.hypot(a[0]-b[0],math.cos(math.radians(a[0]))*(a[1]-b[1]))
def index_dates(page,trip):
    # The display title spans the whole trip. A chapter number is never a date.
    head=re.search(r'<span class="date"[^>]*title="([^"]*)"',page)
    title=html.unescape(head[1] if head else '')
    years=sorted(set(map(int,re.findall(r'\b(?:19|20)\d\d\b',title))))
    if not years and trip.get('year') and not title:years=[int(trip['year'])]
    days={}
    for m in re.finditer(r'(?:<span class="[^"]*day__date[^"]*">([^<]+)</span>\s*)?<h[1-5]\b[^>]*\bid="([^"]+)"',page):
        days[m[2]]=html.unescape(m[1] or '')
    return title,years,days
def date_of(meta,p):
    title,years,days=meta
    stamp=days.get(p['section'],'')
    months=lambda v:list(dict.fromkeys(re.findall(r'\b(?:'+'|'.join(calendar.month_name[1:])+r')\b',v)))
    # ISO fields take precedence for multi-year trips when a journal includes them.
    for key in ('takenAt','dateTaken','date'):
        if p.get(key):
            try:
                d=dt.date.fromisoformat(str(p[key])[:10])
                if years and not min(years)<=d.year<=max(years):return None,title,'Conflicting year'
                return d.year,f'{d.day} {d:%B %Y}','Photo date'
            except ValueError:pass
    local=list(set(map(int,re.findall(r'\b(?:19|20)\d\d\b',stamp))))
    if len(local)==1 and years and local[0] not in years:return None,title,'Conflicting year'
    if len(local)==1:year=local[0]
    elif len(years)==1:year=years[0]
    else:return None,title or 'Undated','Trip spans multiple years' if years else 'No reliable year'
    if re.fullmatch(r'\w+, \d+ \w+',stamp):return year,f'{stamp.split(", ")[-1]} {year}','Journal day'
    names=months(stamp) or months(title)
    return year,(' – '.join(names)+' ' if names else '')+str(year),'Journal period'
def bucket_id(key,legacy):
    # Reserve the original links. Adding, deleting or sorting photos never renumbers a challenge.
    if key in legacy:return legacy[key]
    # 48 bits fit in an exact JS number and leave room to grow well beyond a few thousand photos.
    return 10000+int.from_bytes(hashlib.blake2s(key.encode('utf8'),digest_size=6).digest(),'big')
def atlas_stops(root):
    return {name.split(' ·')[0]:[float(a),float(b)] for name,a,b in re.findall(r"\['stop', '([^']+)', '[^']+', ([-.\d]+), ([-.\d]+),",read(root/'assets/js/travel-map.js'))}

# Restrict the pre-answer description to visual subjects. Names, years and locations
# often appear in the original alt text, so reserve that text for the reveal.
subjects=('rock formation','autumn leaves','skyline','mountain','bridge','tower','forest','lake',
          'coast','island','city street','church','harbour','river','statue','sculpture','boat',
          'skyscraper','park','old town','architecture','crowd','car','sign','art','museum','zoo',
          'food','restaurant','interior','beach','castle','snow','sunset','night','blue sky','cloudy')
def description(photo):
    tags=set(photo.get('tags',[]))
    visible=[s for s in subjects if s in tags][:4]
    return 'Travel photograph'+(' showing '+', '.join(visible) if visible else '')

def field_guide(cards):
    # The same months and typical subjects are visible to every player.
    # Use only allowlisted, recurring visual tags. Never use a title or place.
    groups=collections.defaultdict(list)
    for card in cards:
        if card['year']:groups[card['year']].append(card)
    guide={}
    for year,items in groups.items():
        dates=' '.join(c['date'] for c in items)
        months=[calendar.month_abbr[i] for i in range(1,13)
                if re.search(r'\b'+calendar.month_name[i]+r'\b',dates)]
        counts=collections.Counter(tag for c in items for tag in subjects if tag in c['description'])
        recurring=[tag for tag in subjects if counts[tag]>=max(3,len(items)*.05)
                   and tag not in {'cloudy','blue sky','interior','sign','crowd'}]
        def emphasis(tag):
            total=sum(tag in c['description'] for c in cards)
            return counts[tag]**1.5/(total+5)
        guide[year]={'months':months,'themes':sorted(recurring,key=emphasis,reverse=True)[:3]}
    return guide

def catalog(root,dist):
    ix=json.loads(read(dist/'assets/data/photo-index.json'))
    tripinfo={t['slug']:t for t in ix['trips']}
    manifest={t['slug']:t for t in json.loads(read(root/'journals/manifest.json'))}
    aliases=json.loads(read(here/'destinations.json'))
    atlas=atlas_stops(root)
    atlas_names={norm(label):label for label in atlas}
    original=json.loads(read(here/'pool.json'))
    legacy={key:n for n,key,*_ in original}
    hints={place.split(' ·')[0]:clue for n,key,place,country,clue,pt in original}
    allstops=collections.defaultdict(dict)
    dates={}
    for slug,t in tripinfo.items():
        page=dist/(slug+'.html')
        dates[slug]=index_dates(read(page) if page.exists() else '',t)
        path=root/'journals/maps'/(slug+'.json')
        if path.exists():
            for day in json.loads(read(path))['days']:
                allstops[slug][day['id']]=[s for s in day['stops'] if valid(s.get('at'))]
    stops={slug:{norm(name):s['at'] for g in parts.values() for s in g for name in (s['name'],s.get('zh','')) if name} for slug,parts in allstops.items()}
    def locate(p):
        slug=p['trip']
        section=p['section']
        rule=aliases['trips'].get(slug,{})
        group=allstops[slug].get(section,[])
        names=stops.get(slug,{})
        country=rule.get('country','')
        words=[p.get('caption',''),p.get('place',''),*p.get('tags',[])]
        keys=[norm(x) for x in words if x]
        context=norm(' '.join([p.get('caption',''),p.get('place',''),p.get('alt','')]))
        def resolve(name,method):
            label,_,national=name.partition('|')
            code=aliases['anchors'].get(label,label)
            if isinstance(code,list):point=code
            else:point=names.get(norm(code)) or atlas.get(code)
            if valid(point):return label,national or country,point,method
            return None
        if valid(p.get('loc')):return p.get('place') or p['sectionTitle'],p.get('country',country),p['loc'],'Photo coordinates'
        for pattern,why in aliases['transit'].items():
            if re.search(pattern,context):return 'In transit','',None,why
        # Stop and area exceptions cover e.g. photos filed under a hotel base.
        for pat,name in rule.get('match',[]):
            if re.search(pat,context):
                target=resolve(name,'Mapped landmark')
                if target:return target
        for label,name in rule.get('places',{}).items():
            if norm(label)==norm(p.get('place','')):
                target=resolve(name,'Named place')
                if target:return target
        for tag,name in rule.get('tag',{}).items():
            if norm(tag) in keys:
                target=resolve(name,'Journal tag')
                if target:return target
        # Use section-specific evidence before a broad city. Never choose the first stop on a multi-city day.
        single=rule.get('area',{}).get(section.split('-')[-1])
        if single:
            target=resolve(single,'Journal area')
            if target:return target
        for word in words[:2]:
            val=norm(word)
            if val and val in names:return word,country,names[val],'Journal stop'
            if val and val in atlas_names:
                label=atlas_names[val]
                return label,country,atlas[label],'Website atlas'
        for stop in group:
            for alias in [stop.get('zh'),stop.get('name')]:
                if alias and norm(alias) in keys:return stop['name'],country,stop['at'],'Matching stop'
        for key in keys[2:]:
            label=atlas_names.get(key)
            if label and (not group or any(near(atlas[label],x['at'])<50 for x in group)):
                return label,country,atlas[label],'Atlas tag'
        if group:
            centre=[sum(x['at'][i] for x in group)/len(group) for i in (0,1)]
            if max(near(centre,x['at']) for x in group)<=25:
                return (p.get('place') or p['sectionTitle']),country,centre,'Clustered stops'
        if rule.get('city'):
            target=resolve(rule['city'],'Single-city journal')
            if target:return target
        return p.get('place') or p['sectionTitle'],'',None,'No reliable pin'
    cards=[];log=[];seen=set();ids=set()
    # Start the daily challenge with a visually distinctive scene when one is in the draw.
    scenes={'landmark','skyline','mountain','architecture','beach','city street','bridge','harbour','castle'}
    for p in sorted(ix['photos'],key=lambda item:item['id']):
        slug=p['trip'];key=p['id'];t=tripinfo[slug]
        rec={'slug':slug,'key':key,'name':p.get('caption') or p.get('place') or p['sectionTitle']}
        log.append(rec)
        if p.get('video'):rec.update(status='video');continue
        if key in seen:raise ValueError('Duplicate photo identifier '+key)
        seen.add(key)
        if slug not in manifest or p['section'] not in dates[slug][2]:
            rec.update(status='review',reason='Missing journal section');continue
        def media(path):
            f=dist/path
            return f.resolve().is_relative_to(dist.resolve()) and f.is_file()
        if not media(p['src']):rec.update(status='review',reason='Missing image');continue
        year,date,date_source=date_of(dates[slug],p)
        place,country,point,evidence=locate(p)
        status='both' if year and point else 'where' if point else 'age' if year else 'review'
        rec.update(status=status,place=place,date=date,source=evidence,precision=date_source,
                   reason=' · '.join(v for v in (date_source if not year else '',evidence if not point else '') if v))
        if status=='review':continue
        identifier=bucket_id(key,legacy)
        if identifier in ids:raise ValueError('Duplicate public ID. Assign a unique permanent alias for '+key)
        ids.add(identifier)
        note=(p.get('alt') or p.get('caption') or p['sectionTitle']).strip().rstrip('.')
        clue=hints.get(place) or ('Look in '+country+'.' if country else 'This stop is in the '+t['label']+' journal.')
        if place=='Chuncheon':clue='Look northeast of Seoul, in Gangwon Province.'
        thumb=p.get('thumb')
        src=lambda path:'/'+quote(path,safe='/_-.' )
        cards.append(dict(id=identifier,trip=slug,place=html.escape(place),country=html.escape(country if place!=country else ''),scene=bool(scenes.intersection(p.get('tags',[]))),year=year,
              date=html.escape(date),loc=[round(q,4) for q in point] if point else None,
              clue=html.escape(clue),description=description(p),caption=html.escape(note),title=html.escape(t['label']),
              url='/'+quote(slug)+'#'+quote(p['section']),src=src(p['src']),thumb=src(thumb) if thumb and media(thumb) else src(p['src'])))
    return cards,log,tripinfo
def build(root,dist):
    cards,log,info=catalog(root,dist)
    packs=collections.defaultdict(dict)
    groups=collections.defaultdict(list)
    # A small draw table plus featured covers. Full cards are sharded per journal.
    covers={0,5,92,186,507,526,545,609,631,767,848,875,877}
    by_id={c['id']:c for c in cards}
    featured={i:by_id[i] for i in sorted(covers) if i in by_id}
    # Withdrawn cover photos should not break a later archive revision.
    backups={}
    alternatives=iter(c for c in cards if c['year'] and c['loc'] and c['id'] not in covers)
    for key in sorted(covers-featured.keys()):
        replacement=next(alternatives,None)
        if replacement:
            featured[replacement['id']]=replacement
            backups[key]=replacement['id']
    # The menu uses the journal's existing responsive tiers. Do not add them to every round.
    for ident,c in list(featured.items()):
        # A cropped thumbnail (such as the Paris postcard) has a different focal point.
        if '-search-' in c['thumb']:continue
        stem=c['src'].rsplit('.',1)[0]
        variants=[f'{stem}-{w}.webp {w}w' for w in (480,800)
                  if (dist/unquote(f'{stem[1:]}-{w}.webp')).is_file()]
        if variants:featured[ident]=dict(c,srcset=', '.join(variants))
    for c in cards:
        groups[(c['trip'],c['place'],c['year'],bool(c['loc']),c['scene'])].append(c['id'])
        packs[c['trip']][c['id']]=c
    summary=collections.Counter(r['status'] for r in log)
    counts={k:summary[k] for k in ['both','age','where','video','review']}
    counts.update(places=len({c['place'] for c in cards if c['loc']}),trips=len(packs),total=len(cards))
    files={}
    paths_by_trip={}
    for slug,pack in packs.items():
        value=dumps(pack)
        key=f'/play/library/{slug}.{zlib.crc32(value.encode()):08x}.json'
        paths_by_trip[slug]=key
        files[key]=value
    # All players see the same set of landmarks, independent of the current hand.
    stops={html.escape(name):coords for name,coords in atlas_stops(root).items() if valid(coords)}
    landmarks={}
    for c in cards:
        if c['loc'] and c['place'] and c['place'] not in stops:
            landmarks.setdefault(c['place'],c['loc'])
    doc={'guide':field_guide(cards),'tripNames':{slug:html.escape(t['label']) for slug,t in info.items() if slug in packs},
         'countries':json.loads(read(here/'countries.json')),
         'landmarks':[[name,*coords] for name,coords in landmarks.items()],
         'atlas':[[name,*coords] for name,coords in stops.items()],
         'sets':[[*group,ids] for group,ids in groups.items()],'featured':featured,'backups':backups,'files':paths_by_trip,'counts':counts}
    return doc,files

if __name__=='__main__':
    import sys
    root=here.parents[1]
    dist=Path(sys.argv[1]).resolve()
    if dist.parent!=root or not re.fullmatch(r'dist[\w.-]*',dist.name):
        raise ValueError('Expected a site build directory')
    doc,files=build(root,dist)
    counts=doc['counts']
    if counts['both']<5 or len({row[2] for row in doc['sets'] if row[2] and row[3]})<3:
        raise ValueError('Not enough mapped photographs or years for Photo Detective')
    (dist/'play/library').mkdir(exist_ok=True,parents=True)
    for name,contents in files.items():
        dest=dist/name.lstrip('/')
        if dest.resolve().parent!=dist/'play/library':
            raise ValueError('Invalid journal filename')
        dest.write_bytes(contents.encode('utf8'))
    # Keep journal strings safe in the inline JSON data block.
    (dist/'play/deck.json').write_bytes(dumps(doc).replace('<',r'\u003c').encode('utf8'))
    print('Photo Detective:',counts['total'],'photographs,',counts['both'],'mapped and dated.')
