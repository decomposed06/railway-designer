#!/usr/bin/env python3
"""Enrich imported SIO schools with exact GUGiK UUG address points (WGS84)."""
import argparse
import json
import math
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE = 'https://services.gugik.gov.pl/uug/'
# Published campus addresses independently confirmed with GUGiK address points.
# Representative building points, not calculated campus centroids.
VERIFIED_CAMPUSES = {
    # https://dobromierz.pl/szkola-podstawowa-w-roztoce.html
    ('88513', '0219032', 'roztoka', 'jana pawla ii', '7/9'):
        ([50.9593750, 16.2270094], 'GUGiK UUG nr 7 (nr 9 potwierdzony); adres szkoły 7/9 – Gmina Dobromierz'),
    # https://www.psp4.strzegom.pl/kontakt/
    ('26063', '0219063', 'strzegom', 'aleja wojska polskiego', '3-5'):
        ([50.9607632, 16.3499531], 'GUGiK UUG nr 3; adres szkoły 3-5 – PSP nr 4 Strzegom'),
}

def norm(s):
    s = str(s or '').lower().replace('ł', 'l')
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c))
    return ' '.join(re.findall(r'[a-z0-9]+', s))

def street(s):
    return re.sub(r'^(?:ul|al|pl) ', '', norm(s))

def house_number(s):
    return re.sub(r'\s+', '', str(s or '').casefold().replace('–', '-').replace('—', '-'))

def exact_point(record, reply):
    """Reject centroids, different or competing addresses and wrong municipalities.

    UUG accuracy is textual similarity to the query, not spatial precision.
    Exact structured locality, street, number and TERYT are mandatory.
    """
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
            or house_number(r.get('number')) != house_number(record['house'])
            or str(r.get('teryt'))[:6] != record['municipality'][:6]):
            continue
        try:
            lat, lon = float(r['y']), float(r['x'])
        except (TypeError, ValueError, KeyError):
            continue
        if math.isfinite(lat) and math.isfinite(lon) and 49 <= lat <= 55 and 14 <= lon <= 25:
            points.add((round(lat, 7), round(lon, 7)))
    return list(next(iter(points))) if len(points) == 1 else None

def address(r):
    name = re.sub(r'^\s*(?:ul|al|pl)\.?\s+', '', r['street'], flags=re.IGNORECASE).strip()
    house = r['house']
    # UUG understands 35B, but may return no result for 35 B.
    if re.fullmatch(r'\s*\d+\s*[a-zA-Z]?\s*', house):
        house = house_number(house).upper()
    return (r['locality']+', '+name+' '+house) if name else r['locality']+' '+house

def query(r):
    params = urllib.parse.urlencode({'request':'GetAddress','address':address(r),'srid':'4326'})
    req = urllib.request.Request(BASE+'?'+params, headers={'User-Agent':'Phototrans-Designer/SIO-address-import'})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=20) as res:
                data = json.load(res)
                if not isinstance(data, dict):
                    raise ValueError('Nieprawidłowa odpowiedź JSON GUGiK')
                return data
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or attempt == 2:
                raise
        except (OSError, ValueError):
            if attempt == 2:
                raise
        time.sleep(2**attempt)

def resolve_point(r, lookup):
    campus = VERIFIED_CAMPUSES.get((str(r.get('id')), r['municipality'], norm(r.get('locality')), street(r.get('street')), house_number(r['house'])))
    if campus:
        return campus
    point = exact_point(r, lookup(r))
    if point:
        return point, 'GUGiK UUG – dokładny punkt adresowy EPSG:4326'
    # Some SIO campuses use an address range. Only accept two confirmed
    # endpoint addresses in close proximity, without fabricating a centroid.
    match = re.fullmatch(r'(\d+)-(\d+)', house_number(r['house']))
    if match and int(match[1]) < int(match[2]):
        numbers = match.groups()
        label = 'zakres adresów'
    else:
        pair = re.fullmatch(r'\s*(\d+\s*[a-z]?)\s+(?:i|oraz)\s+(\d+\s*[a-z]?)\s*', r['house'], re.IGNORECASE)
        if not pair:
            return None, None
        numbers = tuple(house_number(n).upper() for n in pair.groups())
        if numbers[0] == numbers[1]:
            return None, None
        label = 'dwa adresy'
    ends = [{**r, 'house': num} for num in numbers]
    a, b = [exact_point(e, lookup(e)) for e in ends]
    if a and b:
        dy = (b[0]-a[0])*111_320
        dx = (b[1]-a[1])*111_320*math.cos(math.radians((a[0]+b[0])/2))
        if math.hypot(dx, dy) <= 100:
            return a, f'GUGiK UUG – {label} {r["house"]}, potwierdzone oba końce; punkt nr {ends[0]["house"]}'
    return None, None

class RequestLimit(Exception):
    pass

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
    def lookup(r):
        nonlocal attempted
        k = (r['municipality'], address(r))
        if k not in cache:
            if a.limit and attempted >= a.limit:
                raise RequestLimit
            attempted += 1
            try:
                cache[k] = query(r)
            except (OSError, ValueError) as e:
                print(f"RSPO {r['id']}: {e}", file=sys.stderr)
                cache[k] = {}
            time.sleep(.25)
        return cache[k]

    for r in schools:
        if not any(r['municipality'].startswith(m) for m in a.municipality) or r.get('position'):
            continue
        if not r.get('locality') or not r.get('house'):
            continue
        try:
            point, source = resolve_point(r, lookup)
        except RequestLimit:
            break
        if point:
            r['position'] = point
            r['positionSource'] = source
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
