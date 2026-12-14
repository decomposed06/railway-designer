#!/usr/bin/env python3
"""Calibrate existing building estimates against a joined GUS population grid.
Requires geopandas and shapely. Input grid must contain population counts, not density.
"""
import argparse, json, math, os, shutil, tempfile
from pathlib import Path
from collections import defaultdict
import geopandas as gpd
from shapely.geometry import shape

p=argparse.ArgumentParser(description=__doc__)
p.add_argument("grid", help="GUS grid with joined population attribute (GeoPackage, SHP or GeoJSON)")
p.add_argument("--population-field", required=True)
p.add_argument("--apply", action="store_true", help="Replace population.geojson after creating backup")
p.add_argument("--data", type=Path, default=Path(__file__).resolve().parents[1]/"data/walbrzych")
a=p.parse_args()
path=a.data/"population.geojson"
model=json.loads(path.read_text())
overpath=a.data/"population-overrides.json"
over=json.loads(overpath.read_text()) if overpath.exists() else {}
cfg=json.loads((Path(__file__).resolve().parents[1]/"config/population.json").read_text())
grid=gpd.read_file(a.grid)
if grid.crs is None or a.population_field not in grid.columns:
    p.error("Grid CRS or population field missing; fields: "+str(list(grid.columns)))
grid=grid.to_crs(2180).reset_index(drop=True)
features=model["features"]
buildings=gpd.GeoDataFrame({"idx":range(len(features))},geometry=[shape(f["geometry"]) for f in features],crs=4326).to_crs(2180)
buildings.geometry=buildings.geometry.representative_point()
joined=gpd.sjoin(buildings,grid[["geometry"]],how="left",predicate="within")
if joined.index.duplicated().any():
    raise SystemExit("Overlapping grid cells; refusing ambiguous calibration")
groups=defaultdict(list)
for i,row in joined.iterrows():
    if not math.isnan(row.index_right):
        groups[int(row.index_right)].append(int(i))
report=dict(cells=0,changed=0,unmatched=len(features)-sum(map(len,groups.values())),unknown_cells=0,manual_conflicts=0,unallocated=0,old_population=sum(f["properties"]["residents"] for f in features))
for cell,indices in groups.items():
    try:
        total=float(grid.iloc[cell][a.population_field])
        if not math.isfinite(total) or total<0 or not total.is_integer(): raise ValueError()
    except (ValueError,TypeError):
        report["unknown_cells"]+=1
        continue
    fixed=0
    weights=[]
    for i in indices:
        f=features[i]; v=f["properties"]; o=over.get(f["id"],{})
        kind=o.get("kind") or v.get("tags",{}).get("building","yes")
        if kind=="nonresidential":
            continue
        if o.get("residents") is not None:
            fixed+=o["residents"]
            continue
        levels=o.get("levels") or v["levels"]
        w=max(0,v["area"]*levels*cfg["weights"].get(kind,1))
        if w: weights.append((i,w))
    remaining=max(0,int(total)-fixed)
    if fixed>total: report["manual_conflicts"]+=1
    if not weights:
        report["unallocated"]+=remaining
        continue
    sw=sum(w for _,w in weights)
    raw=[(i,remaining*w/sw) for i,w in weights]
    vals={i:math.floor(n) for i,n in raw}
    for i,n in sorted(raw,key=lambda x:(-(x[1]%1),x[0]))[:remaining-sum(vals.values())]:
        vals[i]+=1
    for i,n in vals.items():
        v=features[i]["properties"]
        report["changed"]+=v["residents"]!=n
        v["residents"]=n
    report["cells"]+=1
report["new_base_population"]=sum(f["properties"]["residents"] for f in features)
model["metadata"]["gus_calibration"]=report
print(json.dumps(report,indent=2))
if a.apply:
    backup=path.with_name("population.pre-gus.geojson")
    if backup.exists(): raise SystemExit("Backup already exists; refusing repeated import")
    shutil.copy2(path,backup)
    fd,tmp=tempfile.mkstemp(dir=path.parent)
    with os.fdopen(fd,"w") as out: json.dump(model,out,ensure_ascii=False,separators=(",",":"))
    os.chmod(tmp,path.stat().st_mode & 0o777)
    os.replace(tmp,path)
else:
    print("Dry run only. Use --apply to write.")
