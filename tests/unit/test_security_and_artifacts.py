from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest

from apps.api.ohmflux.storage.db import ArtifactStore

ROOT = Path(__file__).resolve().parents[2]
RESEARCH_DIR = ROOT / "data" / "research"


def test_artifact_store_blocks_path_traversal(tmp_path: Path):
    store = ArtifactStore(tmp_path / "artifacts")
    with pytest.raises(ValueError, match="Path traversal"):
        store.read_bytes("../secret.txt")
    with pytest.raises(ValueError, match="Path traversal"):
        store.read_bytes("..\\..\\windows\\win.ini")
    for key in ("/etc/passwd", "C:/Windows/win.ini", "a/../b", "a//b", "."):
        with pytest.raises(ValueError, match="Path traversal"):
            store.read_bytes(key)
    _, valid_key, _ = store.put_bytes(b"artifact")
    assert store.read_bytes(valid_key) == b"artifact"



def test_research_artifacts_integrity_and_honest_promotion_state():
    model_path = RESEARCH_DIR / "model_artifact.json"
    bench_path = RESEARCH_DIR / "benchmark_summary.json"
    assert model_path.exists() and bench_path.exists()

    model = json.loads(model_path.read_text(encoding="utf-8"))
    bench = json.loads(bench_path.read_text(encoding="utf-8"))

    # Verify model SHA-256 matches recorded hash
    recorded_hash = model.pop("model_hash")
    computed_hash = hashlib.sha256(
        json.dumps(model, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    assert recorded_hash == computed_hash
    assert bench["model_hash"] == recorded_hash

    # Verify promotion state matches gate booleans honestly
    gates = bench["promotion_gates"]
    all_passed = all(bool(g["passed"]) for g in gates.values())
    expected_state = "PROMOTED" if all_passed else "REFERENCE_ONLY"
    assert bench["promotion_state"] == expected_state

    # Verify zero pickle content markers
    assert "forest" in model and "trees" in model["forest"]
    assert len(model["forest"]["trees"]) > 0
