import importlib.util
import pathlib
import tempfile
import unittest
from openpyxl import Workbook, load_workbook

spec=importlib.util.spec_from_file_location('rail_import',pathlib.Path(__file__).resolve().parents[1]/'scripts/import-rail-stations-utk.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class TestUTK(unittest.TestCase):
    def test_ranges(self):
        for v,expected in [(100,(100,100,100)),('1 000–1 499',(1249.5,1000,1499)),('poniżej 10',(5,0,10)),('0',(0,0,0)),('od 100 do 199',(149.5,100,199))]:
            self.assertEqual(m.parse_exchange(v),expected)
        with self.assertRaises(ValueError): m.parse_exchange('brak danych')
    def test_workbook(self):
        w=Workbook();s=w.active;s.append(['Tytuł']);s.append(['Ranking','Nazwa stacji/przystanku','Średnia dobowa wymiana pasażerska']);s.append([1,'Wałbrzych Centrum','1 000–1 499']);s.append([2,'Świebodzice',300]);s.append([3,'ogółem',1700])
        with tempfile.TemporaryDirectory() as d:
            path=pathlib.Path(d)/'data.xlsx';w.save(path)
            rows=m.extract(load_workbook(path,read_only=True,data_only=True));self.assertEqual(len(rows),2);self.assertEqual(rows[0]['daily'],1249.5)
            self.assertEqual(rows,m.extract(load_workbook(path,read_only=True,data_only=True),s.title,'B','C',2))
    def test_original_utk_layout(self):
        w=Workbook()
        header=['nazwa stacji','długość geograficzna','szerokośc geograficzna','linie kolejowe','województwo','powiat','gmina','wymiana pasażerska\n[liczba osób]','średnia dobowa liczba zatrzymań','średnia liczba pasażerów na 1 zatrzymanie']
        def row(name,value): return [name,16.3,50.8,'274','Dolnośląskie','powiat Wałbrzych','Wałbrzych',value,53,30]
        s=w.active;s.title='Dane podstawowe';s.append(['Dobowa wymiana pasażerska']);s.append(['Stacje o dobowej wymianie pasażerskiej powyżej 1000 osób']);s.append(['Wałbrzych Miasto',1400])
        repeated=w.create_sheet('poniżej 1000 2024');repeated.append(['Stacje o dobowej wymianie pasażerskiej poniżej 1000 osób']);repeated.append(header);repeated.append(row('Wałbrzych Centrum','500 - 699'));repeated.append(row('Nie z rejestru','20 - 49'))
        alpha=w.create_sheet('Alfabetycznie');alpha.append(header);alpha.append(row('Wałbrzych Centrum','500 - 699'));alpha.append(row('Wałbrzych Miasto',1400));alpha.append(row('Świdnica Miasto','2 000 - 3 000'))
        zero=w.create_sheet('zatrzania bez wymiany');zero.append(header);zero.append(row('Zawidów',0))
        missing=w.create_sheet('stacje bez danych');missing.append(header[:7]);missing.append(row('Brak danych',None)[:7])
        ranking=w.create_sheet('Ranking 2024');ranking.append(['Suma końcowa',None]);ranking.append(['Wałbrzych Miasto',1])
        with tempfile.TemporaryDirectory() as d:
            path=pathlib.Path(d)/'utk.xlsx';w.save(path)
            with_data=load_workbook(path,read_only=True,data_only=True)
            actual=m.extract(with_data)
            self.assertEqual({r['name']:r['daily'] for r in actual},{'Wałbrzych Centrum':599.5,'Wałbrzych Miasto':1400,'Świdnica Miasto':2500,'Zawidów':0})
            self.assertEqual(len(m.extract(with_data,'Alfabetycznie')),3)
            self.assertEqual(len(m.extract(with_data,'poniżej 1000 2024')),2)
            with self.assertRaises(ValueError): m.extract(with_data,'Ranking 2024')
            with_data.close()
    def test_no_guessing(self):
        w=Workbook();w.active.append(['Nazwa stacji','Roczna wymiana pasażerska']);w.active.append(['A',10000])
        with self.assertRaises(ValueError): m.extract(w)

if __name__=='__main__': unittest.main()
