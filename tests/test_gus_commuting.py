import importlib.util
import pathlib
import tempfile
import unittest
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('gus',pathlib.Path(__file__).parents[1]/'scripts/import-gus-commuting.py')
gus=importlib.util.module_from_spec(spec);spec.loader.exec_module(gus)
class ImportTest(unittest.TestCase):
    def test_teryt(self):
        self.assertEqual(gus.code(221033),'0221033')
        self.assertEqual(gus.code('0221034'),'0221033')
        self.assertEqual(gus.bdl_code('040212102011'),'0202011')
        self.assertIsNone(gus.bdl_code('040212102014'))
    def test_csv(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'nsp.csv';p.write_text('from;to;n\n0265011;0221034;12\n0265011;0221035;7\n')
            self.assertEqual(gus.read_matrix(p),{('0265011','0221033'):19})
            p.write_text('from;to;n\nfoo;0221034;12\n')
            with self.assertRaises(ValueError):gus.read_matrix(p)
    def test_bdl(self):
        def fake(var,*a):
            yield {'id':'040212102011','name':'test','values':[{'year':2025,'val':{72305:100,1735392:40,1735396:60}[var]}]}
        with patch.object(gus,'bdl_rows',fake):
            self.assertEqual(gus.read_bdl(2025,None)['0202011']['residentsWorking'],40)
if __name__=='__main__':unittest.main()
