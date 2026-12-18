"""Run from the repo root: python3 -m unittest discover -s tests."""
import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location("solver", pathlib.Path(__file__).resolve().parents[1] / "scripts/solve-bus-corridors.py")
solver = importlib.util.module_from_spec(spec)
spec.loader.exec_module(solver)


class CorridorTest(unittest.TestCase):
    def setUp(self):
        self.data = {
            "options": [
                [{"capacity": 20, "cost": 5}, {"capacity": 100, "cost": 30}, {"capacity": 120, "cost": 35}],
                [{"capacity": 20, "cost": 3}, {"capacity": 100, "cost": 10}],
            ],
            "plans": [
                {"line": 0, "length": 3, "oneWay": True, "circular": False},
                {"line": 1, "length": 2, "oneWay": True, "circular": False},
            ],
            "groups": [[8, 100, [[0, 0, 1], [1, 0, 1]]], [8, 20, [[0, 1, 2]]]],
        }

    def test_shared_leg_prefers_shorter_cheaper_service(self):
        r = solver.solve(self.data)
        self.assertEqual(r["choices"], [0, 1])
        self.assertEqual(r["cost"], 15)
        self.assertAlmostEqual(sum(r["lineBoardings"]), 120)
        self.assertEqual(r["flexibleGroups"], 1)

    def test_exact_flexible_allocation_preserves_group_and_capacity(self):
        self.data["returnAllocations"] = True
        # Exclusive journey occupies the common segment as well.
        self.data["groups"][1] = [8, 20, [[0, 0, 2]]]
        r = solver.solve(self.data)
        self.assertEqual(r["choices"], [0, 1])
        self.assertEqual(len(r["allocations"]), 1)
        group, amounts = r["allocations"][0]
        self.assertEqual(group, 0)
        self.assertAlmostEqual(sum(amounts), 100)
        self.assertAlmostEqual(amounts[1], 100)
        self.assertAlmostEqual(r["linePeaks"][0], 20)
        self.assertAlmostEqual(r["linePeaks"][1], 100)

    def test_exclusive_leg_cannot_switch_halfway(self):
        self.data["groups"].append([8, 30, [[0, 0, 2]]])
        r = solver.solve(self.data)
        self.assertEqual(r["choices"], [2, 0])
        self.assertAlmostEqual(sum(r["lineBoardings"]), 150)
        self.assertGreaterEqual(r["linePeaks"][0], 110 - 1e-6)

    def test_directions_and_hours_separate(self):
        data = {"options": [[{"capacity": 20, "cost": 1}, {"capacity": 40, "cost": 2}]],
                "plans": [{"line": 0, "length": 3, "oneWay": False, "circular": False}],
                "groups": [[8, 20, [[0, 0, 2]]], [8, 20, [[0, 2, 0]]], [9, 20, [[0, 0, 2]]]]}
        self.assertEqual(solver.solve(data)["choices"], [0])

    def test_circular_wrap(self):
        data = {"options": [[{"capacity": 20, "cost": 1}, {"capacity": 40, "cost": 2}]],
                "plans": [{"line": 0, "length": 4, "oneWay": True, "circular": True}],
                "groups": [[8, 15, [[0, 2, 1]]], [8, 15, [[0, 0, 1]]]]}
        r = solver.solve(data)
        self.assertEqual(r["choices"], [1])
        self.assertAlmostEqual(r["linePeaks"][0], 30)

    def test_infeasible_capacity_returns_overloaded_plan(self):
        self.data["groups"] = [[8, 121, [[0, 0, 1]]]]
        r = solver.solve(self.data)
        self.assertTrue(r["ok"], r)
        self.assertFalse(r["optimal"])
        self.assertTrue(r["fallback"]["overloaded"])
        self.assertEqual(r["choices"][0], 2)
        self.assertEqual(r["lineBoardings"], [121., 0.])
        self.assertEqual(r["fallback"]["diagnostic"]["kind"], "capacity")
        bottleneck = r["fallback"]["diagnostic"]["bottlenecks"][0]
        self.assertEqual((bottleneck["line"], bottleneck["hour"], bottleneck["fromIndex"], bottleneck["toIndex"]), (0, 8, 0, 1))
        self.assertTrue(bottleneck["exclusive"])
        self.assertAlmostEqual(bottleneck["extra"], 1.)
        self.assertAlmostEqual(bottleneck["needed"], 121.)
        self.assertAlmostEqual(bottleneck["maxCapacity"], 120.)

    def test_shared_capacity_conflict_diagnosed(self):
        self.data["groups"] = [[8, 230, [[0, 0, 1], [1, 0, 1]]]]
        r = solver.solve(self.data)
        self.assertTrue(r["ok"], r)
        self.assertTrue(r["fallback"]["overloaded"])
        self.assertAlmostEqual(sum(r["lineBoardings"]), 230.)
        self.assertEqual(r["choices"], [2, 1])
        d = r["fallback"]["diagnostic"]
        self.assertEqual(d["kind"], "capacity")
        self.assertTrue(d["optimal"])
        self.assertAlmostEqual(d["totalExtra"], 10.)
        self.assertTrue(all(not b["exclusive"] for b in d["bottlenecks"]))
        # The structured error must cross the PHP/JSON API.
        import json
        json.dumps(r, allow_nan=False)

    def test_infeasible_status_but_feasible_allocation_fallback(self):
        import scipy.optimize
        from unittest.mock import patch
        original = scipy.optimize.milp
        calls = 0

        def fake_first(*args, **kwargs):
            nonlocal calls
            calls += 1
            if calls == 1:
                return scipy.optimize.OptimizeResult(x=None, status=2, message="test false infeasible")
            return original(*args, **kwargs)

        self.data["returnAllocations"] = True
        with patch.object(scipy.optimize, "milp", side_effect=fake_first):
            r = solver.solve(self.data)
        self.assertTrue(r["ok"])
        self.assertFalse(r["optimal"])
        self.assertEqual(r["fallback"]["diagnostic"]["kind"], "feasibleAllocation")
        self.assertAlmostEqual(sum(r["lineBoardings"]), 120.)
        self.assertAlmostEqual(sum(r["allocations"][0][1]), 100.)

