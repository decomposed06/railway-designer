#!/usr/bin/env python3
"""Extract administrative service-area polygons from the existing regional OSM PBF."""
import argparse
import json
import os
import pathlib
import subprocess
import tempfile
from datetime import datetime, timezone

import osmium

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "data/walbrzych"
COUNTIES = {"0265", "0221", "0219"}
PROVINCE = "02"


class AdministrativeAreas(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.factory = osmium.geom.GeoJSONFactory()
        self.units = {}
        self.priority = {}

    def area(self, a):
        if a.tags.get("boundary") != "administrative":
            return
        level = a.tags.get("admin_level", "")
        code = a.tags.get("teryt:terc", "").strip()
        name = a.tags.get("name", "")
        if not code.isdigit():
            return
        if level == "4" and code == PROVINCE:
            priority = 4
        elif level == "6" and code[:4] in COUNTIES and len(code) in (4, 7):
            code = code[:4]
            priority = 6
        elif level in ("7", "8") and len(code) == 7 and code[:4] in COUNTIES and code[-1] in "123":
            # admin_level 7 is the municipality. A duplicate town relation
            # with a municipal TERC code is a lower-priority fallback.
            priority = 7 if level == "7" else 1
        else:
            return
        if self.priority.get(code, 0) >= priority:
            return
        try:
            geom = json.loads(self.factory.create_multipolygon(a))
        except (RuntimeError, ValueError):
            return
        if not geom.get("coordinates"):
            return
        self.units[code] = {"type": "Feature", "id": code, "geometry": geom,
                            "properties": {"code": code, "name": name or code,
                                           "prefix": a.tags.get("name:prefix", ""),
                                           "adminLevel": int(level),
                                           "osmId": a.orig_id()}}
        self.priority[code] = priority

    def result(self):
        # Wałbrzych is simultaneously a city-municipality and a city-county.
        # Some OSM snapshots carry only its county geometry.
        if "0265" in self.units and "0265011" not in self.units:
            county = self.units["0265"]
            self.units["0265011"] = {"type": "Feature", "id": "0265011",
                                    "geometry": county["geometry"],
                                    "properties": {"code": "0265011", "name": "Wałbrzych",
                                                   "prefix": "gmina miejska",
                                                   "adminLevel": 7, "derivedFrom": "0265"}}
        missing = COUNTIES - set(self.units)
        if missing:
            raise RuntimeError("Brak kompletnych granic powiatów: " + ", ".join(sorted(missing)))
        municipalities = sum(len(c) == 7 for c in self.units)
        if municipalities < 3:
            raise RuntimeError("Brak granic gmin z kodami TERYT w PBF")
        features = [self.units[k] for k in sorted(self.units)]
        return {"type": "FeatureCollection", "metadata": {
            "source": "OpenStreetMap contributors / Geofabrik",
            "importedAt": datetime.now(timezone.utc).isoformat(),
            "municipalities": municipalities, "counties": 3,
            "provinceGeometry": PROVINCE in self.units}, "features": features}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=pathlib.Path)
    parser.add_argument("--filtered", action="store_true", help="already filtered to administrative boundary relations")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        tmp = pathlib.Path(tmp)
        source = args.pbf
        if not args.filtered:
            source = tmp / "admin.osm.pbf"
            subprocess.run(["osmium", "tags-filter", str(args.pbf),
                            "r/boundary=administrative", "-o", str(source)], check=True)
        handler = AdministrativeAreas()
        handler.apply_file(str(source), locations=True, idx="flex_mem")
        result = handler.result()
        target = tmp / "admin-boundaries.geojson"
        target.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
        target.chmod(0o644)
        os.replace(target, OUT / "admin-boundaries.geojson")
        print(json.dumps(result["metadata"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
