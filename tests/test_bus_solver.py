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
        with self.assertRaises(ValueError):
            solver.solve(self.data)


if __name__ == "__main__":
    unittest.main()
