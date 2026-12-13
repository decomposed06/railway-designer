#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p data/walbrzych
pbf=data/walbrzych/dolnoslaskie-latest.osm.pbf
if [ ! -s "$pbf" ] || [ "${1:-}" = "--refresh" ]; then
  curl -fL --retry 3 --retry-delay 10 -o "$pbf.part" https://download.geofabrik.de/europe/poland/dolnoslaskie-latest.osm.pbf
  mv "$pbf.part" "$pbf"
fi
/usr/bin/python3 scripts/import-walbrzych-pbf.py "$pbf"
