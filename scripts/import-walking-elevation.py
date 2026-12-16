#!/usr/bin/env python3
"""Build a compact ~50 m elevation grid for the walking model from a local DEM (e.g. NMT GeoTIFF or VRT)."""
import argparse
import base64
import datetime
import json
import math
import pathlib
import subprocess
import tempfile

root = pathlib.Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", help="Local elevation raster readable by GDAL")
parser.add_argument("--osm", type=pathlib.Path, default=root / "data/walbrzych/osm.geojson")
parser.add_argument("--output", type=pathlib.Path, default=root / "data/walbrzych/walking-elevation.json")
args = parser.parse_args()
def coordinates(x):
    if not isinstance(x, list) or not x:
        return
    if isinstance(x[0], (float, int)) and len(x) >= 2:
        yield x[:2]
    else:
        for y in x:
            yield from coordinates(y)
west = south = math.inf
east = north = -math.inf
for f in json.loads(args.osm.read_text())["features"]:
    if not f.get("properties", {}).get("tags", {}).get("highway"):
        continue
    for lon, lat in coordinates((f.get("geometry") or {}).get("coordinates")):
        west, south = min(west, lon), min(south, lat)
        east, north = max(east, lon), max(north, lat)
if not (west < east and south < north):
    raise SystemExit("No road coordinates in OSM dataset")
west -= .003
east += .003
south -= .003
north += .003
width = math.ceil((east-west)*70000/50)
height = math.ceil((north-south)*111000/50)
if width*height > 10_000_000:
    raise SystemExit("Elevation grid too large; check the OSM bounds")
with tempfile.TemporaryDirectory() as temp:
    raw = pathlib.Path(temp)/"dem.bin"
    subprocess.run(["gdalwarp","-overwrite","-t_srs","EPSG:4326","-te",str(west),str(south),str(east),str(north),
                    "-ts",str(width),str(height),"-r","bilinear","-dstnodata","-9999","-ot","Float32","-of","ENVI",args.source,str(raw)],check=True)
    data = raw.read_bytes()
    if len(data) != width*height*4:
        raise SystemExit("Unexpected elevation raster size")
    # GDAL's ENVI driver writes native little-endian float32 on the supported Linux hosts.
    header = raw.with_suffix(".hdr").read_text().lower()
    if "byte order = 0" not in header:
        raise SystemExit("Expected little-endian ENVI raster")
    payload = {"version":datetime.datetime.now(datetime.timezone.utc).isoformat(),"west":west,"north":north,
               "dx":(east-west)/width,"dy":(north-south)/height,"width":width,"height":height,
               "nodata":-9999,"data":base64.b64encode(data).decode("ascii")}
    args.output.parent.mkdir(parents=True,exist_ok=True)
    tmp=args.output.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload,separators=(",",":")))
    tmp.replace(args.output)
    print(f"Saved {width} x {height}: {args.output}")
