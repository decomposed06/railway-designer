#!/usr/bin/env python3
"""Build a separate, compact OSM background for the geographic SVG export.

Usage: python3 scripts/import-walbrzych-topography.py /path/to/region.osm.pbf
       python3 scripts/import-walbrzych-topography.py /path/to/already-regional.osm.pbf --regional

The existing demand/population data are not changed.
"""
import argparse
from collections import Counter
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import subprocess
import tempfile

import osmium

OUT = Path(__file__).resolve().parents[1] / "data/walbrzych"
COUNTIES = {"0265", "0221", "0219"}
FILTERS = [
    "wr/natural=wood,water,grassland,scrub,heath,wetland,bay",
    "wr/landuse=forest,grass,meadow,recreation_ground,village_green,cemetery,orchard,residential,industrial,commercial,retail,railway,reservoir,basin",
    "wr/leisure=park,garden,nature_reserve,recreation_ground",
    "wr/water", "w/waterway=river,stream,canal,ditch,drain",
    "w/railway=rail,light_rail,narrow_gauge,tram",
]


def classify(t):
    if t.get("natural") in ("water", "bay") or t.get("water") or t.get("landuse") in ("reservoir", "basin"):
        return "water"
    if t.get("waterway") in ("river", "stream", "canal", "ditch", "drain"):
        return "waterway"
    if t.get("natural") == "wood" or t.get("landuse") == "forest":
        return "forest"
    if (t.get("leisure") in ("park", "garden", "nature_reserve", "recreation_ground")
            or t.get("landuse") in ("grass", "meadow", "recreation_ground", "village_green", "cemetery", "orchard")
            or t.get("natural") in ("grassland", "scrub", "heath", "wetland")):
        return "green"
    if t.get("landuse") in ("residential", "industrial", "commercial", "retail", "railway"):
        return "urban"
    if t.get("railway") in ("rail", "light_rail", "narrow_gauge", "tram"):
        return "rail"
    return None


class Topography(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.factory = osmium.geom.GeoJSONFactory()
        self.features = {}

    def add(self, ident, tags, geometry):
        keys = ("natural", "landuse", "leisure", "water", "waterway", "railway", "name")
        props = {"tags": {k: tags[k] for k in keys if k in tags}}
        self.features[ident] = {"type": "Feature", "id": ident, "geometry": geometry, "properties": props}

    def way(self, w):
        kind = classify(w.tags)
        if kind not in ("rail", "waterway") or not all(n.location.valid() for n in w.nodes):
            return
        coords = [[round(n.lon, 6), round(n.lat, 6)] for n in w.nodes]
        if len(coords) >= 2:
            self.add(f"way/{w.id}", w.tags, {"type": "LineString", "coordinates": coords})

    def area(self, a):
        if classify(a.tags) not in ("forest", "green", "urban", "water"):
            return
        try:
            geom = json.loads(self.factory.create_multipolygon(a))
        except (RuntimeError, ValueError):
            return
        self.add(f"{'way' if a.from_way() else 'relation'}/{a.orig_id()}", a.tags, geom)


def county_bbox():
    data = json.loads((OUT / "admin-boundaries.geojson").read_text())
    b = [180, 90, -180, -90]
    for f in data["features"]:
        if str(f["properties"].get("code")) not in COUNTIES:
            continue
        coords = f["geometry"]["coordinates"]
        parts = coords if f["geometry"]["type"] == "MultiPolygon" else [coords]
        for polygon in parts:
            for ring in polygon:
                for lon, lat in ring:
                    b = [min(b[0], lon), min(b[1], lat), max(b[2], lon), max(b[3], lat)]
    if b[0] >= b[2] or b[1] >= b[3]:
        raise RuntimeError("Brak granic powiatów. Podaj --bbox lon_min,lat_min,lon_max,lat_max lub --regional.")
    return ",".join(str(round(v + (-.03 if i < 2 else .03), 6)) for i, v in enumerate(b))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    area = parser.add_mutually_exclusive_group()
    area.add_argument("--regional", action="store_true", help="PBF contains the desired region only")
    area.add_argument("--bbox", help="lon_min,lat_min,lon_max,lat_max (defaults to county bounds)")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        tmp = Path(tmp)
        source = args.pbf.resolve()
        if not args.regional:
            try:
                bbox = args.bbox or county_bbox()
            except FileNotFoundError as e:
                raise RuntimeError("Brak admin-boundaries.geojson. Podaj --bbox lub --regional.") from e
            regional = tmp / "regional.osm.pbf"
            subprocess.run(["osmium", "extract", "-b", bbox, "-s", "smart", str(source), "-o", str(regional)], check=True)
            source = regional
        filtered = tmp / "topography.osm.pbf"
        subprocess.run(["osmium", "tags-filter", str(source), *FILTERS, "-o", str(filtered)], check=True)
        handler = Topography()
        handler.apply_file(str(filtered), locations=True, idx="flex_mem")
        counts = Counter(classify(f["properties"]["tags"]) for f in handler.features.values())
        if not handler.features:
            raise RuntimeError("Brak danych topograficznych w PBF")
        data = {"type": "FeatureCollection", "metadata": {
            "source": "OpenStreetMap contributors / Geofabrik", "importedAt": datetime.now(timezone.utc).isoformat(),
            "counts": dict(counts)}, "features": list(handler.features.values())}
        target = tmp / "topography.geojson"
        with target.open("w") as stream:
            json.dump(data, stream, ensure_ascii=False, separators=(",", ":"))
        target.chmod(0o644)
        os.replace(target, OUT / "topography.geojson")
        print(json.dumps(data["metadata"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
