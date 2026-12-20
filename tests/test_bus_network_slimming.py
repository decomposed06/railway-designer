import sys
import subprocess
import json
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from bus_network_slimming import slim_network


class SlimmingTests(unittest.TestCase):
    def solve(self, costs, groups, fixed=None, required=None, loss=.02, fixed_legs=0):
        result=slim_network(dict(costs=costs,fixed=fixed or [],required=required or [],
                                 legGroups=groups,maxLegLoss=loss,fixedLegs=fixed_legs))
        self.assertTrue(result["ok"],result)
        return result

    def test_parallel_line_can_be_removed(self):
        r=self.solve([10,4,3],[[100,[0,1]],[100,[2]]],loss=0)
        self.assertEqual(r["selected"],[1,2])
        self.assertEqual(r["droppedLegs"],0)

    def test_loss_budget_relative_to_all_legs(self):
        r=self.solve([10,4,3],[[20,[1]],[21,[2]]],fixed=[0],fixed_legs=959)
        self.assertEqual(r["selected"],[0,2])
        self.assertEqual(r["droppedLegs"],20)
        self.assertEqual(r["totalLegs"],1000)

    def test_protect_required_point_and_manual_line(self):
        r=self.solve([2,4,6],[[100,[0,1]]],fixed=[2],required=[[1]],loss=0)
        self.assertEqual(r["selected"],[1,2])

    def test_no_loss_prevents_removing_unique_leg(self):
        r=self.solve([1,20],[[99,[0]],[1,[1]]],loss=0)
        self.assertEqual(r["selected"],[0,1])

    def test_all_legs_fixed(self):
        r=self.solve([2,2,2],[],fixed=[0],fixed_legs=100,required=[[1,2]])
        self.assertEqual(len(r["selected"]),2)
        self.assertIn(0,r["selected"])

    def test_shared_solver_cli(self):
        script=Path(__file__).resolve().parents[1]/"scripts"/"solve-bus-corridors.py"
        payload=dict(mode="network-slimming",costs=[10,4],fixed=[],required=[],
                     legGroups=[[100,[0,1]]],maxLegLoss=0,fixedLegs=0)
        run=subprocess.run([sys.executable,str(script)],input=json.dumps(payload),
                           text=True,capture_output=True,check=True)
        self.assertEqual(json.loads(run.stdout)["selected"],[1])

    def test_invalid_index(self):
        with self.assertRaises(ValueError):
            self.solve([1],[[100,[1]]])


if __name__=="__main__":
    unittest.main()
