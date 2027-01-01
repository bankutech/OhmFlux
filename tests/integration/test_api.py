from __future__ import annotations

import time

from fastapi.testclient import TestClient

from apps.api.ohmflux.main import app


def test_api_health_and_presets():
    with TestClient(app) as client:
        r = client.get("/api/v1/health")
        assert r.status_code == 200
        h = r.json()
        assert h["status"] == "ok"
        assert h["reference"]["ngspice_available"] is False
        assert h["reference"]["mode"] == "guard_only"

        p = client.get("/api/v1/presets")
        assert p.status_code == 200
        ids = {x["id"] for x in p.json()["presets"]}
        assert {"rc_lowpass", "voltage_divider", "resistor_ladder", "damped_rlc"}.issubset(ids)


def test_api_validate_rejects_unsupported_directive():
    with TestClient(app) as client:
        r = client.post(
            "/api/v1/circuits/validate",
            json={"netlist": ".include secret.sp\nR1 a 0 1k\n", "title": "bad"},
        )
        assert r.status_code == 200
        data = r.json()
        assert data["valid"] is False
        assert data["issues"][0]["code"] == "UNSUPPORTED_DIRECTIVE"


def test_api_project_run_lifecycle_and_idempotency():
    with TestClient(app) as client:
        pr = client.post(
            "/api/v1/projects",
            json={"name": "Integration Test Divider", "preset_id": "voltage_divider"},
        )
        assert pr.status_code == 201
        rev_id = pr.json()["current_revision_id"]

        run_payload = {
            "revision_id": rev_id,
            "analysis": {"type": "dc_op"},
            "mode": "manual",
            "requested_method": "cg_diag",
            "idempotency_key": "integ-test-cg-fallback-01",
        }
        r1 = client.post("/api/v1/runs", json=run_payload)
        assert r1.status_code == 202
        run_id = r1.json()["run_id"]

        # Idempotency replay returns same run_id
        r2 = client.post("/api/v1/runs", json=run_payload)
        assert r2.status_code == 202
        assert r2.json()["run_id"] == run_id

        # Poll until terminal state
        state = "QUEUED"
        data = {}
        for _ in range(40):
            gr = client.get(f"/api/v1/runs/{run_id}")
            assert gr.status_code == 200
            data = gr.json()
            state = data["state"]
            if state in ("VERIFIED", "VERIFIED_FALLBACK", "FAILED", "CANCELLED"):
                break
            time.sleep(0.1)

        # CG is ineligible on voltage_divider -> must safely fall back to direct_splu
        assert state == "VERIFIED_FALLBACK"
        assert data["fallback_used"] == 1
        assert data["chosen_method"] == "direct_splu"
        assert len(data["attempts"]) == 2
        assert abs(data["summary"]["values"]["V(n2)"] - 6.0) < 1e-8

        # Report generation and artifact download
        rep = client.post("/api/v1/reports", json={"run_id": run_id})
        assert rep.status_code == 201
        art = client.get(rep.json()["download_url"])
        assert art.status_code == 200
        assert "VERIFIED_FALLBACK" in art.text
