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

    def test_validation(self):
        with self.assertRaises(ValueError):
            self.solve([1], [[10, [1], []]])
        with self.assertRaises(ValueError):
            self.solve([1], [[10, [], [0]]], [(0, 0)])


if __name__ == "__main__":
    unittest.main()
