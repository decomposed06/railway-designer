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

    def test_validation(self):
        with self.assertRaises(ValueError):
            self.solve([1], [[10, [1], []]])
        with self.assertRaises(ValueError):
            self.solve([1], [[10, [], [0]]], [(0, 0)])


if __name__ == "__main__":
    unittest.main()
