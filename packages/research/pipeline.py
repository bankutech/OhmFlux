from __future__ import annotations

import hashlib
import json
import math
import platform
import random
import statistics
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import scipy
import sklearn
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import GroupShuffleSplit

from packages.lab_core.features import FEATURE_NAMES, FEATURE_SCHEMA_VERSION, features_to_vector
from packages.lab_core.guard import evaluate_guard
from packages.lab_core.solvers import SOLVER_PROFILES, eligible_profiles, solve_with_profile

from .generator import GeneratedCase, generate_corpus

BASELINE_ID = "direct_splu"


def group_split_cases(
    cases: list[GeneratedCase], seed: int = 2027
) -> dict[str, list[GeneratedCase]]:
    """Leakage-resistant split: topology groups never span partitions; OOD family stays isolated."""
    ood = [c for c in cases if c.is_ood_family]
    in_dist = [c for c in cases if not c.is_ood_family]
    groups = np.asarray([c.group_id for c in in_dist])
    idx = np.arange(len(in_dist))

    gss_outer = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=seed)
    trainval_idx, test_idx = next(gss_outer.split(idx, groups=groups))

    tv_groups = groups[trainval_idx]
    gss_inner = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=seed + 1)
    tr_rel, va_rel = next(gss_inner.split(trainval_idx, groups=tv_groups))
    train_idx = trainval_idx[tr_rel]
    val_idx = trainval_idx[va_rel]

    split = {
        "train": [in_dist[i] for i in train_idx],
        "val": [in_dist[i] for i in val_idx],
        "test": [in_dist[i] for i in test_idx],
        "ood": ood,
    }
    # Assert zero group leakage
    for a, b in [("train", "val"), ("train", "test"), ("val", "test"), ("train", "ood")]:
        ga = {c.group_id for c in split[a]}
        gb = {c.group_id for c in split[b]}
        assert ga.isdisjoint(gb), f"Topology group leakage detected between {a} and {b}!"
    return split


def _benchmark_case(
    case: GeneratedCase,
    *,
    warmup: int = 1,
    repeats: int = 3,
    rng: random.Random,
    rtol: float = 1e-8,
    atol: float = 1e-10,
) -> dict[str, Any]:
    elig, _ = eligible_profiles(case.A, spd_certified=case.spd_certified)
    order = list(elig)
    rng.shuffle(order)

    per_method: dict[str, dict[str, Any]] = {}
    for pid in order:
        # Warmup (discarded)
        for _ in range(warmup):
            solve_with_profile(pid, case.A, case.b, spd_certified=case.spd_certified, rtol=rtol, atol=atol)

        times_ms: list[float] = []
        guard_ms_list: list[float] = []
        verified_count = 0
        last_res = None
        last_err = None
        last_iters = None
        for _ in range(repeats):
            att, _ = solve_with_profile(pid, case.A, case.b, spd_certified=case.spd_certified, rtol=rtol, atol=atol)
            g = evaluate_guard(case.A, case.b, att, rtol=rtol, atol=atol)
            total_attempt_ms = att.setup_ms + att.solve_ms + g.guard_ms
            times_ms.append(total_attempt_ms)
            guard_ms_list.append(g.guard_ms)
            if g.passed:
                verified_count += 1
            last_res = g.residual_rel
            last_err = None if g.passed else g.reason
            last_iters = att.iterations

        all_ok = verified_count == repeats
        per_method[pid] = {
            "median_ms": float(statistics.median(times_ms)),
            "mean_ms": float(statistics.mean(times_ms)),
            "guard_ms_median": float(statistics.median(guard_ms_list)),
            "verified_count": verified_count,
            "repeats": repeats,
            "all_verified": all_ok,
            "residual_rel": last_res,
            "iterations": last_iters,
            "error": last_err,
        }

    # Winner label: fastest median verified eligible method; ties within 5% prefer baseline
    verified_methods = [m for m, d in per_method.items() if d["all_verified"]]
    if BASELINE_ID in verified_methods:
        base_ms = per_method[BASELINE_ID]["median_ms"]
        best_m = min(verified_methods, key=lambda m: per_method[m]["median_ms"])
        best_ms = per_method[best_m]["median_ms"]
        if best_m != BASELINE_ID and best_ms >= base_ms * 0.95:
            winner = BASELINE_ID
        else:
            winner = best_m
    elif verified_methods:
        winner = min(verified_methods, key=lambda m: per_method[m]["median_ms"])
    else:
        winner = "NONE_VERIFIED"

    return {
        **case.metadata_dict(),
        "eligible_methods": elig,
        "methods": per_method,
        "winner": winner,
        "baseline_ms": per_method[BASELINE_ID]["median_ms"] if BASELINE_ID in per_method else None,
        "best_verified_ms": per_method[winner]["median_ms"] if winner in per_method else None,
    }


