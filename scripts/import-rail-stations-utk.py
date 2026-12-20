#!/usr/bin/env python3
"""Import average daily passenger exchange (boardings + alightings) from UTK XLSX."""
import argparse
import json
import pathlib
import re
import tempfile
import unicodedata
import os
from openpyxl import load_workbook
from openpyxl.utils import column_index_from_string

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCE = 'https://dane.utk.gov.pl/download/7/116023/Wymianapasazerskawrazzrankingiemnastrone2024.xlsx'

def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFD', str(s or '').lower()) if not unicodedata.combining(c)).replace('ł','l')

def parse_exchange(value):
    if isinstance(value, (int,float)) and not isinstance(value,bool) and 0 <= value <= 1e7:
        return float(value), float(value), float(value)
    s = re.sub(r'[\s\u00a0\u202f]', '', norm(value)).replace(',', '.').replace('–','-').replace('—','-')
    if re.fullmatch(r'\d+(?:\.\d+)?',s):
        v=float(s); return v,v,v
    m=re.fullmatch(r'(?:<|do|ponizej)(\d+(?:\.\d+)?)',s,re.I)
    if m:
        hi=float(m[1]); return hi/2,0,hi
    m=re.fullmatch(r'(?:od)?(\d+(?:\.\d+)?)(?:-|do)(\d+(?:\.\d+)?)',s)
    if m:
        lo,hi=map(float,m.groups())
        if lo<=hi: return (lo+hi)/2,lo,hi
    raise ValueError(f'Nieznany format dobowej wymiany: {value!r}')

def extract(workbook, sheet=None, name_column=None, daily_column=None, header_row=None):
    if any(v is not None for v in (name_column,daily_column,header_row)) and not all(v is not None for v in (name_column,daily_column,header_row)):
        raise ValueError('Podaj razem --name-column, --daily-column i --header-row.')
    results=[]
    # UTK 2024 has one complete alphabetic register. The category/ranking
    # sheets repeat its entries; one of them also has a bogus 1,048,576-row
    # Excel dimension. Read the register and the explicit zero-exchange list,
    # never the ranking (which contains positions, not passenger numbers).
    canonical=next((ws for ws in workbook.worksheets if norm(ws.title).strip()=='alfabetycznie'),None)
    def zero_sheet(ws):
        return norm(ws.title).strip() in ('zatrzania bez wymiany','zatrzymania bez wymiany')
    if sheet:
        sheets=[workbook[sheet]]
    elif canonical is not None:
        sheets=[canonical] + ([] if name_column else [ws for ws in workbook.worksheets if zero_sheet(ws)])
    else:
        sheets=workbook.worksheets
    if name_column and not sheet and canonical is None and len(sheets)>1:
        raise ValueError('Przy ręcznym wskazaniu kolumn w pliku wieloarkuszowym podaj również --sheet.')
    for ws in sheets:
        found=None
        if name_column:
            found=(header_row,column_index_from_string(name_column)-1,column_index_from_string(daily_column)-1)
        else:
            daily_context=False
            for i,row in enumerate(ws.iter_rows(min_row=1,max_row=35,values_only=True),1):
                headers=[' '.join(norm(v).split()) for v in row]
                explicit_daily=lambda h: any(word in h for word in ('dobow','dzienn','dobe','dzien')) and ('wymian' in h or 'pasazer' in h) and ('zatrzyman' not in h)
                daily_context=daily_context or any(explicit_daily(h) for h in headers)
                names=[j for j,h in enumerate(headers) if ('stacj' in h or 'przystank' in h) and ('nazw' in h or h.strip() in ('stacja','stacja/przystanek','stacja / przystanek'))]
                # For the original UTK release the exchange column H omits
                # the word "daily". Its meaning is established by the register,
                # the category title, or the dedicated zero-exchange sheet.
                utk_context=ws is canonical or zero_sheet(ws) or daily_context
                has_daily_stops=any('dobow' in h and 'zatrzyman' in h for h in headers)
                daily=[j for j,h in enumerate(headers) if explicit_daily(h) or (utk_context and has_daily_stops and h=='wymiana pasazerska [liczba osob]')]
                if len(names)==1 and len(daily)==1:
                    found=(i,names[0],daily[0]);break
        if not found: continue
        i,n,d=found
        if hasattr(ws,'reset_dimensions'):
            ws.reset_dimensions()
        for rownum,row in enumerate(ws.iter_rows(min_row=i+1, values_only=True),i+1):
            name=row[n] if n<len(row) else None; value=row[d] if d<len(row) else None
            if not isinstance(name,str) or not name.strip() or norm(name).strip() in ('razem','suma','ogolem','polska') or value is None: continue
            try: daily,lo,hi=parse_exchange(value)
            except ValueError as exc: raise ValueError(f'{ws.title}, wiersz {rownum}: {exc}') from exc
            if zero_sheet(ws) and hi!=0:
                raise ValueError(f'{ws.title}, wiersz {rownum}: oczekiwano zerowej wymiany')
            results.append(dict(name=name.strip(),daily=daily,min=lo,max=hi))
    if not results: raise ValueError('Nie rozpoznano danych. Wskaż --sheet, --header-row, --name-column, --daily-column (kolumnę wymiany DOBOWEJ).')
    # Repeated identical rows (e.g. nationwide and regional sheet) are harmless;
    # conflicting names are retained for explicit ambiguity diagnosis in the UI.
    return list({(norm(r['name']),r['min'],r['max']):r for r in results}.values())

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('xlsx',type=pathlib.Path); p.add_argument('--year',type=int,default=2024)
    p.add_argument('--sheet'); p.add_argument('--name-column'); p.add_argument('--daily-column'); p.add_argument('--header-row',type=int)
    p.add_argument('--output',type=pathlib.Path,default=ROOT/'data/walbrzych/rail-passengers.json')
    a=p.parse_args()
    rows=extract(load_workbook(a.xlsx,read_only=True,data_only=True),a.sheet,a.name_column,a.daily_column,a.header_row)
    data=dict(available=True,version=1,year=a.year,source=SOURCE if a.year==2024 else a.xlsx.name,stations=rows)
    a.output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w',encoding='utf-8',dir=a.output.parent,delete=False) as f:
        json.dump(data,f,ensure_ascii=False,allow_nan=False); path=f.name
    os.chmod(path,0o644); os.replace(path,a.output)
    print(f'UTK {a.year}: {len(rows)} rekordów -> {a.output}')

if __name__=='__main__': main()
