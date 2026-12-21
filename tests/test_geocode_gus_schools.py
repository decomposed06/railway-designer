import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('geocode', Path(__file__).resolve().parents[1] / 'scripts/geocode-gus-schools.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class ExactAddressTests(unittest.TestCase):
    def setUp(self):
        self.school = dict(municipality='0219063', locality='Kostrza', street='ul. Stefana Żeromskiego', house='22')
        self.row = dict(city='Kostrza', street='Stefana Żeromskiego', number='22', teryt='021906', accuracy='1', x='16.2664464339992', y='50.9821841334548')
    def reply(self, *rows):
        return {'type':'address','results':{str(i):row for i,row in enumerate(rows)}}
    def test_exact_address(self):
        self.assertEqual(m.exact_point(self.school,self.reply(self.row)),[50.9821841,16.2664464])
    def test_no_centroids_or_other_municipalities(self):
        for changed in ({'number':''},{'number':'23'},{'teryt':'021905'},{'accuracy':'0.9'},{'city':'Kostrzyn'},{'x':'644000','y':'499000'}):
            self.assertIsNone(m.exact_point(self.school,self.reply({**self.row,**changed})))
    def test_ambiguous_point(self):
        self.assertIsNone(m.exact_point(self.school,self.reply(self.row,{**self.row,'x':'16.267'})))
    def test_streetless(self):
        self.assertEqual(m.exact_point(dict(municipality='0219063',locality='Jaroszów',street='',house='98'),self.reply(dict(city='Jaroszów',street=None,number='98',teryt='021906',accuracy='1',x='16.4176739533297',y='50.9882846303353'))),[50.9882846,16.417674])

if __name__ == '__main__':
    unittest.main()
