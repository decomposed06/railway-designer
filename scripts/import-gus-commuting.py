#!/usr/bin/env python3
"""Import BDL 2025 margins and NSP 2021 intermunicipal commuting into the regional model."""
import argparse, csv, json, os, re, time, urllib.parse, urllib.request, urllib.error, tempfile, sys
from pathlib import Path
from datetime import datetime, timezone

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'data/walbrzych/gus-commuting.json'
BASE='https://bdl.stat.gov.pl/api/v1/'
DEFAULT_PARENT='030200000000'  # województwo dolnośląskie, ID BDL
DEFAULT_PAGE_SIZE=100
VARIABLES={'population':72305,'residentsWorking':1735392,'workplaceWorkers':1735396}
MATRIX_URL='https://stat.gov.pl/download/gfx/portalinformacyjny/pl/defaultaktualnosci/6536/9/2/1/macierz_przeplywow_ludnosci_zwiazanych_z_zatrudnieniem.xlsx'

def code(value):
    s=str(value).strip()
    if re.fullmatch(r'\d+\.0',s): s=s[:-2]
    if not re.fullmatch(r'\d{6,7}',s): raise ValueError(f'Nieprawidłowy TERYT: {value!r}')
    s=s.zfill(7)
    if s[-1] in '45': s=s[:-1]+'3'
    if s[-1] not in '123': raise ValueError(f'Nieobsługiwany rodzaj gminy: {s}')
    return s

def bdl_code(value):
    s=str(value)
    if not re.fullmatch(r'\d{12}',s) or s[-1] not in '123': return None
    return code(s[2:4]+s[7:12])

def get_json(url):
    headers={'User-Agent':'Phototrans Designer GUS import/1.1','Accept':'application/json'}
    if os.environ.get('BDL_API_KEY'): headers['X-ClientId']=os.environ['BDL_API_KEY']
    for attempt in range(4):
        delay=2**(attempt+1)
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=45) as r:
                result=json.load(r)
            if not isinstance(result,dict) or 'errorResult' in result:
                raise RuntimeError(f'BDL: nieprawidłowa odpowiedź: {str(result)[:600]}; URL: {url}')
            return result
        except urllib.error.HTTPError as e:
            with e:
                body=e.read(2048).decode('utf-8',errors='replace').strip()
            message=f'BDL HTTP {e.code}: {body or e.reason}; URL: {url}'
            retry_after=e.headers.get('Retry-After') if e.headers else None
            if retry_after:
                try: delay=max(delay,int(retry_after))
                except ValueError: delay=61  # nie ponawiaj przed terminem wskazanym przez serwer
            if e.code not in (429,500,502,503,504) or attempt==3 or delay>60:
                raise RuntimeError(message+'; ponowne uruchomienie zachowa pobrane strony.') from e
        except (urllib.error.URLError,TimeoutError,ConnectionError,json.JSONDecodeError) as e:
            message=f'BDL: {e}; URL: {url}'
            if attempt==3: raise RuntimeError(message+'; ponowne uruchomienie zachowa pobrane strony.') from e
        print(f'{message}; próba {attempt+2}/4 za {delay} s',file=sys.stderr,flush=True)
        time.sleep(delay)

def valid_page(data,var,page,page_size):
    if not isinstance(data,dict) or not isinstance(data.get('results'),list) or 'errorResult' in data:
        raise ValueError('brak poprawnej listy results')
    if 'variableId' in data and int(data['variableId'])!=var:
        raise ValueError('inna zmienna')
    rows=data['results']
    total=data.get('totalRecords')
    if len(rows)>page_size or (total is not None and len(rows)!=max(0,min(page_size,int(total)-page*page_size))):
        raise ValueError('niekompletna strona')
    return rows

def bdl_rows(var,year,cache,parent=DEFAULT_PARENT,page_size=DEFAULT_PAGE_SIZE):
    page=0
    expected_total=None
    while True:
        params={'format':'json','unit-level':6,'year':year,'page-size':page_size,'page':page}
        if parent: params['unit-parent-id']=parent
        # Zachowaj zgodność ze starym cache dla zapytań o rozmiarze 100.
        suffix='' if page_size==100 else f'-size{page_size}'
        name=cache/f'{var}-{year}-{parent or "PL"}-{page}{suffix}.json'
        data=None
        if name.exists():
            try:
                data=json.loads(name.read_text())
                valid_page(data,var,page,page_size)
            except (ValueError,TypeError):
                data=None
        if data is None:
            url=BASE+f'data/by-variable/{var}?'+urllib.parse.urlencode(params)
            data=get_json(url)
            try: valid_page(data,var,page,page_size)
            except (ValueError,TypeError) as e:
                raise RuntimeError(f'BDL: {e}; URL: {url}') from e
            with tempfile.NamedTemporaryFile(mode='w',encoding='utf8',dir=cache,delete=False) as f:
                json.dump(data,f,ensure_ascii=False); tmp=f.name
            os.replace(tmp,name)
            time.sleep(.5)
        rows=data['results']
        total=data.get('totalRecords')
        if total is not None:
            total=int(total)
            if expected_total is not None and total!=expected_total:
                raise RuntimeError(f'BDL: zmieniła się liczba rekordów zmiennej {var}; użyj nowego --cache.')
            expected_total=total
        print(f'BDL {var}: strona {page+1}, {len(rows)} rekordów (łącznie {total if total is not None else "?"})',file=sys.stderr,flush=True)
        yield from rows
        if not rows or (total is not None and (page+1)*page_size>=total) or (total is None and len(rows)<page_size): break
        page+=1