def _export_rf_to_json(clf: RandomForestClassifier) -> dict[str, Any]:
    """Serialize a scikit-learn RandomForestClassifier to pure JSON tree arrays (no pickle/joblib)."""
    classes = [str(c) for c in clf.classes_.tolist()]
    trees = []
    for est in clf.estimators_:
        t = est.tree_
        trees.append(
            {
                "children_left": t.children_left.tolist(),
                "children_right": t.children_right.tolist(),
                "feature": t.feature.tolist(),
                "threshold": [round(float(x), 8) for x in t.threshold.tolist()],
                "value": [
                    [float(v) for v in row[0]] for row in t.value.tolist()
                ],
            }
        )
    return {"classes": classes, "trees": trees}


def _predict_rf_json(model_json: dict[str, Any], x_vec: np.ndarray) -> dict[str, float]:
    classes: list[str] = model_json["classes"]
    n_classes = len(classes)
    probs = np.zeros(n_classes, dtype=np.float64)
    trees = model_json["trees"]
    for tr in trees:
        node = 0
        cl = tr["children_left"]
        cr = tr["children_right"]
        feat = tr["feature"]
        thr = tr["threshold"]
        val = tr["value"]
        while cl[node] != -1:
            if float(x_vec[feat[node]]) <= thr[node]:
                node = cl[node]
            else:
                node = cr[node]
        counts = np.asarray(val[node], dtype=np.float64)
        total = float(np.sum(counts))
        if total > 0:
            probs += counts / total
    if trees:
        probs /= len(trees)
    return {cls: float(p) for cls, p in zip(classes, probs.tolist())}


def predict_with_json_model(
    model_artifact: dict[str, Any],
    features: dict[str, float],
    eligible_methods: list[str],
    *,
    confidence_threshold: float | None = None,
) -> dict[str, Any]:
    """Run leakage-free adaptive solver prediction with OOD distance check and deterministic eligibility mask."""
    t0 = time.perf_counter_ns()
    vec = features_to_vector(features)
    mean = np.asarray(model_artifact["scaler"]["mean"], dtype=np.float64)
    std = np.asarray(model_artifact["scaler"]["std"], dtype=np.float64)
    z = (vec - mean) / np.where(std > 1e-12, std, 1.0)
    dist = float(np.linalg.norm(z) / math.sqrt(len(z)))
    ood_limit = float(model_artifact["ood"]["distance_threshold"])
    is_ood = dist > ood_limit

    conf_thr = (
        float(confidence_threshold)
        if confidence_threshold is not None
        else float(model_artifact["policy"]["confidence_threshold"])
    )

    if is_ood:
        return {
            "recommended_method": BASELINE_ID,
            "raw_top_method": BASELINE_ID,
            "confidence": 0.0,
            "is_ood": True,
            "ood_distance": round(dist, 4),
            "ood_threshold": round(ood_limit, 4),
            "reason": "OOD_ABSTAIN: outside trained feature distribution; using baseline reference.",
            "policy_ms": (time.perf_counter_ns() - t0) / 1e6,
            "probabilities": {},
        }

    probs = _predict_rf_json(model_artifact["forest"], vec)
    eligible_probs = {m: p for m, p in probs.items() if m in eligible_methods}
    if not eligible_probs:
        return {
            "recommended_method": BASELINE_ID,
            "raw_top_method": BASELINE_ID,
            "confidence": 0.0,
            "is_ood": False,
            "ood_distance": round(dist, 4),
            "ood_threshold": round(ood_limit, 4),
            "reason": "NO_ELIGIBLE_CANDIDATE",
            "policy_ms": (time.perf_counter_ns() - t0) / 1e6,
            "probabilities": probs,
        }

    top_m = max(eligible_probs, key=lambda m: eligible_probs[m])
    top_p = float(eligible_probs[top_m])
    if top_m != BASELINE_ID and top_p < conf_thr:
        chosen = BASELINE_ID
        reason = f"LOW_CONFIDENCE ({top_p:.2f} < {conf_thr:.2f}); deferring to baseline."
    else:
        chosen = top_m
        reason = "MODEL_SELECTED" if top_m != BASELINE_ID else "MODEL_PREFERS_BASELINE"

    return {
        "recommended_method": chosen,
        "raw_top_method": top_m,
        "confidence": round(top_p, 4),
        "is_ood": False,
        "ood_distance": round(dist, 4),
        "ood_threshold": round(ood_limit, 4),
        "reason": reason,
        "policy_ms": (time.perf_counter_ns() - t0) / 1e6,
        "probabilities": {k: round(v, 4) for k, v in sorted(probs.items())},
    }


