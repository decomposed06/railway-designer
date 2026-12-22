"""MILP for choosing road-routed candidate lines before the fleet solve.

All demand is daily KZ demand. Each OD group is credited at most once;
a transfer itinerary needs both of its lines. Costs are relative planning
penalties, not actual vehicle-kilometres or a timetable.
"""
import math
import time
from collections import defaultdict
from array import array

MAX_LINES = 2000
MAX_PAIRS = 20000
MAX_GROUPS = 50000
MAX_REFERENCES = 500000


def _evaluate(selected, costs, pairs, parsed, protected, stops, corridors, caps,
              minimum, max_lines, transfer_weight):
    """Independent certificate of an integer route selection."""
    if not 1 <= len(selected) <= max_lines or any(not selected.intersection(g) for g in protected):
        return None
    active_pairs = {i for i, (a, b) in enumerate(pairs) if a in selected and b in selected}
    direct = transfer = 0.
    for w, d, t in parsed:
        if selected.intersection(d):
            direct += w
        elif active_pairs.intersection(t):
            transfer += w
    if direct + transfer + max(.001, minimum * 1e-8) < minimum:
        return None
    cost = sum(costs[i] for i in selected) + sum(v for v, ids in stops if selected.intersection(ids))
    for demand, target, sh, du, capacity, through in corridors:
        cost += sh * max(0., demand-sum(v for i,v in capacity if i in selected))
        cost += du * max(0, len(selected.intersection(through))-target)
    excess = sum(max(0, len(selected.intersection(ids))-maximum) for maximum, ids in caps)
    return dict(selected=sorted(selected), direct=direct, transfer=transfer, cost=cost,
                score=direct+transfer_weight*transfer-cost, corridorLimitRelaxed=bool(excess),
                corridorExcess=excess)


