import importlib.util
import unittest
from unittest.mock import patch
import io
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
        for changed in ({'number':''},{'number':'23'},{'teryt':'021905'},{'city':'Kostrzyn'},{'x':'644000','y':'499000'}):
            self.assertIsNone(m.exact_point(self.school,self.reply({**self.row,**changed})))
    def test_query_prefix_and_text_similarity(self):
        self.assertEqual(m.address(self.school),'Kostrza, Stefana Żeromskiego 22')
        self.assertEqual(m.exact_point(self.school,self.reply({**self.row,'accuracy':'0.875'})),[50.9821841,16.2664464])
    def test_range(self):
        school = {**self.school,'house':'22–24'}
        def lookup(r):
            if r['house']=='22':
                return self.reply(self.row)
            if r['house']=='24':
                return self.reply({**self.row,'number':'24','x':'16.2665'})
            return self.reply()
        point, source = m.resolve_point(school,lookup)
        self.assertEqual(point,[50.9821841,16.2664464])
        self.assertIn('zakres',source)
        self.assertIsNone(m.resolve_point(school,lambda r: lookup(r) if r['house']!='24' else self.reply())[0])
        self.assertIsNone(m.resolve_point(school,lambda r: lookup(r) if r['house']!='24' else self.reply({**self.row,'number':'24','x':'16.29'}))[0])
    def test_distinct_number_punctuation(self):
        self.assertIsNone(m.exact_point({**self.school,'house':'22-24'},self.reply({**self.row,'number':'22/24'})))
    def test_two_building_numbers(self):
        school = dict(municipality='0265011', locality='Wałbrzych', street='Armii Krajowej', house='35A i 35 B')
        a = dict(city='Wałbrzych',street='Armii Krajowej',number='35A',teryt='026501',x='16.2855519925685',y='50.7851835998518')
        b = {**a,'number':'35B','x':'16.2858029274427','y':'50.7854408346382'}
        def lookup(r):
            return self.reply(a) if r['house']=='35A' else self.reply(b) if r['house']=='35B' else self.reply()
        point, source = m.resolve_point(school,lookup)
        self.assertEqual(point,[50.7851836,16.285552])
        self.assertIn('dwa adresy',source)
        self.assertEqual(m.address({**school,'house':'35 B'}),'Wałbrzych, Armii Krajowej 35B')
        self.assertIsNone(m.resolve_point(school,lambda r: lookup(r) if r['house']!='35B' else self.reply())[0])
        self.assertIsNone(m.resolve_point(school,lambda r: lookup(r) if r['house']!='35B' else self.reply({**b,'x':'16.30'}))[0])
    def test_verified_campuses(self):
        for r, expected in [
            (dict(id='88513',municipality='0219032',locality='Roztoka',street='ul. Jana Pawła II',house='7/9'),[50.9593750,16.2270094]),
            (dict(id='26063',municipality='0219063',locality='Strzegom',street='ul. Aleja Wojska Polskiego',house='3-5'),[50.9607632,16.3499531]),
        ]:
            self.assertEqual(m.resolve_point(r,lambda _: self.fail('unexpected request'))[0],expected)
            self.assertIsNone(m.resolve_point({**r,'id':'other'},lambda _: self.reply())[0])
    def test_retry_invalid_json(self):
        with patch.object(m.urllib.request,'urlopen',side_effect=[io.BytesIO(b''),io.BytesIO(b'{"type":"address"}')]) as request, patch.object(m.time,'sleep'):
            self.assertEqual(m.query(self.school),{'type':'address'})
            self.assertEqual(request.call_count,2)
    def test_ambiguous_point(self):
        self.assertIsNone(m.exact_point(self.school,self.reply(self.row,{**self.row,'x':'16.267'})))
    def test_streetless(self):
        self.assertEqual(m.exact_point(dict(municipality='0219063',locality='Jaroszów',street='',house='98'),self.reply(dict(city='Jaroszów',street=None,number='98',teryt='021906',accuracy='1',x='16.4176739533297',y='50.9882846303353'))),[50.9882846,16.417674])

if __name__ == '__main__':
    unittest.main()
