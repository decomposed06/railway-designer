#!/usr/bin/env python3
import argparse, json, math
from pathlib import Path
import geopandas as gpd
import openpyxl
from shapely.geometry import shape
p=argparse.ArgumentParser()
p.add_argument("source",type=Path)
p.add_argument("--data",type=Path,default=Path(__file__).resolve().parents[1]/"data/walbrzych")
p.add_argument("--output",type=Path,required=True)
a=p.parse_args()
model=json.loads((a.data/"population.geojson").read_text())
b=gpd.GeoSeries([shape(f["geometry"]) for f in model["features"]],crs=4326).to_crs(2180)
x,y,X,Y=b.total_bounds
grid=gpd.read_file(a.source/"Grid_PL2026.gpkg",layer="Grid_125_PL2026",bbox=(x-250,y-250,X+250,Y+250),columns=["CODE","PL_CODE"])
if grid.empty or grid.crs is None: raise SystemExit("Empty grid or missing CRS")
if grid.CODE.duplicated().any(): raise SystemExit("Duplicate geometry codes")
wanted=set(grid.CODE)
counts={}
for name in ("Grid_125_1.xlsx","Grid_125_2.xlsx"):
    print("Reading",name,flush=True)
    wb=openpyxl.load_workbook(a.source/name,read_only=True,data_only=True)
    for ws in wb.worksheets:
        rows=ws.iter_rows(values_only=True)
        header=next(rows)
        ci=header.index("CODE"); ti=header.index("TOT")
        for row in rows:
            code=row[ci]
            if code not in wanted: continue
            if code in counts: raise SystemExit("Duplicate population code: "+code)
            v=row[ti]
            try:
                n=float(v)
                counts[code]=int(n) if math.isfinite(n) and n>=0 and n.is_integer() else None
            except (TypeError,ValueError): counts[code]=None
    wb.close()
    print("Matched:",len(counts),flush=True)
if not counts: raise SystemExit("No matching population codes")
grid["TOT"]=grid.CODE.map(counts)
print("Cells:",len(grid),"matched:",len(counts),"known population:",int(grid.TOT.sum()),"missing:",int(grid.TOT.isna().sum()))
# Missing rows are not assumed to be zero without confirmation of GUS semantics.
grid.to_file(a.output,driver="GPKG",layer="gus125",index=False)
print("Saved",a.output)
