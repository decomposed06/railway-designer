import sys
import subprocess
import json
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from bus_network_selection import select_network


class NetworkSelectionTests(unittest.TestCase):
    def solve(self, costs, coverage, pairs=(), limit=None):
        data = {"costs": costs, "coverage": coverage, "pairs": list(pairs),
                "maxLines": len(costs) if limit is None else limit}
        result = select_network(data)
        self.assertTrue(result["ok"], result)
        return result

    def test_global_selection_beats_greedy(self):
        # Greedy first selects line 0 (100), then adds at most 50;
        # lines 1 and 2 cover all 180 with two slots.
        r = self.solve([1, 1, 1], [[50, [0, 1], []], [50, [0, 2], []],
                                  [40, [1], []], [40, [2], []]], limit=2)
        self.assertEqual(r["selected"], [1, 2])
        self.assertEqual(r["direct"], 180)

    def test_never_double_counts_parallel_lines(self):
        r = self.solve([3, 5], [[100, [0, 1], []]])
        self.assertEqual(r["selected"], [0])
        self.assertEqual(r["direct"], 100)

    def test_transfer_requires_both_routes(self):
        groups = [[100, [], [0]], [10, [2], []]]
        r = self.solve([5, 5, 3], groups, [(0, 1)], 2)
        self.assertEqual(r["selected"], [0, 1])
        self.assertEqual(r["transfer"], 100)
        self.assertEqual(r["score"], 65)
        r = self.solve([5, 5, 3], groups, [(0, 1)], 1)
        self.assertEqual(r["selected"], [2])
        self.assertEqual(r["transfer"], 0)

    def test_direct_and_transfer_count_once(self):
        r = self.solve([4, 4, 4], [[100, [2], [0]], [100, [0], []],
                                  [100, [1], []]], [(0, 1)])
        self.assertEqual(r["selected"], [0, 1, 2])
        self.assertEqual(r["direct"], 300)
        self.assertEqual(r["transfer"], 0)

    def test_existing_endpoint_cli_dispatches_network_model(self):
        script = Path(__file__).resolve().parents[1] / "scripts" / "solve-bus-corridors.py"
        payload = {"mode": "network-selection", "costs": [3, 5], "pairs": [],
                   "coverage": [[100, [0, 1], []]], "maxLines": 2}
        run = subprocess.run([sys.executable, str(script)], input=json.dumps(payload),
                             text=True, capture_output=True, check=True)
        self.assertEqual(json.loads(run.stdout)["selected"], [0])

    def test_required_places_and_minimum_coverage(self):
        # The unconstrained cost/benefit would skip the costly rural service,
        # but the protected stop and the coverage floor forbid doing so.
        payload = {"costs": [1, 200, 30], "pairs": [],
                   "coverage": [[100, [0, 2], []], [20, [1, 2], []]],
                   "required": [[1, 2]], "minServed": 118, "maxLines": 3}
        r = select_network(payload)
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["selected"], [2])
        self.assertEqual(r["direct"], 120)
        payload["minServed"] = 121
        self.assertFalse(select_network(payload)["ok"])

    def test_minimum_coverage_counts_transfer_only_once(self):
        payload = {"costs": [1, 1, 1000], "pairs": [[0, 1]],
                   "coverage": [[50, [2], [0]]], "required": [],
                   "minServed": 51, "maxLines": 3}
        self.assertFalse(select_network(payload)["ok"])
        payload["minServed"] = 50
        self.assertEqual(select_network(payload)["selected"], [0, 1])

    def test_corridor_capacity_soft_penalty_allows_more_routes_when_needed(self):
        data = {"costs": [10, 10, 10], "pairs": [],
                "coverage": [[100, [0, 1, 2], []]], "maxLines": 3,
                "corridors": [{"capacity": [[0, 100], [1, 100], [2, 100]],
                               "through": [0, 1, 2], "target": 1, "demand": 180,
                               "shortageCost": 10, "duplicateCost": 5}]}
        r = select_network(data)
        self.assertTrue(r["ok"], r)
        self.assertEqual(len(r["selected"]), 2)
        self.assertAlmostEqual(r["cost"], 25)
        data["corridors"][0]["demand"] = 80
        r = select_network(data)
        self.assertEqual(len(r["selected"]), 1)
        data["corridors"][0]["demand"] = 350
        r = select_network(data)
        self.assertTrue(r["ok"], r)
        self.assertEqual(len(r["selected"]), 3)
        self.assertAlmostEqual(r["cost"], 540)

    def test_thirteen_parallel_routes_can_be_replaced_by_trunk_and_feeders(self):
        trunk = 13
        feeders = list(range(14, 27))
        data = {"costs": [20]*13 + [30] + [2]*13, "pairs": [[trunk, f] for f in feeders],
                "coverage": [[100, [i], [i]] for i in range(13)],
                "required": [[i, feeders[i]] for i in range(13)], "maxLines": 27,
                "minServed": 1300, "transferWeight": .9,
                "corridors": [{"capacity": [[i, 20] for i in range(13)] + [[trunk, 180]],
                               "through": list(range(14)), "target": 1, "demand": 180,
                               "shortageCost": 10, "duplicateCost": 10}]}
        r = select_network(data)
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["selected"], [trunk] + feeders)
        self.assertEqual(r["direct"] + r["transfer"], 1300)

    def test_new_generator_enforces_two_through_services(self):
        data = {"costs": [1, 1, 1], "pairs": [], "coverage": [[100, [i], []] for i in range(3)],
                "maxLines": 3, "corridors": [{"capacity": [[i, 100] for i in range(3)],
                "through": [0, 1, 2], "target": 2, "maxThrough": 2, "demand": 300,
                "shortageCost": 10, "duplicateCost": 5}]}
        r = select_network(data)
        self.assertTrue(r["ok"], r)
        self.assertEqual(len(r["selected"]), 2)
        self.assertFalse(r["corridorLimitRelaxed"])
        # If all three are indispensable to protected places, report rather
        # than silently breaching the limit or losing the calculated network.
        data["required"] = [[0], [1], [2]]
        r = select_network(data)
        self.assertTrue(r["ok"], r)
        self.assertEqual(len(r["selected"]), 3)
        self.assertTrue(r["corridorLimitRelaxed"])

    def test_shared_stop_charged_once(self):
        data = {"costs": [1, 1], "pairs": [], "coverage": [[100, [0], []], [100, [1], []]],
                "maxLines": 2, "stopCosts": [[3, [0, 1]], [2, [0]], [2, [1]]]}
        r = select_network(data)
        self.assertEqual(r["selected"], [0, 1])
        self.assertEqual(r["cost"], 9)

    def test_validation(self):
        with self.assertRaises(ValueError):
            self.solve([1], [[10, [1], []]])
        with self.assertRaises(ValueError):
            self.solve([1], [[10, [], [0]]], [(0, 0)])


if __name__ == "__main__":
    unittest.main()
