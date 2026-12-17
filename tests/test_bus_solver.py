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

    def test_infeasible_capacity_rejected(self):
        self.data["groups"] = [[8, 121, [[0, 0, 1]]]]
        r = solver.solve(self.data)
        self.assertFalse(r["ok"])
        self.assertEqual(r["diagnostic"]["kind"], "capacity")
        bottleneck = r["diagnostic"]["bottlenecks"][0]
        self.assertEqual((bottleneck["line"], bottleneck["hour"], bottleneck["fromIndex"], bottleneck["toIndex"]), (0, 8, 0, 1))
        self.assertTrue(bottleneck["exclusive"])
        self.assertAlmostEqual(bottleneck["extra"], 1.)
        self.assertAlmostEqual(bottleneck["needed"], 121.)
        self.assertAlmostEqual(bottleneck["maxCapacity"], 120.)

    def test_shared_capacity_conflict_diagnosed(self):
        self.data["groups"] = [[8, 230, [[0, 0, 1], [1, 0, 1]]]]
        r = solver.solve(self.data)
        self.assertFalse(r["ok"])
        d = r["diagnostic"]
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


if __name__ == "__main__":
    unittest.main()