def _paired_group_bootstrap(
    rows: list[dict[str, Any]], n_boot: int = 400, seed: int = 2027
) -> dict[str, float | None]:
    """Paired bootstrap of median speedup (baseline_ms / policy_ms) grouped by topology group."""
    by_group: dict[str, list[float]] = defaultdict(list)
    for r in rows:
        b_ms = r.get("baseline_ms")
        p_ms = r.get("policy_total_ms")
        if b_ms is not None and p_ms is not None and p_ms > 0:
            by_group[r["group_id"]].append(b_ms / p_ms)
    groups = list(by_group.keys())
    if not groups:
        return {"median_speedup": None, "ci_low": None, "ci_high": None, "n_groups": 0}
    rng = random.Random(seed)
    all_ratios = [x for vals in by_group.values() for x in vals]
    obs_med = float(statistics.median(all_ratios))
    if len(groups) == 1:
        return {"median_speedup": round(obs_med, 4), "ci_low": round(obs_med, 4), "ci_high": round(obs_med, 4), "n_groups": 1}

    boot_meds: list[float] = []
    for _ in range(n_boot):
        sampled = [rng.choice(groups) for _ in range(len(groups))]
        vals = [x for g in sampled for x in by_group[g]]
        boot_meds.append(float(statistics.median(vals)))
    boot_meds.sort()
    lo = boot_meds[int(0.025 * len(boot_meds))]
    hi = boot_meds[int(0.975 * len(boot_meds))]
    return {
        "median_speedup": round(obs_med, 4),
        "ci_low": round(lo, 4),
        "ci_high": round(hi, 4),
        "n_groups": len(groups),
    }


