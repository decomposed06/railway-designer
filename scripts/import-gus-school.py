#!/usr/bin/env python3
"""Import the GUS 2025/2026 school commuting matrix (aggregate, not personal data)."""
import argparse
import collections
import json
import re
from pathlib import Path
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
def code(s):
    s = str(s).strip()
    if not re.fullmatch(r'\d{7}', s) or s[-1] not in '123':
        raise ValueError(f'Nieprawidłowy TERYT gminy: {s}')
    return s

def read(path, province='02', year='2025/2026'):
    w = load_workbook(path, read_only=True, data_only=True)
    data = {}
    try:
        for kind, sheet in [('primary','Podstawowe-macierz'),('secondary','Ponadpodstawowe-macierz')]:
            counts = collections.Counter()
            for a, _, b, _, n, *_ in w[sheet].iter_rows(min_row=2, values_only=True):
                if a is None and b is None and n is None:
                    continue
                a,b = code(a),code(b)
                if type(n) is not int or n < 3 or a == b:
                    raise ValueError(f'Niepoprawna relacja GUS: {a} -> {b}: {n}')
                if a.startswith(province) or b.startswith(province):
                    counts[a,b] += n
            if not counts:
                raise ValueError(f'Brak danych: {sheet}')
            data[kind] = [[a,b,n] for (a,b),n in sorted(counts.items())]
    finally:
        w.close()
    return {'version':1,'schoolYear':year,'province':province,'source':'GUS / SIO','suppressionBelow':3,'flows':data}

def read_register(path, province='02'):
    book=load_workbook(path,read_only=True,data_only=True)
    records=[]; parents={}
    try:
        for r in book.active.iter_rows(min_row=2,values_only=True):
            if str(r[1])!=province: continue
            if r[9]==0: parents[str(r[14])]=str(r[19] or '')
            if r[9]!=1 or r[30]=='Dorośli' or type(r[49]) is not int or r[49]<0: continue
            typ=r[16]
            if typ in ('Szkoła podstawowa','Ogólnokształcąca szkoła muzyczna I stopnia'): kind='primary'
            elif typ in ('Liceum ogólnokształcące','Technikum','Branżowa szkoła I stopnia','Branżowa szkoła II stopnia','Szkoła specjalna przysposabiająca do pracy','Liceum sztuk plastycznych','Ogólnokształcąca szkoła muzyczna II stopnia'): kind='secondary'
            else: continue
            preschool=r[51] if type(r[51]) is int else 0
            records.append({'id':str(r[14]),'parentId':str(r[11] or ''),'municipality':code(r[5]),'locality':str(r[8] or ''),'name':str(r[19]),'kind':kind,'type':typ,'street':str(r[20] or ''),'house':str(r[21] or ''),'students':max(0,r[49]-preschool)})
    finally: book.close()
    for r in records: r['parentName']=parents.get(r['parentId'],'')
    if len({r['id'] for r in records})!=len(records): raise ValueError('Powtórzony numer RSPO')
    return records

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('xlsx',type=Path)
    p.add_argument('--output',type=Path,default=ROOT/'data/walbrzych/gus-school.json')
    p.add_argument('--province',default='02')
    p.add_argument('--register',type=Path,help='Wykaz SIO/RSPO z liczbą uczniów')
    p.add_argument('--year',default='2025/2026')
    a=p.parse_args()
    if not re.fullmatch(r'\d{2}',a.province): p.error('Podaj dwucyfrowy kod województwa')
    d=read(a.xlsx,a.province,a.year)
    if a.register: d['schools']=read_register(a.register,a.province);d['registerDate']='2025-09-30'
    a.output.parent.mkdir(parents=True,exist_ok=True)
    tmp=a.output.with_suffix('.tmp')
    tmp.write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    tmp.replace(a.output)
    print({k:len(v) for k,v in d['flows'].items()},a.output)

if __name__=='__main__': main()
