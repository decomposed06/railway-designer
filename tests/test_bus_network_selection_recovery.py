"""Regression: a timeout without any incumbent must not discard the candidate pool."""
import pathlib
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"scripts"))
from bus_network_selection import select_network


def timeout(*args,**kwargs):
    return SimpleNamespace(x=None,status=1,message="Time limit reached")


class SelectionFallbackTest(unittest.TestCase):
    def test_timeout_keeps_protected_candidate_pool_and_splits_weak_tail(self):
        data={"costs":[90,10,5,50,12,30],"pairs":[[1,2]],
              "coverage":[[100,[0,1],[]],[20,[0],[0]],[4,[0,2],[]],[8,[3,4],[]]],
              "required":[[0,2],[3,4],[0,1]],"minServed":132,"maxLines":6,
              "transferWeight":.97,"seedLines":[0,3],
              "corridors":[{"demand":0,"target":2,"shortageCost":1,"duplicateCost":10,
                            "capacity":[],"through":[0,1,3,4],"maxThrough":2}],
              "stopCosts":[[1,[0,1]],[1,[0,2]],[3,[3,4]]]}
        with patch("scipy.optimize.milp",side_effect=timeout):
            result=select_network(data,time_limit=.01)
        self.assertTrue(result["ok"],result)
        self.assertEqual(result["selectionSource"],"candidate-fallback")
        self.assertFalse(result["optimal"])
        self.assertEqual(result["selected"],[1,2,4])
        self.assertAlmostEqual(result["direct"]+result["transfer"],132)
        self.assertEqual(result["corridorExcess"],0)
        self.assertEqual([x["status"] for x in result["solverDiagnostics"]],[1,1])

    def test_conflicting_corridor_cap_relaxed_not_protected_places(self):
        data={"costs":[1,2,3,100],"pairs":[],"coverage":[[1,[0],[]],[1,[1],[]],[1,[2],[]]],
              "required":[[0],[1],[2]],"minServed":3,"maxLines":4,
              "corridors":[{"demand":0,"target":2,"shortageCost":1,"duplicateCost":3,
                            "capacity":[],"through":[0,1,2],"maxThrough":2}]}
        with patch("scipy.optimize.milp",side_effect=timeout):
            result=select_network(data,time_limit=.01)
        self.assertTrue(result["ok"],result)
        self.assertEqual(result["selected"],[0,1,2])
        self.assertTrue(result["corridorLimitRelaxed"])
        self.assertEqual(result["corridorExcess"],1)
        self.assertEqual(result["solverDiagnostics"][0]["status"],2)

    def test_impossible_hard_line_limit_not_mislabeled_feasible(self):
        data={"costs":[1,1],"pairs":[],"coverage":[[1,[0],[]],[1,[1],[]]],
              "required":[[0],[1]],"minServed":2,"maxLines":1}
        with patch("scipy.optimize.milp",side_effect=timeout):
            result=select_network(data,time_limit=.01)
        self.assertFalse(result["ok"])
        self.assertEqual(result["solverDiagnostics"][0]["status"],1)

    def test_restricted_retry_contains_feasible_fallback_and_is_not_global_optimum(self):
        from scipy.optimize import milp as real_milp
        calls=[]
        def solve(*args,**kwargs):
            calls.append(kwargs)
            return timeout() if len(calls)==1 else real_milp(*args,**kwargs)
        data={"costs":[1]+[10]*99,"pairs":[],"coverage":[[100,list(range(100)),[]]],
              "required":[list(range(100))],"minServed":100,"maxLines":100,"seedLines":[0]}
        with patch("scipy.optimize.milp",side_effect=solve):
            result=select_network(data,time_limit=.01)
        self.assertTrue(result["ok"],result)
        self.assertEqual(result["selected"],[0])
        self.assertEqual(result["selectionSource"],"restricted-milp")
        self.assertFalse(result["optimal"])
        self.assertEqual(result["solverDiagnostics"][-1]["stage"],"restricted")
        self.assertLess(result["solverDiagnostics"][-1]["candidates"],100)
        self.assertEqual(calls[-1]["bounds"].ub[0],1)


if __name__=="__main__":
    unittest.main()