def evaluate_saved_policy(
    records: list[dict[str, Any]],
    model_artifact: dict[str, Any],
) -> dict[str, Any]:
    """Evaluate a frozen model artifact on a partition with full overhead and fallback accounting."""
    evaluated: list[dict[str, Any]] = []
    fallbacks = 0
    ood_count = 0
    regrets: list[float] = []
    base_times: list[float] = []
    pol_times: list[float] = []

    for r in records:
        pred = predict_with_json_model(model_artifact, r["features"], r["eligible_methods"])
        rec_m = pred["recommended_method"]
        overhead_ms = float(r["feature_ms"]) + float(pred["policy_ms"])
        m_info = r["methods"].get(rec_m)
        fallback_used = False
        if m_info and m_info["all_verified"]:
            pol_ms = overhead_ms + float(m_info["median_ms"])
        else:
            fallback_used = True
            fallbacks += 1
            b_info = r["methods"].get(BASELINE_ID)
            cand_ms = float(m_info["median_ms"]) if m_info else 0.0
            pol_ms = overhead_ms + cand_ms + (float(b_info["median_ms"]) if b_info else 0.0)

        if pred["is_ood"]:
            ood_count += 1

        b_ms = r.get("baseline_ms")
        best_ms = r.get("best_verified_ms")
        if b_ms is not None:
            base_times.append(float(b_ms))
        pol_times.append(pol_ms)
        if best_ms and best_ms > 0:
            regrets.append((pol_ms / float(best_ms)) - 1.0)

        evaluated.append(
            {
                "case_id": r["case_id"],
                "family_id": r["family_id"],
                "group_id": r["group_id"],
                "is_ood_family": r["is_ood_family"],
                "n": r["n"],
                "nnz": r["nnz"],
                "spd_certified": r["spd_certified"],
                "winner": r["winner"],
                "predicted": rec_m,
                "confidence": pred["confidence"],
                "is_ood": pred["is_ood"],
                "fallback_used": fallback_used,
                "baseline_ms": round(float(b_ms), 4) if b_ms is not None else None,
                "policy_total_ms": round(pol_ms, 4),
                "speedup": round(float(b_ms) / pol_ms, 4) if b_ms and pol_ms > 0 else None,
                "best_verified_ms": round(float(best_ms), 4) if best_ms is not None else None,
                "reason": pred["reason"],
            }
        )

    boot = _paired_group_bootstrap(evaluated)
    base_p95 = float(np.percentile(base_times, 95)) if base_times else None
    pol_p95 = float(np.percentile(pol_times, 95)) if pol_times else None
    tail_ratio = (pol_p95 / base_p95) if (base_p95 and pol_p95 and base_p95 > 0) else None
    med_regret = float(statistics.median(regrets)) if regrets else None
    correct_winner = sum(1 for e in evaluated if e["predicted"] == e["winner"])

    return {
        "n_cases": len(evaluated),
        "winner_accuracy": round(correct_winner / max(1, len(evaluated)), 4),
        "fallback_count": fallbacks,
        "fallback_rate": round(fallbacks / max(1, len(evaluated)), 4),
        "ood_count": ood_count,
        "ood_rate": round(ood_count / max(1, len(evaluated)), 4),
        "median_regret": round(med_regret, 4) if med_regret is not None else None,
        "baseline_p95_ms": round(base_p95, 4) if base_p95 is not None else None,
        "policy_p95_ms": round(pol_p95, 4) if pol_p95 is not None else None,
        "p95_tail_ratio": round(tail_ratio, 4) if tail_ratio is not None else None,
        "bootstrap": boot,
        "cases": evaluated,
    }


