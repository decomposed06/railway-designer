import importlib.util
import io
import json
import urllib.error
import urllib.parse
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
    def test_http_retry(self):
        url=gus.BASE+'data/by-variable/72305'
        error=urllib.error.HTTPError(url,500,'Internal Server Error',{},io.BytesIO(b'awaria'))
        with patch.object(gus.urllib.request,'urlopen',side_effect=[error,io.BytesIO(b'{"results":[]}')]) as request, patch.object(gus.time,'sleep') as sleep:
            self.assertEqual(gus.get_json(url),{'results':[]})
            self.assertEqual(request.call_count,2)
            sleep.assert_called_once_with(2)

    def test_long_quota_wait(self):
        url=gus.BASE+'data/by-variable/72305'
        error=urllib.error.HTTPError(url,429,'Too Many Requests',{'Retry-After':'900'},io.BytesIO(b'limit'))
        with patch.object(gus.urllib.request,'urlopen',side_effect=error) as request, patch.object(gus.time,'sleep') as sleep:
            with self.assertRaisesRegex(RuntimeError,'429.*limit.*URL:'):
                gus.get_json(url)
            self.assertEqual(request.call_count,1)
            sleep.assert_not_called()

    def test_page_resume(self):
        with tempfile.TemporaryDirectory() as d:
            cache=pathlib.Path(d)
            first={'totalRecords':11,'variableId':72305,'results':[{'id':i} for i in range(10)]}
            last={'totalRecords':11,'variableId':72305,'results':[{'id':10}]}
            with patch.object(gus,'get_json',side_effect=[first,RuntimeError('HTTP 500')]) as request,patch.object(gus.time,'sleep'):
                with self.assertRaises(RuntimeError): list(gus.bdl_rows(72305,2025,cache,page_size=10))
                q=urllib.parse.parse_qs(urllib.parse.urlparse(request.call_args_list[0].args[0]).query)
                self.assertEqual(q['unit-parent-id'],[gus.DEFAULT_PARENT])
                self.assertEqual(q['page'],['0'])
            with patch.object(gus,'get_json',return_value=last) as request,patch.object(gus.time,'sleep'):
                self.assertEqual([r['id'] for r in gus.bdl_rows(72305,2025,cache,page_size=10)],list(range(11)))
                request.assert_called_once()
                self.assertIn('page=1',request.call_args.args[0])
            with patch.object(gus,'get_json',side_effect=AssertionError('unexpected request')):
                self.assertEqual(len(list(gus.bdl_rows(72305,2025,cache,page_size=10))),11)

    def test_incomplete_page_not_cached(self):
        with tempfile.TemporaryDirectory() as d:
            cache=pathlib.Path(d)
            with patch.object(gus,'get_json',return_value={'totalRecords':11,'results':[]}):
                with self.assertRaisesRegex(RuntimeError,'niekompletna strona'):
                    list(gus.bdl_rows(72305,2025,cache,page_size=10))
            self.assertEqual(list(cache.iterdir()),[])

if __name__=='__main__':unittest.main()
