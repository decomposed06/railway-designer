"""Minimum-cost subset of existing routes with protected places and leg coverage.

The groups are alternatives for boarding legs of the *same* baseline assignment,
not OD journeys.  The caller must independently verify actual OD journeys after
changing the network. All selected routes retain their original geometry.
"""
import math
from array import array

MAX_LINES = 2000
MAX_GROUPS = 60000
MAX_REFERENCES = 700000


def slim_network(data, time_limit=35.):
    import numpy as np
    from scipy.optimize import Bounds, LinearConstraint, milp
    from scipy.sparse import coo_matrix

    def number(x, lo, hi):
        if type(x) not in (int, float) or not math.isfinite(x) or not lo <= x <= hi:
            raise ValueError("Nieprawidłowa wartość modelu odchudzania")
        return float(x)

    costs, fixed, required, groups = (data[k] for k in ("costs", "fixed", "required", "legGroups"))
    n = len(costs)
    if not 1 <= n <= MAX_LINES or len(required)+len(groups)>MAX_GROUPS:
        raise ValueError("Przekroczony limit wielkości modelu odchudzania")
    costs = [number(v, .000001, 1e9) for v in costs]
    loss = number(data["maxLegLoss"], 0., .3)
    fixed_weight = number(data["fixedLegs"], 0., 1e12)

    def ids(values):
        if not isinstance(values, list) or not values:
            raise ValueError("Pusta lista linii w modelu")
        if any(type(i) is not int or not 0 <= i < n for i in values):
            raise ValueError("Nieprawidłowy indeks linii")
        return sorted(set(values))

    fixed = ids(fixed) if fixed else []
    required = [ids(g) for g in required]
    parsed = [(number(w, 1e-12, 1e12), ids(g)) for w, g in groups]
    if sum(map(len, required))+sum(len(g) for _, g in parsed)>MAX_REFERENCES:
        raise ValueError("Przekroczony limit relacji odchudzania")
    total = fixed_weight + sum(w for w, _ in parsed)
    if total <= 0 or not math.isfinite(total):
        raise ValueError("Brak bazowego popytu do odchudzania")

    # x = active route. y = leg coverage; y can take 1 only when at least
    # one baseline alternative is active. It need not be integer.
    rr, cc, vv = array("i"), array("i"), array("d")
    lower, upper = [], []

    def row(coeffs, lb=-math.inf, ub=math.inf):
        r = len(lower)
        lower.append(lb)
        upper.append(ub)
        for c, v in coeffs:
            rr.append(r)
            cc.append(c)
            vv.append(v)

    row(((i, 1.) for i in range(n)), lb=1.)
    for g in required:
        row(((i, 1.) for i in g), lb=1.)
    for j, (_, g) in enumerate(parsed):
        row([(n+j, 1.)] + [(i, -1.) for i in g], ub=0.)
    # Normalize by total to keep coefficients of the coverage row well scaled.
    min_required = (1.-loss)-fixed_weight/total
    if min_required>0:
        row(((n+j, w/total) for j, (w, _) in enumerate(parsed)), lb=min_required)

    bounds = np.zeros(n+len(parsed))
    bounds[fixed] = 1.
    matrix = coo_matrix((np.asarray(vv), (np.asarray(rr), np.asarray(cc))),
                        shape=(len(lower), len(bounds))).tocsc()
    result = milp(np.r_[costs, np.zeros(len(parsed))],
                  integrality=np.r_[np.ones(n), np.zeros(len(parsed))],
                  bounds=Bounds(bounds, 1.),
                  constraints=LinearConstraint(matrix, np.asarray(lower), np.asarray(upper)),
                  options={"time_limit": time_limit, "mip_rel_gap": .01})
    if result.x is None or result.status not in (0, 1):
        return {"ok": False, "error": "MILP odchudzania: brak rozwiązania dopuszczalnego"}
    selected = {i for i, x in enumerate(result.x[:n]) if x>.5}
    dropped = sum(w for w,g in parsed if not selected.intersection(g))
    eps = max(.001, total*1e-8)
    if (not selected or not set(fixed).issubset(selected)
            or any(not selected.intersection(g) for g in required)
            or dropped > loss*total+eps
            or any(not math.isfinite(x) or abs(x-round(x))>1e-5 for x in result.x[:n])):
        return {"ok": False, "error": "MILP odchudzania: niezgodny bilans wybranych linii"}
    gap=getattr(result,"mip_gap",None)
    return {"ok": True,"selected":sorted(selected),"optimal":result.status==0,
            "gap":float(gap) if gap is not None and math.isfinite(gap) else None,
            "droppedLegs":dropped,"totalLegs":total,"cost":sum(costs[i] for i in selected)}
