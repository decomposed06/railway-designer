#!/usr/bin/env python3
"""Import Wałbrzych from a local OSM PBF using pyosmium and osmium-tool."""
import argparse
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile
import unicodedata
from datetime import datetime, timezone
from collections import Counter
import osmium

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "data/walbrzych"

def categories(t, road=False):
    c = []
    if t.get("place") in ("city","town","village","hamlet","suburb","quarter","neighbourhood") and t.get("name"): c.append("place")
    if "building" in t: c.append("building")
    if road and "highway" in t: c.append("road")
    a = {"school":"school","kindergarten":"kindergarten","hospital":"hospital",
         "clinic":"clinic","doctors":"clinic","university":"education","college":"education"}
    if t.get("amenity") in a: c.append(a[t["amenity"]])
    if "school" not in c and t.get("amenity") not in ("kindergarten", "university", "college"):
        if t.get("building") == "school" or re.search(r"\b(?:Zespół\s+Szkół|Zespół\s+Szkolno[-– ]Przedszkolny|Liceum|Technikum|Szkoła\s+Branżowa|Szkoła\s+Podstawowa|Gimnazjum)\b", t.get("name", ""), re.IGNORECASE):
            c.append("school")
    if "shop" in t or t.get("building") == "mall": c.append("shop")
    if "office" in t or "industrial" in t or t.get("landuse") in ("industrial","commercial","retail"): c.append("workplace")
    if "public_transport" in t or t.get("highway") == "bus_stop": c.append("transit")
    # Keep physical turnbacks distinct from ordinary passenger stops.
    if t.get("highway") in ("turning_circle", "turning_loop") or t.get("amenity") == "bus_station": c.append("turnback")
    if t.get("railway") in ("station","halt"): c.append("rail")
    # Retain named institutions even if OSM has not yet tagged them as office=government.
    name = "".join(ch for ch in unicodedata.normalize("NFD", t.get("name", "").lower()) if not unicodedata.combining(ch)).replace("ł", "l")
    public_name = re.search(r"urz(ad|edu) (wojewodzki|powiatowy|miejski|miasta|gminy|dzielnicy|skarbow|pracy|stanu cywilnego)|starostwo|\b(zus|krus|nfz|pup|bom|usc)\b|zaklad ubezpieczen spolecznych|kasa rolniczego ubezpieczenia spolecznego|narodowy fundusz zdrowia|prokuratur|\bsad (rejonowy|okregowy|apelacyjny|administracyjny|wojewodzki|najwyzszy|w\b)|wydzial komunikacji|rejestracja pojazdow|prawa jazdy|biuro obslugi (mieszkancow|mieszkanca|interesantow)|centrum obslugi mieszkanc|wydzial spraw obywatelskich|spraw cudzoziemcow|wydzial paszportow|punkt paszportow|biuro paszportow|izba administracji skarbowej", name)
    if t.get("office") in ("government","administrative","tax") or t.get("government") not in (None,"","no") or t.get("amenity") in ("townhall","public_building","courthouse") or (public_name and not any(k in t for k in ('highway','public_transport','railway','place','shop')) and t.get('amenity') not in ('bus_station','parking','clinic','doctors','hospital','restaurant','cafe')): c.append("office")
    if t.get("tourism") in ("attraction","museum","gallery","alpine_hut") or re.search(r"zamek\s+książ|andrzejówka|stara\s+kopalnia|muzeum\s+porcelany", t.get("name",""), re.IGNORECASE): c.append("tourism")
    return c

