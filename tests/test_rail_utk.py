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
    def test_no_guessing(self):
        w=Workbook();w.active.append(['Nazwa stacji','Roczna wymiana pasażerska']);w.active.append(['A',10000])
        with self.assertRaises(ValueError): m.extract(w)

if __name__=='__main__': unittest.main()
