#!/usr/bin/env python3
"""Enrich imported SIO schools with exact GUGiK UUG address points (WGS84)."""
import argparse
import json
import math
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

BASE = 'https://services.gugik.gov.pl/uug/'

def norm(s):
    s = str(s or '').lower().replace('ł', 'l')
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c))
    return ' '.join(re.findall(r'[a-z0-9]+', s))

def street(s):
    return re.sub(r'^(?:ul|al|pl) ', '', norm(s))

def exact_point(record, reply):
    """Reject centroids, fuzzy or competing addresses and wrong municipalities."""
    if reply.get('type') != 'address' or not record.get('house'):
        return None
    results = reply.get('results', {})
    if not isinstance(results, (dict, list)):
        return None
    rows = results.values() if isinstance(results, dict) else results
    points = set()
    for r in rows:
        if not isinstance(r, dict):
            continue
        if (norm(r.get('city')) != norm(record.get('locality'))
            or street(r.get('street')) != street(record.get('street'))
            or norm(r.get('number')) != norm(record['house'])
            or str(r.get('teryt'))[:6] != record['municipality'][:6]
            or str(r.get('accuracy')) not in ('1', '1.0')):
            continue
        try:
            lat, lon = float(r['y']), float(r['x'])
        except (TypeError, ValueError, KeyError):
            continue
        if math.isfinite(lat) and math.isfinite(lon) and 49 <= lat <= 55 and 14 <= lon <= 25:
            points.add((round(lat, 7), round(lon, 7)))
    return list(next(iter(points))) if len(points) == 1 else None

def address(r):
    return (r['locality']+', '+r['street']+' '+r['house']) if r['street'] else r['locality']+' '+r['house']

def query(r):
    params = urllib.parse.urlencode({'request':'GetAddress','address':address(r),'srid':'4326'})
    req = urllib.request.Request(BASE+'?'+params, headers={'User-Agent':'Phototrans-Designer/SIO-address-import'})
    with urllib.request.urlopen(req, timeout=20) as res:
        return json.load(res)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('input', type=Path)
    p.add_argument('--output', type=Path, help='Default: atomically update input file')
    p.add_argument('--municipality', action='append', required=True, help='TERYT code or prefix, repeatable (e.g. 0219)')
    p.add_argument('--limit', type=int, default=0, help='Maximum uncached address requests, 0 = unlimited')
    a = p.parse_args()
    if any(not re.fullmatch(r'\d{2,7}', m) for m in a.municipality) or a.limit < 0:
        p.error('Nieprawidłowy TERYT lub limit')
    d = json.loads(a.input.read_text(encoding='utf8'))
    schools = d.get('schools')
    if not isinstance(schools, list):
        p.error('Brak wykazu SIO w pliku wejściowym')
    cache = {}; added = failed = attempted = 0
    for r in schools:
        if not any(r['municipality'].startswith(m) for m in a.municipality) or r.get('position'):
            continue
        if not r.get('locality') or not r.get('house'):
            continue
        k = (r['municipality'], address(r))
        if k not in cache:
            if a.limit and attempted >= a.limit:
                break
            attempted += 1
            try:
                cache[k] = query(r)
            except (OSError, ValueError) as e:
                print(f"RSPO {r['id']}: {e}", file=sys.stderr)
                cache[k] = {}
            time.sleep(.25)
        point = exact_point(r, cache[k])
        if point:
            r['position'] = point
            r['positionSource'] = 'GUGiK UUG – dokładny punkt adresowy EPSG:4326'
            added += 1
        else:
            failed += 1
            print(f"RSPO {r['id']}: bez jednoznacznego punktu – {address(r)}", file=sys.stderr)
    output = a.output or a.input
    tmp = output.with_suffix(output.suffix+'.tmp')
    tmp.write_text(json.dumps(d, ensure_ascii=False, separators=(',',':')),encoding='utf8')
    tmp.replace(output)
    print(f'Dodano lokalizacje: {added}; bez dopasowania: {failed}; zapytania: {attempted}; {output}')

if __name__ == '__main__':
    main()