class PeriodTest(unittest.TestCase):
    def setUp(self):
        opts = [{"type": "solo", "interval": 0, "capacity": 0, "cost": 0},
                {"type": "solo", "interval": 30, "capacity": 120, "cost": 2},
                {"type": "solo", "interval": 15, "capacity": 240, "cost": 4}]
        mask = [-1] * 24
        for h in (9,10,11,12): mask[h] = 0
        for h in (5,13,21): mask[h] = 1
        self.d = {"options": [opts], "plans": [{"line": 0, "length": 3, "oneWay": False, "circular": False}],
                  "periods": [mask], "returnAllocations": True,
                  "groups": [[9,100,[[0,0,2]]], [5,205,[[0,0,2]]], [13,205,[[0,2,0]]], [21,205,[[0,0,2]]]]}
    def test_base_peak_cost_and_peaks(self):
        r=solver.solve(self.d)
        self.assertTrue(r["ok"],r)
        self.assertEqual(r["periodChoices"],[[1,2]])
        self.assertEqual(r["periodPeaks"],[[100,205]])
        self.assertEqual(r["cost"],4*2+3*4)
        self.assertEqual(r["lineBoardings"],[715])
    def test_same_vehicle_type_and_shared_allocation(self):
        self.d["options"][0].extend([{"type":"mini","interval":0,"capacity":0,"cost":0},
                                     {"type":"mini","interval":30,"capacity":45,"cost":.1},
                                     {"type":"mini","interval":15,"capacity":90,"cost":.2}])
        self.d["options"].append(self.d["options"][0].copy())
        self.d["periods"].append(self.d["periods"][0].copy())
        self.d["plans"].append({"line":1,"length":3,"oneWay":False,"circular":False})
        self.d["groups"].append([5,80,[[0,0,2],[1,0,2]]])
        r=solver.solve(self.d);self.assertTrue(r["ok"],r)
        for opts, chosen in zip(self.d["options"],r["periodChoices"]):
            self.assertEqual(opts[chosen[0]]["type"],opts[chosen[1]]["type"])
            self.assertLessEqual(opts[chosen[0]]["capacity"],opts[chosen[1]]["capacity"])
        self.assertEqual(r["periodChoices"][0][0],1)
        self.assertAlmostEqual(sum(r["allocations"][0][1]),80)
        self.assertAlmostEqual(sum(r["lineBoardings"]),795)
    def test_zero_service_without_demand(self):
        self.d["groups"] = []
        r=solver.solve(self.d)
        self.assertTrue(r["ok"])
        self.assertEqual(r["periodChoices"],[[0,0]])
        self.assertEqual(r["cost"],0)
    def test_infeasible_and_original_mapping(self):
        self.d["groups"] = [[13,250,[[0,0,2]]]]
        r=solver.solve(self.d)
        self.assertTrue(r["ok"],r)
        self.assertTrue(r["fallback"]["overloaded"])
        self.assertEqual(r["periodPeaks"],[[0.,250.]])
        self.assertEqual(r["periodChoices"],[[0,2]])
        b=r["fallback"]["diagnostic"]["bottlenecks"][0]
        self.assertEqual((b["line"],b["plan"],b["hour"]),(0,0,13))
    def test_automatic_fleet_limits_fastest_active_band(self):
        # Reproduce the old regression: a cheap 320-minute articulated
        # service wins even for a handful of passengers if options are not
        # filtered. The same one-vehicle policy remains across the periods.
        opts = [{"type": t, "interval": 0, "capacity": 0, "cost": 0}
                for t in ("mini", "solo", "articulated")]
        opts += [
            {"type": "mini", "interval": 120, "capacity": 12, "cost": 7},
            {"type": "mini", "interval": 60, "capacity": 24, "cost": 9},
            {"type": "solo", "interval": 320, "capacity": 13, "cost": 2},
            {"type": "solo", "interval": 60, "capacity": 60, "cost": 15},
            {"type": "articulated", "interval": 640, "capacity": 8, "cost": 1},
            {"type": "articulated", "interval": 320, "capacity": 17, "cost": 3},
            {"type": "articulated", "interval": 30, "capacity": 180, "cost": 25},
            {"type": "articulated", "interval": 15, "capacity": 360, "cost": 44},
        ]
        mask = [-1] * 24
        mask[9], mask[14] = 0, 1
        data = {"options": [opts], "plans": self.d["plans"], "periods": [mask],
                "automaticFleet": [True], "groups": [[9, 6, [[0, 0, 2]]], [14, 11, [[0, 0, 2]]]]}
        r = solver.solve(data)
        self.assertTrue(r["ok"], r)
        self.assertEqual([opts[i]["type"] for i in r["periodChoices"][0]], ["mini", "mini"])
        # If the peak requires an articulated bus, sparse off-peak operation
        # remains allowed. No blanket maximum headway is imposed.
        data["groups"][1][1] = 170
        r = solver.solve(data)
        self.assertTrue(r["ok"], r)
        base, peak = [opts[i] for i in r["periodChoices"][0]]
        self.assertEqual((base["type"], base["interval"], peak["type"], peak["interval"]),
                         ("articulated", 640, "articulated", 30))
        # A manual lock can intentionally keep the larger vehicle.
        data["groups"][1][1] = 11
        data["automaticFleet"] = [False]
        manual = [o for o in opts if o["type"] == "articulated"]
        data["options"] = [manual]
        r = solver.solve(data)
        self.assertTrue(r["ok"], r)
        self.assertEqual([manual[i]["interval"] for i in r["periodChoices"][0]], [640, 320])
        # Only the base band is active; it must obey the same sizing rule.
        data["options"] = [opts]
        data["automaticFleet"] = [True]
        mask[14] = -1
        data["groups"] = data["groups"][:1]
        r = solver.solve(data)
        self.assertTrue(r["ok"], r)
        base, peak = [opts[i] for i in r["periodChoices"][0]]
        self.assertEqual((base["type"], peak["interval"]), ("mini", 0))
        # Only the peak band is active, including old clients without a flag.
        mask[9], mask[14] = -1, 1
        data["groups"] = [[14, 11, [[0, 0, 2]]]]
        del data["automaticFleet"]
        r = solver.solve(data)
        self.assertTrue(r["ok"], r)
        base, peak = [opts[i] for i in r["periodChoices"][0]]
        self.assertEqual((base["interval"], peak["type"]), (0, "mini"))

    def test_fallback_with_type_coupling(self):
        from unittest.mock import patch
        import scipy.optimize
        original=scipy.optimize.milp
        calls=0
        def fake_first(*a,**kw):
            nonlocal calls
            calls+=1
            if calls==1:return scipy.optimize.OptimizeResult(x=None,status=1,message="timeout")
            return original(*a,**kw)
        with patch.object(scipy.optimize,"milp",side_effect=fake_first):
            r=solver.solve(self.d)
        self.assertTrue(r["ok"],r)
        self.assertIn("fallback",r)
        self.assertEqual(r["periodChoices"],[[1,2]])


if __name__ == "__main__":
    unittest.main()
