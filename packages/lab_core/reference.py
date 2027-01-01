from __future__ import annotations

import shutil
from typing import Any


def get_reference_status() -> dict[str, Any]:
    """Report availability of optional external ngspice reference comparator. Never claims availability without a verified binary."""
    path = shutil.which("ngspice")
    if not path:
        return {
            "ngspice_available": False,
            "mode": "guard_only",
            "reason": "ngspice binary not found on PATH. Runs are verified by internal direct sparse LU baseline and independent residual/backward-error guard.",
        }
    return {
        "ngspice_available": False,
        "mode": "guard_only",
        "reason": f"ngspice detected at {path}, disabled pending verified sandbox/isolation test on this host.",
    }
