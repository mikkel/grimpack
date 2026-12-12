"""Mean effects with paired, seed-clustered uncertainty.

All alternatives at a decision share the same history. A single run can
contribute several such decisions. Resample or sum residuals by run, never
as if the rows or alternatives were independent.
"""
import numpy as np


def effect(delta, seeds):
    delta = np.asarray(delta, dtype=np.float64)
    assert delta.ndim == 1
    unique, group = np.unique(np.asarray(seeds), return_inverse=True)
    n = len(unique)
    if n < 2:
        return None
    mean = delta.mean()
    residual = np.bincount(group, weights=delta-mean)
    se = np.sqrt(residual @ residual * n/(n-1)) / len(delta)
    return {"difference": float(mean), "clusteredSE": float(se),
            "normal95": [float(mean - 1.96*se), float(mean + 1.96*se)],
            "decisions": len(delta), "seeds": n}


def coefficient(a, b):
    a = np.asarray(a, dtype=np.float64).reshape(-1)
    b = np.asarray(b, dtype=np.float64).reshape(-1)
    if a.std() and b.std():
        return float(np.corrcoef(a, b)[0, 1])
    return None
