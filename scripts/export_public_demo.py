from __future__ import annotations

"""Publish a fixed, educational-only snapshot of the existing demo evidence."""

import json
import os
import sys
import tempfile
from pathlib import Path

from fastapi.encoders import jsonable_encoder

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
out = ROOT / "apps" / "web" / "public" / "demo-data"
out.mkdir(parents=True, exist_ok=True)

# Isolate the API import from the user's local workspace; never read its database.
with tempfile.TemporaryDirectory(prefix="ohmflux-public-demo-") as temp_dir:
    os.environ["OHMFLUX_DATA_DIR"] = temp_dir
    from apps.api.ohmflux.main import api_showcase, get_benchmarks, get_models

    snapshots = {
        "showcase": api_showcase(),
        "benchmarks": get_benchmarks(),
        "models": get_models(),
    }
    showcase = snapshots["showcase"]
    simulation = showcase["simulation"]
    assert simulation["state"] in {"VERIFIED", "VERIFIED_FALLBACK"}
    assert simulation["series"]["x"]
    assert snapshots["benchmarks"]["available"]
    assert showcase["benchmark_snapshot"]["promotion_state"] == snapshots["benchmarks"]["summary"]["promotion_state"]

    for name, value in snapshots.items():
        path = out / (name + ".json")
        path.write_text(
            json.dumps(jsonable_encoder(value), ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n",
            encoding="utf-8",
        )
        print(f"{name}: {path.stat().st_size} bytes")
    print(f"snapshot: {simulation['state']}; {len(simulation['series']['x'])} samples; {showcase['benchmark_snapshot']['promotion_state']}")
