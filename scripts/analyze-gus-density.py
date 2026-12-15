#!/usr/bin/env python3
import argparse,json
import geopandas as gpd
import numpy as np
from scipy.spatial import cKDTree
p=argparse.ArgumentParser()
p.add_argument("grid")
p.add_argument("--field",default="TOT")
a=p.parse_args()
g=gpd.read_file(a.grid).to_crs(2180)
v=g[a.field].to_numpy(dtype=float)
c=g.geometry.centroid
xy=np.column_stack([c.x,c.y])
known=np.isfinite(v)&(v>=0)
if not known.any() or v[known].sum()==0: p.error("No known population")
tree=cKDTree(xy)
density=[];weights=[];incomplete=0
for i in np.flatnonzero(known&(v>0)):
    ids=np.asarray(tree.query_ball_point(xy[i],500),dtype=int)
    if not known[ids].all(): incomplete+=1
    density.append(float(v[ids[known[ids]]].sum()))
    weights.append(float(v[i]))
d=np.asarray(density);w=np.asarray(weights)
order=np.argsort(d);d=d[order];w=w[order]
cum=np.cumsum(w)/w.sum()
q={str(k):float(d[min(len(d)-1,np.searchsorted(cum,k/100))]) for k in [5,10,25,50,75,90,95,99,100]}
print(json.dumps({"radius_m":500,"known_population":int(w.sum()),"unknown_cells":int((~known).sum()),"populated_cells_with_unknown_neighbors":incomplete,"population_weighted_percentiles":q,"suggested_curve":[[0,.25],[q["10"],.5],[q["25"],.75],[q["50"],1],[q["75"],1.5],[q["90"],2],[q["95"],2.5],[q["99"],3]]},indent=2))
