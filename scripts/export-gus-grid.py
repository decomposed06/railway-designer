#!/usr/bin/env python3
import argparse
from pathlib import Path
import geopandas as gpd
p=argparse.ArgumentParser()
p.add_argument("grid")
p.add_argument("--field",default="TOT")
p.add_argument("--output",type=Path,default=Path(__file__).resolve().parents[1]/"data/walbrzych/gus-grid.geojson")
a=p.parse_args()
g=gpd.read_file(a.grid)
if g.crs is None or a.field not in g.columns: p.error("Missing CRS or population field")
g=g.to_crs(2180)
g["cell_m"]=g.geometry.area.pow(.5).round().astype(int)
g=g.rename(columns={a.field:"population"})[["population","cell_m","geometry"]].to_crs(4326)
tmp=a.output.with_suffix(".tmp.geojson")
g.to_file(tmp,driver="GeoJSON",index=False)
tmp.replace(a.output)
print("Saved",a.output,len(g),"cells")
