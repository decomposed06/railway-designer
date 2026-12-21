import importlib.util
import pathlib
import math
import unittest

spec = importlib.util.spec_from_file_location("solver", pathlib.Path(__file__).resolve().parents[1] / "scripts/solve-bus-corridors.py")
solver = importlib.util.module_from_spec(spec)
spec.loader.exec_module(solver)

def opts(km):
    return [dict(type=t,interval=i,capacity=cap*60/i if i else 0,
                 cost=(math.ceil((km/25*60+10)/i)*(1+.25*c)+km*60/i*c/25) if i else 0)
            for t,cap,c in (("mini",22.5,.65),("solo",60,1),("articulated",90,1.35))
            for i in [0,*solver.TACTS]]

class ScheduleTest(unittest.TestCase):
    def model(self,groups,plans=None,lines=1):
        plans=plans or [dict(line=l,length=3,oneWay=False,circular=False) for l in range(lines)]
        masks=[[-1]*24 for _ in range(lines)]
        for h,n,alts in groups:
            for p,i,j in alts:
                masks[plans[p]["line"]][h]=1
        return dict(scheduled=True,options=[opts(20)]*lines,plans=plans,groups=groups,
                    periods=masks,lineDirections=[2]*lines,automaticFleet=[True]*lines,returnAllocations=True)
    def test_independent_hours_and_single_full_capacity(self):
        d=self.model([[7,20,[[0,0,2]]],[15,21,[[0,2,0]]]])
        r=solver.solve(d)
        self.assertTrue(r["ok"],r)
        self.assertEqual(r["servicePlans"],[dict(type="mini",mode="sparse",departures=[[7],[15]])])
        self.assertEqual(r["lineBoardings"],[41])
        self.assertEqual(r["linePeaks"],[21])
        self.assertAlmostEqual(r["cost"],next(o["cost"] for o in opts(20) if o["type"]=="mini" and o["interval"]==60))
    def test_large_single_peak_justifies_articulated(self):
        r=solver.solve(self.model([[7,75,[[0,0,2]]],[15,11,[[0,2,0]]]]))
        self.assertTrue(r["ok"],r)
        self.assertEqual(r["servicePlans"],[dict(type="articulated",mode="sparse",departures=[[7],[15]])])
    def test_direction_index_on_separate_geometry(self):
        p=[dict(line=0,length=3,oneWay=True,circular=False,directionIndex=d) for d in (0,1)]
        r=solver.solve(self.model([[7,20,[[0,0,2]]],[15,21,[[1,0,2]]]],p))
        self.assertTrue(r["ok"],r)
        self.assertEqual(r["servicePlans"][0]["departures"],[[7],[15]])
    def test_regular_tact_when_many_hours(self):
        r=solver.solve(self.model([[h,50,[[0,0,2]]] for h in range(5,21)]))
        self.assertTrue(r["ok"],r)
        self.assertEqual(r["servicePlans"][0]["mode"],"regular")
        self.assertTrue(all(i==0 or i in solver.TACTS for i in r["servicePlans"][0]["intervals"]))
        self.assertEqual(r["lineBoardings"],[800])
    def test_trunk_forces_regular_frequent_service(self):
        d = self.model([[7, 20, [[0, 0, 2]]], [15, 21, [[0, 2, 0]]]])
        d["maxHeadways"] = [20]
        r = solver.solve(d)
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["servicePlans"][0]["mode"], "regular")
        self.assertIn(r["servicePlans"][0]["intervals"][1], (10, 20))
        self.assertEqual(r["lineBoardings"], [41])

    def test_shared_flow_preserves_group(self):
        r=solver.solve(self.model([[7,30,[[0,0,2],[1,0,2]]],[7,10,[[0,0,2]]],[15,15,[[1,2,0]]]],lines=2))
        self.assertTrue(r["ok"],r)
        self.assertAlmostEqual(sum(r["lineBoardings"]),55)
        self.assertAlmostEqual(sum(r["allocations"][0][1]),30)
    def test_no_phantom_120_in_isolated_hour(self):
        r=solver.solve(self.model([[7,10,[[0,0,2]]],[7,10,[[0,2,0]]],[15,10,[[0,0,2]]],[15,10,[[0,2,0]]]]))
        self.assertTrue(r["ok"],r)
        if r["servicePlans"][0]["mode"]=="regular":
            self.assertNotIn(120,r["servicePlans"][0]["intervals"])
    def test_capacity_fallback_keeps_full_demand_and_other_lines(self):
        # Reproduce line C: mini locked, maximum 135 per hour, demand 192.17.
        d=self.model([[14,192.17,[[0,0,2]]],[8,20,[[1,0,2]]]],lines=2)
        d["options"][0]=[o for o in opts(20) if o["type"]=="mini"]
        d["automaticFleet"][0]=False
        r=solver.solve(d)
        self.assertTrue(r["ok"],r)
        self.assertFalse(r["optimal"])
        self.assertTrue(r["fallback"]["overloaded"])
        self.assertEqual(r["servicePlans"][0],dict(type="mini",mode="regular",intervals=[0,10]))
        self.assertEqual(r["servicePlans"][1],dict(type="mini",mode="sparse",departures=[[8],[]]))
        self.assertEqual(r["lineBoardings"],[192.17,20.])
        b=r["fallback"]["diagnostic"]["bottlenecks"][0]
        self.assertEqual((b["line"],b["plan"],b["hour"],b["direction"]),(0,0,14,0))
        self.assertAlmostEqual(b["capacity"],135.)
        self.assertAlmostEqual(b["extra"],57.17)
    def test_overload_shared_allocation_keeps_all_groups(self):
        d=self.model([[14,280,[[0,0,2],[1,0,2]]]],lines=2)
        d["options"]=[[o for o in opts(20) if o["type"]=="mini"] for _ in range(2)]
        r=solver.solve(d)
        self.assertTrue(r["ok"],r)
        self.assertTrue(r["fallback"]["overloaded"])
        self.assertAlmostEqual(sum(r["allocations"][0][1]),280.)
        self.assertAlmostEqual(sum(r["lineBoardings"]),280.)
        self.assertAlmostEqual(r["fallback"]["diagnostic"]["totalExtra"],10.)
if __name__=="__main__":
    unittest.main()
