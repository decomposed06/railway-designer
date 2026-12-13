#!/usr/bin/env python3
import json,pathlib,os,tempfile
from shapely.geometry import shape,mapping
from shapely.ops import transform
from pyproj import Transformer
ROOT=pathlib.Path(__file__).resolve().parents[1]
D=ROOT/'data/walbrzych'
cfg=json.loads((ROOT/'config/workplaces.json').read_text())
project=Transformer.from_crs(4326,2180,always_xy=True).transform
local=D/'workplace-overrides.json'
if local.exists():cfg['overrides'].update(json.loads(local.read_text()))
features=[]
seen=set()
for f in json.loads((D/'osm.geojson').read_text())['features']:
    p=f['properties'];t=p['tags'];cats=p['categories']
    kind=next((k for k in ('hospital','clinic','school','kindergarten','education','shop') if k in cats),None)
    if not kind:
        if 'office' in t:kind='office'
        elif t.get('building') in ('industrial','warehouse'):kind=t['building']
        elif 'industrial' in t:kind='industrial'
        elif 'workplace' in cats and 'landuse' not in t:kind='other'
    if not kind:continue
    g=shape(f['geometry'])
    if g.is_empty:continue
    point=g.representative_point()
    area=transform(project,g).area
    try:levels=max(1,min(30,float(t.get('building:levels',1))))
    except (ValueError,TypeError):levels=1
    rule=cfg['types'][kind]
    n=max(1,round(area*levels/rule['sqm'])) if area else rule['default']
    override=cfg['overrides'].get(f['id'])
    if override:
        n=int(override['employees'])
        if n<0:raise ValueError('Negative employment')
    features.append({'type':'Feature','id':f['id'],'geometry':mapping(point),'properties':{'name':t.get('name',kind),'kind':kind,'employees':n,'source':override['source'] if override else 'OSM estimate','year':override.get('year') if override else None,'estimated':not bool(override),'shifts':override.get('shifts',rule['shifts']) if override else rule['shifts']}})
    seen.add(f['id'])
missing=set(cfg['overrides'])-seen
if missing:raise ValueError('Unknown override IDs: '+str(missing))
out={'type':'FeatureCollection','metadata':{'employees':sum(f['properties']['employees'] for f in features),'sites':len(features),'calibrated':False},'features':features}
with tempfile.NamedTemporaryFile(mode='w',dir=D,delete=False) as tmp:
    json.dump(out,tmp,ensure_ascii=False,separators=(',',':'));name=tmp.name
os.chmod(name,0o644);os.replace(name,D/'workplaces.geojson')
print(out['metadata'])
