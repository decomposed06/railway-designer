#!/usr/bin/env python3
"""Allocate official municipality population to residential buildings."""
import json, pathlib, urllib.request, urllib.parse, argparse, math, os, tempfile, time
import osmium
from shapely.geometry import shape, mapping
from shapely.ops import transform
from shapely.strtree import STRtree
from pyproj import Transformer
ROOT=pathlib.Path(__file__).resolve().parents[1]
D=ROOT/'data/walbrzych'
BASE='https://bdl.stat.gov.pl/api/v1/'
def api(path, **params):
    url=BASE+path+'?'+urllib.parse.urlencode(params)
    time.sleep(.25)
    with urllib.request.urlopen(url,timeout=60) as r: return json.load(r)
def atomic(path,data):
    with tempfile.NamedTemporaryFile(mode='w',dir=path.parent,delete=False) as f:
        json.dump(data,f,ensure_ascii=False,separators=(',',':')); name=f.name
    os.chmod(name,0o644);os.replace(name,path)
class Municipalities(osmium.SimpleHandler):
    def __init__(self):
        super().__init__();self.items={};self.factory=osmium.geom.GeoJSONFactory()
    def area(self,a):
        t=a.tags; code=t.get('teryt:terc','')
        if t.get('boundary')!='administrative' or len(code)!=7 or code[:4] not in ('0265','0221','0219') or code[-1] not in '123':return
        if t.get('admin_level') not in ('6','7','8'):return
        self.items[code]=(t.get('name',code),shape(json.loads(self.factory.create_multipolygon(a))))
def main():
    p=argparse.ArgumentParser();p.add_argument('--year',type=int,default=2025);p.add_argument('--variable',type=int,default=72305);p.add_argument('--refresh',action='store_true');a=p.parse_args()
    cfg=json.loads((ROOT/'config/population.json').read_text())
    import subprocess
    boundary=D/'municipalities.osm.pbf'
    if not boundary.exists() or a.refresh:
        subprocess.run(['osmium','tags-filter',str(D/'dolnoslaskie-latest.osm.pbf'),'r/boundary=administrative','-o',str(boundary),'--overwrite'],check=True)
    m=Municipalities();m.apply_file(str(boundary),locations=True,idx='flex_mem')
    if not m.items:raise RuntimeError('No municipality boundaries')
    codes=sorted(m.items);print('Municipalities:',codes,flush=True)
    cache=D/f'population-bdl-{a.year}-{a.variable}.json'
    if cache.exists() and not a.refresh: totals=json.loads(cache.read_text())
    else:
        meta=api('variables/'+str(a.variable));print('BDL variable:',meta,flush=True)
        totals={}
        # BDL territorial IDs: 12 digits, TERYT province/county/gmina
        # are encoded after the regional prefix. Query by variable for
        # the relevant county parents, then match the territorial suffix.
        def rows(d):
            if 'results' in d: return d['results']
            return [dict(x.get('attributes',{}),id=x['id']) for x in d.get('data',[])]
        def match(uid):
            uid=str(uid)
            # BDL uses a five-digit regional prefix followed by TERYT.
            return next((code for code in codes if uid.endswith(code) or uid.endswith(code[2:]+'0')),None)
        for page in range(0,100):
            d=api('data/by-variable/'+str(a.variable),**{'unit-level':6,'year':a.year,'page-size':100,'page':page})
            batch=rows(d)
            if page==0: print('BDL response sample:',str(batch[:1])[:1000],flush=True)
            for u in batch:
                code=match(u['id'])
                if code is None:continue
                vals=[v['val'] for v in u.get('values',[]) if str(v.get('year'))==str(a.year) and v.get('val') is not None]
                if len(vals)==1:totals[code]=int(vals[0]);print(code,totals[code],flush=True)
            if len(totals)==len(codes) or not batch:break
            if (page+1)*100>=d.get('totalRecords',100000):break
        if set(codes)-totals.keys():raise RuntimeError('Missing BDL totals: '+str(set(codes)-totals.keys()))
        atomic(cache,totals)
    if set(codes)-totals.keys():raise RuntimeError('Incomplete population cache')
    geoms=[m.items[c][1] for c in codes];tree=STRtree(geoms)
    project=Transformer.from_crs(4326,2180,always_xy=True).transform
    source=json.loads((D/'osm.geojson').read_text());groups={c:[] for c in codes}
    for f in source['features']:
        t=f['properties']['tags'];kind=t.get('building')
        if kind not in cfg['levels']:continue
        if f['geometry']['type'] not in ('Polygon','MultiPolygon'):continue
        g=shape(f['geometry']);point=g.representative_point()
        hits=tree.query(point)
        code=None
        for hit in hits:
            # Shapely 1 returns geometries, Shapely 2 returns indices.
            i=geoms.index(hit) if hasattr(hit,'geom_type') else int(hit)
            if geoms[i].covers(point):code=codes[i];break
        if code is None:continue
        area=transform(project,g).area
        if area<cfg['min_area']:continue
        try:levels=float(t.get('building:levels',cfg['levels'][kind]));assert 0<levels<=80
        except (ValueError,TypeError,AssertionError):levels=cfg['levels'][kind]
        weight=area*levels*cfg['weights'].get(kind,1)
        if weight>0:groups[code].append((f,weight,area,levels))
    features=[];summary=[]
    for code,rows in groups.items():
        total=totals[code];weight=sum(r[1] for r in rows)
        if not weight and total:raise RuntimeError('No residential buildings in '+code)
        exact=[total*r[1]/weight for r in rows] if weight else []
        counts=[math.floor(x) for x in exact]
        for i in sorted(range(len(rows)),key=lambda i:(-(exact[i]-counts[i]),rows[i][0]['id']))[:total-sum(counts)]:counts[i]+=1
        for (f,w,area,levels),n in zip(rows,counts):
            features.append(dict(f,properties=dict(f['properties'],residents=n,municipality=code,area=round(area,1),levels=levels)))
        summary.append({'code':code,'name':m.items[code][0],'population':total,'allocated':sum(counts),'buildings':len(rows)})
    atomic(D/'population.geojson',{'type':'FeatureCollection','metadata':{'year':a.year,'variable':a.variable,'municipalities':summary,'population':sum(totals[c] for c in codes)},'features':features})
    print(json.dumps(summary,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