def read_bdl(year,cache,parent=DEFAULT_PARENT,page_size=DEFAULT_PAGE_SIZE):
    units={}
    for field,var in VARIABLES.items():
        for row in bdl_rows(var,year,cache,parent,page_size):
            k=bdl_code(row.get('id'))
            if not k or not k.startswith('02'): continue
            values=[v for v in row.get('values',[]) if str(v.get('year'))==str(year) and isinstance(v.get('val'),(float,int)) and v['val']>=0]
            if len(values)!=1: continue
            u=units.setdefault(k,{'name':row.get('name',k)})
            if field in u: raise RuntimeError('Powtórzony TERYT BDL: '+k)
            u[field]=values[0]['val']
    return {k:v for k,v in units.items() if all(x in v for x in VARIABLES) and v['population']>0}

def read_matrix(path,sheet=None,columns='A,B,C',skip=1):
    if path.suffix.lower()=='.xlsx':
        from openpyxl import load_workbook
        from openpyxl.utils.cell import column_index_from_string
        book=load_workbook(path,read_only=True,data_only=True)
        if not sheet: raise ValueError('Podaj --sheet; najpierw użyj --inspect.')
        indices=[column_index_from_string(x.strip().upper())-1 for x in columns.split(',')]
        if len(indices)!=3: raise ValueError('Podaj trzy kolumny: zamieszkanie, praca, liczba.')
        rows=book[sheet].iter_rows(values_only=True)
    else:
        with path.open(encoding='utf-8-sig',newline='') as f:
            dialect=csv.Sniffer().sniff(f.read(4096),delimiters=';,\t');f.seek(0)
            rows=list(csv.reader(f,dialect));indices=[0,1,2]
    result={}
    for i,r in enumerate(rows):
        if i<skip or not any(v is not None and str(v).strip() for v in r): continue
        try:
            a,b,n=(r[j] for j in indices);a=code(a);b=code(b)
            if str(n).strip() in ('','-','.','x','X','None'): continue
            n=float(str(n).replace(' ','').replace(',','.'))
            if not n.is_integer() or n<0: raise ValueError('liczba pracowników')
        except (ValueError,TypeError,IndexError) as e:
            raise ValueError(f'Wiersz {i+1}: {e}; sprawdź --columns/--skip i arkusz') from e
        if a==b or n==0: continue
        result[a,b]=result.get((a,b),0)+int(n)
    if not result: raise ValueError('Brak relacji międzygminnych w pliku.')
    return result

def inspect(path):
    from openpyxl import load_workbook
    b=load_workbook(path,read_only=True,data_only=True)
    for s in b:
        print(s.title)
        for i,r in enumerate(s.iter_rows(max_row=12,values_only=True),1): print(i, list(r)[:16])

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--year',type=int,default=2025);p.add_argument('--parent-id',default=DEFAULT_PARENT,help='ID BDL jednostki nadrzędnej (domyślnie Dolnośląskie)')
    p.add_argument('--page-size',type=int,choices=(10,20,50,100),default=DEFAULT_PAGE_SIZE)
    p.add_argument('--cache',type=Path,default=ROOT/'cache/gus-commuting')
    p.add_argument('--output',type=Path,default=OUT)
    p.add_argument('--matrix',type=Path);p.add_argument('--sheet');p.add_argument('--columns',default='A,B,C');p.add_argument('--skip',type=int,default=1)
    p.add_argument('--inspect',type=Path);p.add_argument('--bdl-csv',type=Path,help='CSV: teryt,name,population,residentsWorking,workplaceWorkers')
    a=p.parse_args()
    if a.inspect: inspect(a.inspect);return
    a.cache.mkdir(parents=True,exist_ok=True)
    if a.bdl_csv:
        with a.bdl_csv.open(encoding='utf-8-sig',newline='') as f:
            units={code(r['teryt']):{'name':r['name'],**{k:int(r[k]) for k in VARIABLES}} for r in csv.DictReader(f)}
    else: units=read_bdl(a.year,a.cache,a.parent_id,a.page_size)
    if not units or any(v['population']<=0 or v['residentsWorking']<0 or v['workplaceWorkers']<0 or v['residentsWorking']>v['population'] for v in units.values()): raise RuntimeError('Brak poprawnych marginesów BDL')
    matrix=read_matrix(a.matrix,a.sheet,a.columns,a.skip) if a.matrix else {}
    flows=[[x,y,n] for (x,y),n in sorted(matrix.items()) if x in units or y in units]
    if a.matrix and not flows: raise RuntimeError('Macierz nie zawiera relacji dla jednostek BDL')
    result={'version':1,'year':a.year,'matrixYear':2021 if a.matrix else None,'source':'GUS BDL; NSP 2021' if a.matrix else 'GUS BDL','importedAt':datetime.now(timezone.utc).isoformat(),'variables':VARIABLES,'units':units,'flows':flows}
    a.output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w',encoding='utf8',dir=a.output.parent,delete=False) as f:
        json.dump(result,f,ensure_ascii=False,separators=(',',':')); tmp=f.name
    os.chmod(tmp,0o644);os.replace(tmp,a.output)
    print(f'Zapisano {len(units)} gmin, {len(flows)} relacji: {a.output}')

if __name__=='__main__':
    try: main()
    except (RuntimeError,ValueError) as e:
        sys.exit(f'Nie ukończono importu: {e}')