def _prune_candidates(costs, pairs, parsed, protected, stops, corridors, caps,
                      minimum, max_lines, transfer_weight, seed=(), budget=5.):
    """Anytime feasible fallback using the SAME candidate model, not raw routes.

    Relax only the corridor cap. Maintain hard protected groups and minimum
    OD service on every removal. Use sparse reverse indices so a removal only
    visits its affected demand/stop/transfer groups. Independent certificate
    is recomputed before publishing. No fixed target number of routes.
    """
    deadline = time.monotonic() + budget
    n = len(costs)
    # Integrated selection permits all candidates, a known feasible starting
    # point after corridor relaxation. A limited classic model may not.
    starts = []
    if len(seed) and len(seed) <= max_lines:
        base = set(seed)
        for group in protected:
            if not base.intersection(group):
                base.add(min(group, key=lambda i: (costs[i], i)))
        if _evaluate(base, costs, pairs, parsed, protected, stops, corridors, caps,
                     minimum, max_lines, transfer_weight):
            starts.append(base)
    if n <= max_lines:
        starts.append(set(range(n)))
    if not starts:
        return None

    # Group counts and pair incidence, independent of the sparse MILP matrix.
    def inverse(groups, size):
        out = [[] for _ in range(size)]
        for j, ids in enumerate(groups):
            for i in ids:
                out[i].append(j)
        return out
    drefs = inverse((d for _, d, _ in parsed), n)
    trefs = inverse((t for _, _, t in parsed), len(pairs))
    prefs = inverse(pairs, n)
    rrefs = inverse(protected, n)
    srefs = inverse((ids for _, ids in stops), n)
    crefs = [[] for _ in range(n)]
    caprefs = [[] for _ in range(n)]
    for j, (demand, target, sh, du, capacity, through) in enumerate(corridors):
        values = {i: v for i, v in capacity}
        through_set = set(through)
        for i in through_set.union(values):
            crefs[i].append((j, i in through_set, values.get(i, 0.)))
    for j, (limit, ids) in enumerate(caps):
        for i in ids:
            caprefs[i].append(j)
    # Remove expensive full routes first, including unnecessary duplicate
    # corridor services. Short trunk/feeder alternatives can survive.
    order = sorted(range(n), key=lambda i: (-(costs[i] + sum(corridors[j][3] for j,through,v in crefs[i] if through)), i))
    best = None
    attempts = 0
    removed = 0
    # Full candidate start is especially valuable: allows replacing one
    # expensive full route with complementary branches before pruning.
    starts.reverse()
    for initial in starts:
        certificate = _evaluate(initial, costs, pairs, parsed, protected, stops, corridors, caps,
                                minimum, max_lines, transfer_weight)
        if not certificate:
            continue
        if best is None or (-certificate['corridorExcess'], certificate['score']) > (-best['corridorExcess'], best['score']):
            best = certificate
        if time.monotonic() >= deadline:
            continue
        selected = set(initial)
        active = [a in selected and b in selected for a,b in pairs]
        dc = [sum(i in selected for i in d) for _,d,_ in parsed]
        tc = [sum(active[j] for j in t) for _,_,t in parsed]
        rc = [sum(i in selected for i in ids) for ids in protected]
        sc = [sum(i in selected for i in ids) for _,ids in stops]
        cc = [sum(i in selected for i in ids) for _,_,_,_,_,ids in corridors]
        cv = [sum(v for i,v in cap if i in selected) for _,_,_,_,cap,_ in corridors]
        xc = [sum(i in selected for i in ids) for _,ids in caps]
        served = certificate['direct'] + certificate['transfer']
        # Repeated passes expose new redundant services. Each accepted move
        # preserves coverage and improves either cap excess or model score.
        for _ in range(4):
            changed = 0
            for i in order:
                if time.monotonic() >= deadline or len(selected) <= 1:
                    break
                if i not in selected or any(rc[j] <= 1 for j in rrefs[i]):
                    continue
                attempts += 1
                affected = defaultdict(lambda: [0,0])
                for j in drefs[i]:
                    affected[j][0] -= 1
                disabled = [j for j in prefs[i] if active[j]]
                for j in disabled:
                    for k in trefs[j]:
                        affected[k][1] -= 1
                service_loss = benefit_loss = 0.
                for j,(dd,dt) in affected.items():
                    w = parsed[j][0]
                    before = 1. if dc[j] else transfer_weight if tc[j] else 0.
                    after = 1. if dc[j]+dd else transfer_weight if tc[j]+dt else 0.
                    if not (dc[j]+dd or tc[j]+dt):
                        service_loss += w if dc[j] or tc[j] else 0.
                    benefit_loss += w*(before-after)
                if served - service_loss + max(.001,minimum*1e-8) < minimum:
                    continue
                saving = costs[i] + sum(stops[j][0] for j in srefs[i] if sc[j] == 1)
                for j,through,capacity in crefs[i]:
                    demand,target,sh,du,_,_ = corridors[j]
                    saving += sh*(max(0.,demand-cv[j])-max(0.,demand-cv[j]+capacity))
                    saving += du*(max(0,cc[j]-target)-max(0,cc[j]-int(through)-target))
                excess_reduction = sum(xc[j] > caps[j][0] for j in caprefs[i])
                if not excess_reduction and saving-benefit_loss <= 1e-7:
                    continue
                selected.remove(i)
                served -= service_loss
                for j,(dd,dt) in affected.items():
                    dc[j] += dd; tc[j] += dt
                for j in disabled: active[j] = False
                for j in rrefs[i]: rc[j] -= 1
                for j in srefs[i]: sc[j] -= 1
                for j,through,capacity in crefs[i]:
                    cc[j] -= int(through); cv[j] -= capacity
                for j in caprefs[i]: xc[j] -= 1
                changed += 1; removed += 1
            if not changed or time.monotonic() >= deadline:
                break
        certificate = _evaluate(selected, costs, pairs, parsed, protected, stops, corridors, caps,
                                minimum, max_lines, transfer_weight)
        if certificate and (best is None or (-certificate['corridorExcess'],certificate['score']) > (-best['corridorExcess'],best['score'])):
            best = certificate
    if best:
        best.update(fallbackDiagnostics=dict(attemptedRemovals=attempts,acceptedRemovals=removed,
                    candidates=n, method='protected-candidate-pruning'))
    return best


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

    seed = data.get("seedLines", [])
    if not isinstance(seed,list) or len(seed)>n:
        raise ValueError("Nieprawidłowa sieć startowa")
    seed = sorted({idx(i,n) for i in seed})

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
    started = time.monotonic()
    forced = {g[0] for g in protected if len(g)==1}
    forced_conflict = strict and any(len(forced.intersection(ids)) > maximum for maximum,ids in strict_caps)
    diagnostics = []
    certificate = None
    result = None
    if not forced_conflict:
        result = milp(np.asarray(objective),
                      integrality=np.r_[np.ones(n), np.zeros(len(objective)-n)],
                      bounds=Bounds(0., 1.),
                      constraints=LinearConstraint(matrix, -np.inf, np.asarray(upper)),
                      options={"time_limit": first_budget, "mip_rel_gap": .01})
        diagnostics.append({"stage":"strict" if strict else "relaxed", "status":int(result.status),
                            "message":str(getattr(result,"message",""))[:300],
                            "seconds":round(time.monotonic()-started,3),
                            "incumbent":result.x is not None})
        if result.x is not None and result.status in (0,1):
            values = result.x[:n]
            if all(math.isfinite(x) and abs(x-round(x))<=1e-5 for x in values):
                chosen = {i for i,x in enumerate(values) if x>.5}
                certificate = _evaluate(chosen,costs,pair_indices,parsed,protected,stop_specs,
                                        corridor_specs,strict_caps,min_served,max_lines,transfer_weight)
                if strict and certificate and certificate['corridorLimitRelaxed']:
                    certificate = None
    else:
        diagnostics.append({"stage":"strict","status":2,"message":"Sprzeczne obowiązkowe linie i limit korytarza","incumbent":False,
                            "forcedRoutes":len(forced)})
    if certificate is None and strict:
        # Use the remaining actual time, not just 35% after a fast infeasibility.
        relaxed = select_network(data,time_limit=max(.1,time_limit-(time.monotonic()-started)),_relax_corridors=True)
        relaxed['solverDiagnostics'] = diagnostics + relaxed.get('solverDiagnostics',[])
        return relaxed
    if certificate is None:
        certificate = _prune_candidates(costs,pair_indices,parsed,protected,stop_specs,
                                        corridor_specs,strict_caps,min_served,max_lines,transfer_weight,seed)
        if certificate is None:
            return {"ok":False,"error":"MILP sieci: brak zweryfikowanego rozwiązania dopuszczalnego",
                    "solverDiagnostics":diagnostics}
        # Give HiGHS a much smaller problem after a full-pool timeout.
        # All fallback routes remain eligible, so the protected feasible
        # solution exists in the restricted pool. No constraint is dropped.
        selected = set(certificate["selected"])
        aim = min(n, max(len(selected)+30, 2*len(selected)))
        source = "candidate-fallback"
        if n >= 60 and aim < n * .85:
            utility = [0.] * n
            for w,d,t in parsed:
                for i in d:
                    utility[i] += w
            ranked = sorted((i for i in range(n) if i not in selected),
                            key=lambda i:(i not in seed, -utility[i]/costs[i], i))
            pool = selected.union(ranked[:aim-len(selected)])
            bounds = np.ones(len(objective))
            bounds[:n] = [float(i in pool) for i in range(n)]
            retry_start = time.monotonic()
            retry = milp(np.asarray(objective),
                         integrality=np.r_[np.ones(n),np.zeros(len(objective)-n)],
                         bounds=Bounds(0.,bounds),
                         constraints=LinearConstraint(matrix,-np.inf,np.asarray(upper)),
                         options={"time_limit":8.,"mip_rel_gap":.01})
            diagnostics.append({"stage":"restricted","status":int(retry.status),"candidates":len(pool),
                                "message":str(getattr(retry,"message",""))[:300],
                                "seconds":round(time.monotonic()-retry_start,3),"incumbent":retry.x is not None})
            if retry.x is not None and retry.status in (0,1):
                values = retry.x[:n]
                if all(math.isfinite(x) and abs(x-round(x))<=1e-5 for x in values):
                    chosen = {i for i,x in enumerate(values) if x>.5}
                    trial = _evaluate(chosen,costs,pair_indices,parsed,protected,stop_specs,
                                      corridor_specs,strict_caps,min_served,max_lines,transfer_weight)
                    if trial and (trial['corridorExcess'] < certificate['corridorExcess'] or trial['corridorExcess'] == certificate['corridorExcess'] and trial['score'] >= certificate['score']-1e-7):
                        trial['fallbackDiagnostics']=certificate['fallbackDiagnostics']
                        certificate=trial; source="restricted-milp"
        return {"ok":True,**certificate,"optimal":False,"selectionSource":source,
                "solverDiagnostics":diagnostics,"gap":None,"modeledDemand":sum(w for w,_,_ in parsed)}
    gap = getattr(result,"mip_gap",None)
    return {"ok":True,**certificate,"optimal":result.status==0,"selectionSource":"milp",
            "solverDiagnostics":diagnostics,"gap":float(gap) if gap is not None and math.isfinite(gap) else None,
            "modeledDemand":sum(w for w,_,_ in parsed)}