class Boundary(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.geometries = {}
        self.factory = osmium.geom.GeoJSONFactory()
    def area(self, a):
        if a.tags.get("boundary") != "administrative": return
        code = a.tags.get("teryt:terc", "")
        name = a.tags.get("name", "").lower()
        level = a.tags.get("admin_level", "")
        key = None
        if code in ("0265", "0265011") or (name == "wałbrzych" and level == "6"): key = "city"
        elif code == "0221" or (name == "powiat wałbrzyski" and level == "6"): key = "walbrzyski"
        elif code == "0219" or (name == "powiat świdnicki" and level == "6"): key = "swidnicki"
        if key and (key not in self.geometries or level == "6"):
            self.geometries[key] = json.loads(self.factory.create_multipolygon(a))

class Features(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.features = {}
        self.factory = osmium.geom.GeoJSONFactory()
    def add(self, ident, tags, geom, road=False, nodes=None):
        t = dict(tags)
        c = categories(t, road)
        if not c: return
        props = {"categories":c,"tags":t,"approximate":False}
        if nodes is not None: props["nodeIds"] = nodes
        self.features[ident] = {"type":"Feature","id":ident,"geometry":geom,"properties":props}
    def node(self, n):
        if categories(n.tags) and n.location.valid():
            self.add(f"node/{n.id}", n.tags, {"type":"Point","coordinates":[n.location.lon,n.location.lat]})
    def way(self, w):
        if not categories(w.tags, True): return
        if not all(n.location.valid() for n in w.nodes): return
        coords = [[n.lon,n.lat] for n in w.nodes]
        if len(coords)<2: return
        polygon = len(coords)>=4 and coords[0]==coords[-1] and "highway" not in w.tags
        geom = {"type":"Polygon","coordinates":[coords]} if polygon else {"type":"LineString","coordinates":coords}
        self.add(f"way/{w.id}",w.tags,geom,True,[n.ref for n in w.nodes] if "highway" in w.tags else None)
    def area(self, a):
        if not categories(a.tags) or "highway" in a.tags: return
        try: geom=json.loads(self.factory.create_multipolygon(a))
        except (RuntimeError, ValueError): return
        self.add(f"{'way' if a.from_way() else 'relation'}/{a.orig_id()}",a.tags,geom)

def main():
    p=argparse.ArgumentParser()
    p.add_argument("pbf",type=pathlib.Path)
    p.add_argument("--boundary",type=pathlib.Path,help="Optional GeoJSON polygon or multipolygon instead of automatic city boundary")
    args=p.parse_args()
    OUT.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        tmp=pathlib.Path(tmp)
        admin = None
        if args.boundary:
            boundary=args.boundary.resolve()
        else:
            print("Extracting administrative boundaries...",flush=True)
            admin=tmp/"admin.osm.pbf"
            subprocess.run(["osmium","tags-filter",str(args.pbf),"r/boundary=administrative","-o",str(admin)],check=True)
            b=Boundary()
            b.apply_file(str(admin),locations=True,idx="flex_mem")
            missing = {"city","walbrzyski","swidnicki"} - b.geometries.keys()
            if missing: raise RuntimeError("Missing boundaries: "+", ".join(sorted(missing))+"; supply --boundary")
            polygons = []
            for key, geom in b.geometries.items():
                print("Boundary:", key, flush=True)
                polygons.extend(geom["coordinates"] if geom["type"]=="MultiPolygon" else [geom["coordinates"]])
            boundary=tmp/"boundary.geojson"
            boundary.write_text(json.dumps({"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"MultiPolygon","coordinates":polygons}}]}))
        print("Extracting region with complete ways...",flush=True)
        city=tmp/"city.osm.pbf"
        subprocess.run(["osmium","extract","-p",str(boundary),"-s","smart",str(args.pbf),"-o",str(city)],check=True)
        print("Building GeoJSON...",flush=True)
        f=Features()
        f.apply_file(str(city),locations=True,idx="flex_mem")
        counts=Counter(c for feature in f.features.values() for c in feature["properties"]["categories"])
        if not counts["building"] or not counts["road"]: raise RuntimeError("Missing essential city data")
        result={"type":"FeatureCollection","metadata":{"city":"Wałbrzych i powiaty wałbrzyski oraz świdnicki","source":"OpenStreetMap contributors / Geofabrik","importedAt":datetime.now(timezone.utc).isoformat(),"counts":dict(counts)},"features":list(f.features.values())}
        target=tmp/"osm.geojson"
        with target.open("w") as stream: json.dump(result,stream,ensure_ascii=False,separators=(",",":"))
        target.chmod(0o644)
        os.replace(target,OUT/"osm.geojson")
        print(json.dumps(counts,ensure_ascii=False,indent=2))
        print("Exporting geographic SVG background...",flush=True)
        try:
            subprocess.run([sys.executable,str(ROOT/"scripts/import-walbrzych-topography.py"),str(city),"--regional"],check=True)
        except subprocess.CalledProcessError:
            print("WARNING: additional SVG background unavailable; run import-walbrzych-topography.py separately",flush=True)
        print("Exporting administrative service areas...",flush=True)
        command=[sys.executable,str(ROOT/"scripts/import-admin-boundaries.py"),str(admin if admin else args.pbf)]
        if admin: command.append("--filtered")
        # Do not lose a successful OSM import if the jurisdiction file cannot be built.
        try: subprocess.run(command,check=True)
        except subprocess.CalledProcessError: print("WARNING: administrative areas unavailable; run import-admin-boundaries.py separately",flush=True)
if __name__=="__main__": main()