def run_research_pipeline(
    output_dir: Path,
    *,
    seed: int = 2027,
    cases_per_group: int = 2,
    warmup: int = 1,
    repeats: int = 3,
) -> dict[str, Any]:
    """Run the full reproducible research pipeline: generate → grouped split → benchmark → train → calibrate → evaluate → persist JSON."""
    output_dir.mkdir(parents=True, exist_ok=True)
    rng = random.Random(seed)
    cases = generate_corpus(seed=seed, cases_per_group=cases_per_group)
    split = group_split_cases(cases, seed=seed)

    bench: dict[str, list[dict[str, Any]]] = {}
    for part in ("train", "val", "test", "ood"):
        bench[part] = [
            _benchmark_case(c, warmup=warmup, repeats=repeats, rng=rng)
            for c in split[part]
        ]

    # Build train-only matrix
    train_rows = [r for r in bench["train"] if r["winner"] != "NONE_VERIFIED"]
    X_train = np.vstack([features_to_vector(r["features"]) for r in train_rows])
    y_train = np.asarray([r["winner"] for r in train_rows])

    mean = X_train.mean(axis=0)
    std = X_train.std(axis=0)
    Z_train = (X_train - mean) / np.where(std > 1e-12, std, 1.0)
    train_dists = np.linalg.norm(Z_train, axis=1) / math.sqrt(Z_train.shape[1])
    ood_threshold = float(np.quantile(train_dists, 0.95) * 1.25)

    clf = RandomForestClassifier(
        n_estimators=24,
        max_depth=5,
        min_samples_leaf=2,
        random_state=seed,
    )
    clf.fit(X_train, y_train)

    # Calibrate confidence threshold on validation only
    model_artifact: dict[str, Any] = {
        "schema_version": FEATURE_SCHEMA_VERSION,
        "algorithm": "RandomForestClassifier (JSON-serialized, pickle-free)",
        "seed": seed,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "feature_names": list(FEATURE_NAMES),
        "scaler": {
            "mean": [round(float(x), 8) for x in mean.tolist()],
            "std": [round(float(x), 8) for x in std.tolist()],
        },
        "ood": {"distance_threshold": round(ood_threshold, 6)},
        "policy": {"confidence_threshold": 0.70},
        "forest": _export_rf_to_json(clf),
    }

    best_thr = 0.70
    best_score = -1e9
    for cand_thr in (0.55, 0.65, 0.75, 0.80, 0.85):
        model_artifact["policy"]["confidence_threshold"] = cand_thr
        val_ev = evaluate_saved_policy(bench["val"], model_artifact)
        sp_val = val_ev["bootstrap"]["median_speedup"] or 0.0
        fb = val_ev["fallback_rate"]
        score = sp_val - 0.5 * fb
        if score > best_score:
            best_score = score
            best_thr = cand_thr
    model_artifact["policy"]["confidence_threshold"] = best_thr

    raw_model_bytes = json.dumps(model_artifact, sort_keys=True, separators=(",", ":")).encode("utf-8")
    model_hash = hashlib.sha256(raw_model_bytes).hexdigest()
    model_artifact["model_hash"] = model_hash

    val_eval = evaluate_saved_policy(bench["val"], model_artifact)
    test_eval = evaluate_saved_policy(bench["test"], model_artifact)
    ood_eval = evaluate_saved_policy(bench["ood"], model_artifact)

    # Promotion gate check (strict blueprint §10)
    boot = test_eval["bootstrap"]
    gate_speedup = (boot["median_speedup"] is not None) and (boot["median_speedup"] >= 1.10)
    gate_ci = (boot["ci_low"] is not None) and (boot["ci_low"] >= 1.0)
    gate_tail = (test_eval["p95_tail_ratio"] is not None) and (test_eval["p95_tail_ratio"] <= 1.10)
    promoted = bool(gate_speedup and gate_ci and gate_tail)

    winner_counts = {
        part: dict(Counter(r["winner"] for r in bench[part]))
        for part in ("train", "val", "test", "ood")
    }

    # Build lightweight homepage showcase trace using real solver runs on damped_rlc
    env_info = {
        "os": platform.platform(),
        "machine": platform.machine(),
        "python": platform.python_version(),
        "numpy": np.__version__,
        "scipy": scipy.__version__,
        "sklearn": sklearn.__version__,
        "blas_threads": 2,
        "warmup": warmup,
        "repeats": repeats,
    }
    env_hash = hashlib.sha256(json.dumps(env_info, sort_keys=True).encode()).hexdigest()[:16]

    summary = {
        "manifest_id": f"suite-{seed}-{env_hash[:8]}",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seed": seed,
        "env": env_info,
        "env_hash": env_hash,
        "model_hash": model_hash,
        "promotion_state": "PROMOTED" if promoted else "REFERENCE_ONLY",
        "promotion_gates": {
            "median_speedup_gte_1_10": {"passed": gate_speedup, "value": boot["median_speedup"]},
            "lower_95_ci_gte_1_00": {"passed": gate_ci, "value": boot["ci_low"]},
            "p95_tail_ratio_lte_1_10": {"passed": gate_tail, "value": test_eval["p95_tail_ratio"]},
        },
        "split_counts": {k: len(v) for k, v in bench.items()},
        "group_counts": {k: len({r["group_id"] for r in v}) for k, v in bench.items()},
        "winner_distribution": winner_counts,
        "confidence_threshold": best_thr,
        "ood_threshold": round(ood_threshold, 4),
        "partitions": {
            "val": val_eval,
            "test": test_eval,
            "ood": ood_eval,
        },
        "train_cases": [
            {
                "case_id": r["case_id"],
                "family_id": r["family_id"],
                "group_id": r["group_id"],
                "n": r["n"],
                "nnz": r["nnz"],
                "spd_certified": r["spd_certified"],
                "winner": r["winner"],
                "baseline_ms": round(float(r["baseline_ms"]), 4) if r["baseline_ms"] is not None else None,
            }
            for r in bench["train"]
        ],
    }

    (output_dir / "model_artifact.json").write_text(json.dumps(model_artifact, indent=2), encoding="utf-8")
    (output_dir / "benchmark_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary
