"""MILP for choosing road-routed candidate lines before the fleet solve.

All demand is daily KZ demand. Each OD group is credited at most once;
a transfer itinerary needs both of its lines. Costs are relative planning
penalties, not actual vehicle-kilometres or a timetable.
"""
import math
from array import array

MAX_LINES = 2000
MAX_PAIRS = 20000
MAX_GROUPS = 50000
MAX_REFERENCES = 500000


def select_network(data, time_limit=35., _relax_corridors=False):
    import numpy as np
    from scipy.optimize import Bounds, LinearConstraint, milp
    from scipy.sparse import coo_matrix

    def number(x, lo, hi):
        if type(x) not in (int, float) or not math.isfinite(x) or not lo <= x <= hi:
            raise ValueError("Nieprawidłowa wartość modelu sieci")
        return float(x)

    def idx(x, size):
        if type(x) is not int or not 0 <= x < size:
            raise ValueError("Nieprawidłowy indeks modelu sieci")
        return x

    costs, pairs, groups = (data[k] for k in ("costs", "pairs", "coverage"))
    if not (1 <= len(costs) <= MAX_LINES and len(pairs) <= MAX_PAIRS
            and 1 <= len(groups) <= MAX_GROUPS):
        raise ValueError("Przekroczony limit wielkości modelu sieci")
    n = len(costs)
    max_lines = data["maxLines"]
    if type(max_lines) is not int or not 1 <= max_lines <= n:
        raise ValueError("Nieprawidłowy limit liczby linii")
    costs = [number(v, 0.000001, 1e9) for v in costs]
    transfer_weight = number(data.get("transferWeight", .75), 0., 1.)
    pair_indices = []
    for a, b in pairs:
        a, b = idx(a, n), idx(b, n)
        if a == b:
            raise ValueError("Przesiadka na tę samą linię")
        pair_indices.append((a, b))
    if len(set(tuple(sorted(p)) for p in pair_indices)) != len(pair_indices):
        raise ValueError("Powtórzona para linii")

    # First n variables are binary routes. The next variables activate pairs;
    # if both routes are active, their (continuous) activation can reach one.
    # OD direct / transfer credit is continuous in [0,1] and never exceeds one.
    objective = costs + [0.] * len(pairs)
    rr, cc, vv = array("i"), array("i"), array("d")
    upper = []

    def row(coeffs, ub):
        r = len(upper)
        upper.append(ub)
        for c, v in coeffs:
            rr.append(r)
            cc.append(c)
            vv.append(v)

    row(((i, 1.) for i in range(n)), max_lines)
    row(((i, -1.) for i in range(n)), -1.)
    required = data.get("required", [])
    if not isinstance(required, list) or len(required) > 5000:
        raise ValueError("Przekroczony limit ochrony miejsc")
    protected = []
    refs_required = 0
    for group in required:
        if not isinstance(group, list) or not group:
            raise ValueError("Pusta grupa ochrony miejsca")
        ids = sorted({idx(i, n) for i in group})
        refs_required += len(ids)
        if refs_required > MAX_REFERENCES:
            raise ValueError("Przekroczony limit ochrony miejsc")
        protected.append(ids)
        row(((i, -1.) for i in ids), -1.)
    for j, (a, b) in enumerate(pair_indices):
        row(((n+j, 1.), (a, -1.)), 0.)
        row(((n+j, 1.), (b, -1.)), 0.)

    # Capacity/overlap are priced; the default NEW generator additionally
    # enforces at most two through routes per physical corridor. A separate
    # degraded solve may preserve protected access if no feasible strict
    # incumbent exists; it is explicitly marked and verified by the client.
    corridor_rows = data.get("corridors", [])
    if not isinstance(corridor_rows, list) or len(corridor_rows) > 120:
        raise ValueError("Nieprawidłowe korytarze")
    corridor_specs = []
    strict_caps = []
    for c in corridor_rows:
        demand = number(c["demand"], 0., 1e5)
        target = c.get("target")
        if type(target) is not int or not 1 <= target <= 10000:
            raise ValueError("Nieprawidłowy próg korytarza")
        shortage_cost = number(c["shortageCost"], 0., 1e6)
        duplicate_cost = number(c["duplicateCost"], 0., 1e9)
        capacity = [(idx(i, n), number(v, 0., 1e5)) for i, v in c["capacity"]]
        through = sorted({idx(i, n) for i in c["through"]})
        max_through = c.get("maxThrough")
        if max_through is not None:
            if type(max_through) is not int or not 1 <= max_through <= 2 or target > max_through:
                raise ValueError("Nieprawidłowy limit linii korytarza")
            strict_caps.append((max_through, through))
            if not _relax_corridors:
                row(((i, 1.) for i in through), max_through)
        if len(capacity) != len({i for i, _ in capacity}) or len(capacity) > n:
            raise ValueError("Powtórzona pojemność korytarza")
        # Bounds are [0,1] in this model; scale continuous slack variables
        # to a demand unit / route count so the same bounds remain valid.
        sh = len(objective); objective.append(demand * shortage_cost)
        row([(i, -v) for i, v in capacity] + [(sh, -demand)], -demand)
        du = len(objective); objective.append(n * duplicate_cost)
        row([(i, 1.) for i in through] + [(du, -n)], target)
        corridor_specs.append((demand, target, shortage_cost, duplicate_cost, capacity, through))

    stop_groups = data.get("stopCosts", [])
    if not isinstance(stop_groups, list) or len(stop_groups) > 25000:
        raise ValueError("Zbyt duży model kosztów przystanków")
    stop_specs = []
    stop_refs = 0
    for cost, ids in stop_groups:
        cost = number(cost, 0., 1e9)
        ids = sorted({idx(i, n) for i in ids})
        if not ids:
            raise ValueError("Pusta grupa przystanków")
        stop_refs += len(ids)
        if stop_refs > MAX_REFERENCES:
            raise ValueError("Zbyt duży model kosztów przystanków")
        stop_specs.append((cost, ids))
        j = len(objective); objective.append(cost)
        # One activation for the union of routes serving this stop. A
        # shared physical stop is charged once regardless of line count.
        for i in ids:
            row(((i, 1.), (j, -1.)), 0.)

    parsed = []
    served_vars = []
    refs = 0
    for weight, direct, transfer in groups:
        w = number(weight, 0.000000001, 1e10)
        d = sorted({idx(i, n) for i in direct})
        t = sorted({idx(i, len(pairs)) for i in transfer})
        refs += len(d) + len(t)
        if not (d or t) or refs > MAX_REFERENCES:
            raise ValueError("Przekroczony limit relacji modelu sieci")
        parsed.append((w, d, t))
        variables = []
        if d:
            j = len(objective)
            objective.append(-w)
            row([(j, 1.)] + [(i, -1.) for i in d], 0.)
            variables.append(j)
        if t:
            j = len(objective)
            objective.append(-w*transfer_weight)
            row([(j, 1.)] + [(n+i, -1.) for i in t], 0.)
            variables.append(j)
        served_vars.extend((j, -w) for j in variables)
        if len(variables) == 2:
            row(((j, 1.) for j in variables), 1.)

    min_served = number(data.get("minServed", 0), 0., 1e15)
    if min_served:
        row(served_vars, -min_served)

    matrix = coo_matrix((np.asarray(vv), (np.asarray(rr), np.asarray(cc))),
                        shape=(len(upper), len(objective))).tocsc()
    strict = bool(strict_caps) and not _relax_corridors
    first_budget = time_limit * .65 if strict else time_limit
    result = milp(np.asarray(objective),
                  integrality=np.r_[np.ones(n), np.zeros(len(objective)-n)],
                  bounds=Bounds(0., 1.),
                  constraints=LinearConstraint(matrix, -np.inf, np.asarray(upper)),
                  options={"time_limit": first_budget, "mip_rel_gap": .01})
    if result.x is None or result.status not in (0, 1):
        if strict:
            return select_network(data, time_limit=max(.1, time_limit-first_budget), _relax_corridors=True)
        return {"ok": False, "error": "MILP sieci: brak rozwiązania dopuszczalnego"}
    values = result.x[:n]
    selected = {i for i, x in enumerate(values) if x > .5}
    if not 1 <= len(selected) <= max_lines or any(not math.isfinite(x) or abs(x-round(x)) > 1e-5 for x in values):
        return {"ok": False, "error": "MILP sieci: nieprawidłowy zestaw linii"}

    excess = any(len(selected.intersection(ids)) > maximum for maximum, ids in strict_caps)
    if excess and not _relax_corridors:
        return {"ok": False, "error": "MILP sieci: przekroczony limit linii korytarza"}

    if any(not selected.intersection(group) for group in protected):
        return {"ok": False, "error": "MILP sieci: naruszona ochrona dostępności"}

    # Independently re-evaluate rounded line choices; never trust fractional
    # coverage variables (including those from a time-limited incumbent).
    active_pairs = {i for i, (a,b) in enumerate(pair_indices) if a in selected and b in selected}
    direct_demand = transfer_demand = 0.
    for w, d, t in parsed:
        if selected.intersection(d):
            direct_demand += w
        elif active_pairs.intersection(t):
            transfer_demand += w
    if direct_demand + transfer_demand + max(.001, min_served * 1e-8) < min_served:
        return {"ok": False, "error": "MILP sieci: naruszony minimalny potencjał obsługi"}
    cost = sum(costs[i] for i in selected) + sum(v for v, ids in stop_specs if selected.intersection(ids))
    for demand, target, sh, du, capacity, through in corridor_specs:
        cost += sh * max(0., demand-sum(v for i,v in capacity if i in selected))
        cost += du * max(0, len(selected.intersection(through))-target)
    score = direct_demand + transfer_weight*transfer_demand - cost
    gap = getattr(result, "mip_gap", None)
    return {"ok": True, "selected": sorted(selected), "optimal": result.status == 0,
            "corridorLimitRelaxed": bool(excess),
            "gap": float(gap) if gap is not None and math.isfinite(gap) else None,
            "direct": direct_demand, "transfer": transfer_demand,
            "cost": cost, "score": score, "modeledDemand": sum(w for w, _, _ in parsed)}
