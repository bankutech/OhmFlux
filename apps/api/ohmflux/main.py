from __future__ import annotations

import json
import os
import queue
import threading
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from packages.lab_core import (
    AnalysisSpec,
    assemble_mna,
    get_preset,
    get_reference_status,
    list_presets,
    parse_netlist,
    validate_netlist,
)
from packages.lab_core.assemble import matrix_sparsity_preview
from packages.lab_core.solvers import SOLVER_PROFILES

from .schemas import (
    CreateProjectIn,
    CreateReportIn,
    CreateRevisionIn,
    CreateRunIn,
    UpdateSettingsIn,
    ValidateCircuitIn,
)
from .services import execute_simulation
from .services.runner import load_model_artifact
from .storage import ArtifactStore, DEFAULT_WORKSPACE_ID, Database
from .storage.db import SCHEMA_VERSION, utc_now

ROOT_DIR = Path(__file__).resolve().parents[3]
DATA_DIR = Path(os.environ.get("OHMFLUX_DATA_DIR", str(ROOT_DIR / "data")))
DB_PATH = DATA_DIR / "ohmflux.db"
ARTIFACT_DIR = DATA_DIR / "artifacts"
RESEARCH_DIR = ROOT_DIR / "data" / "research"
MODEL_PATH = RESEARCH_DIR / "model_artifact.json"
BENCHMARK_PATH = RESEARCH_DIR / "benchmark_summary.json"
WEB_DIST_DIR = ROOT_DIR / "apps" / "web" / "dist"


class BoundedWorker:
    """Single-worker FIFO executor with explicit queue bound and cancellation flags."""

    def __init__(self, db: Database, store: ArtifactStore, max_pending: int = 8):
        self.db = db
        self.store = store
        self.max_pending = max_pending
        self._queue: queue.Queue[tuple[str, dict[str, Any]]] = queue.Queue(maxsize=max_pending)
        self._cancel_flags: set[str] = set()
        self._lock = threading.Lock()
        self._active_run_id: str | None = None
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="ohmflux-worker")

    def start(self) -> None:
        if not self._thread.is_alive():
            self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def queue_size(self) -> int:
        return self._queue.qsize()

    def active_run_id(self) -> str | None:
        with self._lock:
            return self._active_run_id

    def request_cancel(self, run_id: str) -> None:
        with self._lock:
            self._cancel_flags.add(run_id)

    def _is_cancelled(self, run_id: str) -> bool:
        with self._lock:
            return run_id in self._cancel_flags

    def enqueue(self, run_id: str, job: dict[str, Any]) -> None:
        try:
            self._queue.put_nowait((run_id, job))
        except queue.Full:
            raise HTTPException(
                status_code=429,
                detail={"code": "QUEUE_FULL", "message": "Local worker queue is saturated. Retry shortly."},
                headers={"Retry-After": "2"},
            )

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                run_id, job = self._queue.get(timeout=0.3)
            except queue.Empty:
                continue
            with self._lock:
                self._active_run_id = run_id
            try:
                if self._is_cancelled(run_id):
                    self._mark_cancelled(run_id)
                    continue
                self._execute_job(run_id, job)
            except Exception as exc:
                self._mark_failed(run_id, f"WORKER_ERROR: {type(exc).__name__}")
            finally:
                with self._lock:
                    self._active_run_id = None
                    self._cancel_flags.discard(run_id)
                self._queue.task_done()

    def _mark_cancelled(self, run_id: str) -> None:
        now = utc_now()
        with self.db._lock:
            conn = self.db.connect()
            try:
                conn.execute(
                    "UPDATE run SET state='CANCELLED', final_reason='Cancelled before completion.', updated_at=?, completed_at=? WHERE id=?",
                    (now, now, run_id),
                )
                conn.commit()
            finally:
                conn.close()
        self.db.record_event(run_id, "CANCELLED", {"message": "Cancelled by user."})

    def _mark_failed(self, run_id: str, reason: str) -> None:
        now = utc_now()
        with self.db._lock:
            conn = self.db.connect()
            try:
                conn.execute(
                    "UPDATE run SET state='FAILED', final_reason=?, verification_label='failed', updated_at=?, completed_at=? WHERE id=?",
                    (reason, now, now, run_id),
                )
                conn.commit()
            finally:
                conn.close()
        self.db.record_event(run_id, "FAILED", {"reason": reason})

    def _execute_job(self, run_id: str, job: dict[str, Any]) -> None:
        for stage in ("ASSEMBLING", "SELECTING", "SOLVING"):
            if self._is_cancelled(run_id):
                self._mark_cancelled(run_id)
                return
            with self.db._lock:
                conn = self.db.connect()
                try:
                    conn.execute("UPDATE run SET state=?, updated_at=? WHERE id=?", (stage, utc_now(), run_id))
                    conn.commit()
                finally:
                    conn.close()
            self.db.record_event(run_id, stage, {"stage": stage})

        analysis = AnalysisSpec(**job["analysis"])
        result = execute_simulation(
            job["netlist"],
            job["title"],
            analysis,
            mode=job["mode"],
            requested_method=job.get("requested_method"),
            model_path=MODEL_PATH,
            cancel_check=lambda: self._is_cancelled(run_id),
        )

        if result["state"] == "CANCELLED":
            self._mark_cancelled(run_id)
            return

        series_art_id = None
        if result.get("series") is not None:
            payload = json.dumps(result["series"], separators=(",", ":")).encode("utf-8")
            series_art_id = self.db.save_artifact(
                self.store,
                data=payload,
                kind="waveform",
                mime="application/json",
                ext="json",
            )

        now = utc_now()
        with self.db._lock:
            conn = self.db.connect()
            try:
                conn.execute(
                    """
                    UPDATE run
                    SET state=?, chosen_method=?, fallback_used=?, verification_label=?,
                        final_reason=?, result_summary_json=?, features_json=?, sparsity_json=?,
                        policy_json=?, updated_at=?, completed_at=?
                    WHERE id=?
                    """,
                    (
                        result["state"],
                        result["chosen_method"],
                        1 if result["fallback_used"] else 0,
                        result["verification_label"],
                        result["final_reason"],
                        json.dumps(result["summary"]),
                        json.dumps(result["features"]),
                        json.dumps(result["sparsity"]),
                        json.dumps(result["policy"]),
                        now,
                        now,
                        run_id,
                    ),
                )
                for att in result["attempts"]:
                    conn.execute(
                        """
                        INSERT INTO attempt(
                            id, run_id, method_id, attempt_order, config_hash, setup_ms, feature_ms,
                            policy_ms, solve_ms, guard_ms, cpu_ms, solver_info, iterations,
                            residual_rel, residual_abs, backward_error, outcome, reason, error,
                            warnings_json, reused_factor
                        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                        """,
                        (
                            str(uuid.uuid4()),
                            run_id,
                            att["method_id"],
                            att["order"],
                            att["config_hash"],
                            att["setup_ms"],
                            att["feature_ms"],
                            att["policy_ms"],
                            att["solve_ms"],
                            att["guard_ms"],
                            att["cpu_ms"],
                            att["solver_info"],
                            att["iterations"],
                            att["residual_rel"],
                            att["residual_abs"],
                            att["backward_error"],
                            att["outcome"],
                            att["reason"],
                            att["error"],
                            json.dumps(att["warnings"]),
                            1 if att.get("reused_factor") else 0,
                        ),
                    )
                if series_art_id:
                    conn.execute(
                        "INSERT OR IGNORE INTO run_artifact(run_id, artifact_id, purpose) VALUES (?, ?, 'waveform')",
                        (run_id, series_art_id),
                    )
                conn.commit()
            finally:
                conn.close()

        self.db.record_event(
            run_id,
            result["state"],
            {
                "chosen_method": result["chosen_method"],
                "fallback_used": result["fallback_used"],
                "verification_label": result["verification_label"],
                "final_reason": result["final_reason"],
            },
        )


db = Database(DB_PATH)
store = ArtifactStore(ARTIFACT_DIR)
worker = BoundedWorker(db, store, max_pending=8)


def _seed_starter_projects() -> None:
    with db._lock:
        conn = db.connect()
        try:
            count = conn.execute("SELECT COUNT(*) FROM project").fetchone()[0]
            if count > 0:
                return
            for pid in ("rc_lowpass", "damped_rlc", "resistor_ladder", "voltage_divider", "wheatstone_bridge"):
                preset = get_preset(pid)
                if not preset:
                    continue
                ast, _ = preset
                proj_id = str(uuid.uuid4())
                rev_id = str(uuid.uuid4())
                now = utc_now()
                conn.execute(
                    """
                    INSERT INTO project(id, workspace_id, name, description, family, current_revision_id, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        proj_id,
                        DEFAULT_WORKSPACE_ID,
                        ast.title,
                        f"Starter educational fixture ({ast.metadata.get('family', 'passive')}).",
                        str(ast.metadata.get("family", "passive")),
                        rev_id,
                        now,
                        now,
                    ),
                )
                conn.execute(
                    """
                    INSERT INTO circuit_revision(id, project_id, revision_no, canonical_ast_json, netlist_text, canonical_hash, grammar_version, source_kind, created_at)
                    VALUES (?, ?, 1, ?, ?, ?, ?, 'preset', ?)
                    """,
                    (
                        rev_id,
                        proj_id,
                        json.dumps(ast.to_dict()),
                        ast.to_netlist(),
                        ast.canonical_hash(),
                        ast.grammar_version,
                        now,
                    ),
                )
            conn.commit()
        finally:
            conn.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    _seed_starter_projects()
    worker.start()
    yield
    worker.stop()


app = FastAPI(title="OhmFlux Local API", version="0.1.0", lifespan=lifespan)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response: Response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    return response


@app.get("/api/v1/health")
def get_health():
    model = load_model_artifact(MODEL_PATH)
    return {
        "status": "ok",
        "schema_version": SCHEMA_VERSION,
        "queue_pending": worker.queue_size(),
        "queue_max": worker.max_pending,
        "active_run_id": worker.active_run_id(),
        "reference": get_reference_status(),
        "model_loaded": model is not None,
        "model_hash": model.get("model_hash") if model else None,
        "artifact_disk_bytes": store.disk_usage_bytes(),
    }


@app.get("/api/v1/presets")
def api_presets():
    return {"presets": list_presets()}


@app.get("/api/v1/solvers")
def api_solvers():
    return {
        "solvers": [
            {
                "id": p.id,
                "label": p.label,
                "kind": p.kind,
                "requires_spd": p.requires_spd,
                "allows_complex": p.allows_complex,
                "is_baseline": p.is_baseline,
                "config_hash": p.config_hash(),
            }
            for p in SOLVER_PROFILES.values()
        ]
    }


@app.get("/api/v1/showcase")
def api_showcase():
    """Return a real, live-computed damped RLC transient + sparsity matrix preview for the homepage hero."""
    preset = get_preset("damped_rlc")
    assert preset is not None
    ast, analysis = preset
    res = execute_simulation(
        ast.to_netlist(),
        ast.title,
        analysis,
        mode="adaptive",
        model_path=MODEL_PATH,
    )
    bench = None
    if BENCHMARK_PATH.exists():
        b = json.loads(BENCHMARK_PATH.read_text(encoding="utf-8"))
        bench = {
            "manifest_id": b["manifest_id"],
            "promotion_state": b["promotion_state"],
            "split_counts": b["split_counts"],
            "test_bootstrap": b["partitions"]["test"]["bootstrap"],
            "test_winner_accuracy": b["partitions"]["test"]["winner_accuracy"],
            "test_fallback_rate": b["partitions"]["test"]["fallback_rate"],
            "ood_rate": b["partitions"]["ood"]["ood_rate"],
        }
    return {
        "circuit": ast.to_dict(),
        "simulation": {
            "state": res["state"],
            "chosen_method": res["chosen_method"],
            "verification_label": res["verification_label"],
            "fallback_used": res["fallback_used"],
            "summary": res["summary"],
            "sparsity": res["sparsity"],
            "attempts": res["attempts"],
            "policy": res["policy"],
            "series": res["series"],
        },
        "benchmark_snapshot": bench,
    }


@app.post("/api/v1/circuits/validate")
def api_validate(body: ValidateCircuitIn):
    result = validate_netlist(body.netlist, title=body.title)
    if result["valid"] and result["ast"] is not None:
        ast, _ = parse_netlist(body.netlist, title=body.title)
        if ast is not None:
            mna = assemble_mna(ast)
            result["mna_preview"] = {
                "n_unknowns": mna.n,
                "nnz": int(mna.G.nnz),
                "spd_certified": mna.spd_certified,
                "sparsity": matrix_sparsity_preview(mna.G, max_bins=24),
            }
    return result


@app.get("/api/v1/projects")
def list_projects(q: str = Query(default="", max_length=120)):
    with db._lock:
        conn = db.connect()
        try:
            if q.strip():
                rows = conn.execute(
                    """
                    SELECT p.*, r.revision_no, r.canonical_hash,
                           (SELECT state FROM run WHERE project_id=p.id ORDER BY created_at DESC LIMIT 1) AS last_run_state,
                           (SELECT id FROM run WHERE project_id=p.id ORDER BY created_at DESC LIMIT 1) AS last_run_id
                    FROM project p
                    LEFT JOIN circuit_revision r ON r.id = p.current_revision_id
                    WHERE p.archived_at IS NULL AND (p.name LIKE ? OR p.description LIKE ?)
                    ORDER BY p.updated_at DESC
                    """,
                    (f"%{q.strip()}%", f"%{q.strip()}%"),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT p.*, r.revision_no, r.canonical_hash,
                           (SELECT state FROM run WHERE project_id=p.id ORDER BY created_at DESC LIMIT 1) AS last_run_state,
                           (SELECT id FROM run WHERE project_id=p.id ORDER BY created_at DESC LIMIT 1) AS last_run_id
                    FROM project p
                    LEFT JOIN circuit_revision r ON r.id = p.current_revision_id
                    WHERE p.archived_at IS NULL
                    ORDER BY p.updated_at DESC
                    """
                ).fetchall()
            return {"projects": [dict(row) for row in rows]}
        finally:
            conn.close()


@app.post("/api/v1/projects", status_code=201)
def create_project(body: CreateProjectIn):
    if body.preset_id:
        preset = get_preset(body.preset_id)
        if not preset:
            raise HTTPException(status_code=404, detail={"code": "PRESET_NOT_FOUND", "message": "Unknown preset ID."})
        ast, _ = preset
        netlist = ast.to_netlist()
        family = str(ast.metadata.get("family", "preset"))
        source_kind = "preset"
    elif body.netlist:
        ast, issues = parse_netlist(body.netlist, title=body.name)
        if issues or ast is None:
            raise HTTPException(
                status_code=422,
                detail={"code": "INVALID_CIRCUIT", "message": issues[0].message, "details": [i.to_dict() for i in issues]},
            )
        netlist = ast.to_netlist()
        family = "custom"
        source_kind = "netlist"
    else:
        preset = get_preset("rc_lowpass")
        assert preset is not None
        ast, _ = preset
        netlist = ast.to_netlist()
        family = "rc_filter"
        source_kind = "preset"

    proj_id = str(uuid.uuid4())
    rev_id = str(uuid.uuid4())
    now = utc_now()
    with db._lock:
        conn = db.connect()
        try:
            conn.execute(
                """
                INSERT INTO project(id, workspace_id, name, description, family, current_revision_id, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (proj_id, DEFAULT_WORKSPACE_ID, body.name, body.description, family, rev_id, now, now),
            )
            conn.execute(
                """
                INSERT INTO circuit_revision(id, project_id, revision_no, canonical_ast_json, netlist_text, canonical_hash, grammar_version, source_kind, created_at)
                VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)
                """,
                (
                    rev_id,
                    proj_id,
                    json.dumps(ast.to_dict()),
                    netlist,
                    ast.canonical_hash(),
                    ast.grammar_version,
                    source_kind,
                    now,
                ),
            )
            conn.commit()
        finally:
            conn.close()
    return {"id": proj_id, "current_revision_id": rev_id, "name": body.name}


@app.get("/api/v1/projects/{project_id}")
def get_project(project_id: str):
    with db._lock:
        conn = db.connect()
        try:
            proj = conn.execute("SELECT * FROM project WHERE id=?", (project_id,)).fetchone()
            if not proj:
                raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Project not found."})
            revs = conn.execute(
                "SELECT id, project_id, revision_no, canonical_hash, grammar_version, source_kind, created_at, netlist_text, canonical_ast_json FROM circuit_revision WHERE project_id=? ORDER BY revision_no DESC",
                (project_id,),
            ).fetchall()
            runs = conn.execute(
                "SELECT id, revision_id, mode, state, chosen_method, fallback_used, verification_label, final_reason, created_at, completed_at FROM run WHERE project_id=? ORDER BY created_at DESC LIMIT 30",
                (project_id,),
            ).fetchall()
            rev_list = []
            for r in revs:
                d = dict(r)
                d["ast"] = json.loads(d.pop("canonical_ast_json"))
                rev_list.append(d)
            return {"project": dict(proj), "revisions": rev_list, "runs": [dict(r) for r in runs]}
        finally:
            conn.close()


@app.post("/api/v1/projects/{project_id}/revisions", status_code=201)
def create_revision(project_id: str, body: CreateRevisionIn):
    with db._lock:
        conn = db.connect()
        try:
            proj = conn.execute("SELECT * FROM project WHERE id=?", (project_id,)).fetchone()
            if not proj:
                raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Project not found."})
            ast, issues = parse_netlist(body.netlist, title=body.title or str(proj["name"]), source_kind=body.source_kind)
            if issues or ast is None:
                raise HTTPException(
                    status_code=422,
                    detail={"code": "INVALID_CIRCUIT", "message": issues[0].message, "details": [i.to_dict() for i in issues]},
                )
            next_no = int(
                conn.execute("SELECT COALESCE(MAX(revision_no), 0) + 1 FROM circuit_revision WHERE project_id=?", (project_id,)).fetchone()[0]
            )
            rev_id = str(uuid.uuid4())
            now = utc_now()
            conn.execute(
                """
                INSERT INTO circuit_revision(id, project_id, revision_no, parent_revision_id, canonical_ast_json, netlist_text, canonical_hash, grammar_version, source_kind, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    rev_id,
                    project_id,
                    next_no,
                    proj["current_revision_id"],
                    json.dumps(ast.to_dict()),
                    ast.to_netlist(),
                    ast.canonical_hash(),
                    ast.grammar_version,
                    body.source_kind,
                    now,
                ),
            )
            conn.execute("UPDATE project SET current_revision_id=?, updated_at=? WHERE id=?", (rev_id, now, project_id))
            conn.commit()
            return {"id": rev_id, "revision_no": next_no, "canonical_hash": ast.canonical_hash(), "ast": ast.to_dict(), "netlist_text": ast.to_netlist()}
        finally:
            conn.close()


@app.get("/api/v1/runs")
def list_runs(limit: int = Query(default=40, ge=1, le=200)):
    with db._lock:
        conn = db.connect()
        try:
            rows = conn.execute(
                """
                SELECT r.id, r.project_id, p.name AS project_name, r.revision_id, r.mode, r.state,
                       r.chosen_method, r.fallback_used, r.verification_label, r.final_reason,
                       r.analysis_json, r.result_summary_json, r.created_at, r.completed_at
                FROM run r
                LEFT JOIN project p ON p.id = r.project_id
                ORDER BY r.created_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
            out = []
            for row in rows:
                d = dict(row)
                d["analysis"] = json.loads(d.pop("analysis_json"))
                d["summary"] = json.loads(d.pop("result_summary_json")) if d.get("result_summary_json") else None
                out.append(d)
            return {"runs": out}
        finally:
            conn.close()


@app.post("/api/v1/runs", status_code=202)
def create_run(body: CreateRunIn):
    analysis = AnalysisSpec(**body.analysis.model_dump())
    a_issues = analysis.validate()
    if a_issues:
        raise HTTPException(
            status_code=422,
            detail={"code": "INVALID_ANALYSIS", "message": a_issues[0].message, "details": [i.to_dict() for i in a_issues]},
        )

    with db._lock:
        conn = db.connect()
        try:
            if body.idempotency_key:
                existing = conn.execute(
                    "SELECT id, state FROM run WHERE workspace_id=? AND idempotency_key=?",
                    (DEFAULT_WORKSPACE_ID, body.idempotency_key),
                ).fetchone()
                if existing:
                    return {
                        "run_id": existing["id"],
                        "state": existing["state"],
                        "status_url": f"/api/v1/runs/{existing['id']}",
                        "idempotent_replay": True,
                    }
            rev = conn.execute(
                "SELECT r.*, p.name AS project_name FROM circuit_revision r JOIN project p ON p.id=r.project_id WHERE r.id=?",
                (body.revision_id,),
            ).fetchone()
            if not rev:
                raise HTTPException(status_code=404, detail={"code": "REVISION_NOT_FOUND", "message": "Circuit revision not found."})

            run_id = str(uuid.uuid4())
            now = utc_now()
            conn.execute(
                """
                INSERT INTO run(
                    id, workspace_id, project_id, revision_id, input_hash, idempotency_key,
                    analysis_json, mode, requested_method, state, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'QUEUED', ?, ?)
                """,
                (
                    run_id,
                    DEFAULT_WORKSPACE_ID,
                    rev["project_id"],
                    rev["id"],
                    rev["canonical_hash"],
                    body.idempotency_key,
                    json.dumps(analysis.to_dict()),
                    body.mode,
                    body.requested_method,
                    now,
                    now,
                ),
            )
            conn.commit()
        finally:
            conn.close()

    db.record_event(run_id, "QUEUED", {"mode": body.mode, "analysis": analysis.type})
    worker.enqueue(
        run_id,
        {
            "netlist": rev["netlist_text"],
            "title": rev["project_name"],
            "analysis": analysis.to_dict(),
            "mode": body.mode,
            "requested_method": body.requested_method,
        },
    )
    return {"run_id": run_id, "state": "QUEUED", "status_url": f"/api/v1/runs/{run_id}"}


@app.get("/api/v1/runs/{run_id}")
def get_run(run_id: str):
    with db._lock:
        conn = db.connect()
        try:
            row = conn.execute(
                """
                SELECT r.*, p.name AS project_name, rev.revision_no
                FROM run r
                LEFT JOIN project p ON p.id=r.project_id
                LEFT JOIN circuit_revision rev ON rev.id=r.revision_id
                WHERE r.id=?
                """,
                (run_id,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Run not found."})
            attempts = conn.execute(
                "SELECT * FROM attempt WHERE run_id=? ORDER BY attempt_order ASC",
                (run_id,),
            ).fetchall()
            d = dict(row)
            d["analysis"] = json.loads(d.pop("analysis_json"))
            d["summary"] = json.loads(d.pop("result_summary_json")) if d.get("result_summary_json") else None
            d["features"] = json.loads(d.pop("features_json")) if d.get("features_json") else None
            d["sparsity"] = json.loads(d.pop("sparsity_json")) if d.get("sparsity_json") else None
            d["policy"] = json.loads(d.pop("policy_json")) if d.get("policy_json") else None
            att_list = []
            for a in attempts:
                ad = dict(a)
                ad["warnings"] = json.loads(ad.pop("warnings_json"))
                att_list.append(ad)
            d["attempts"] = att_list
            return d
        finally:
            conn.close()


@app.get("/api/v1/runs/{run_id}/events")
def get_run_events(run_id: str, after: int = Query(default=0, ge=0)):
    with db._lock:
        conn = db.connect()
        try:
            rows = conn.execute(
                "SELECT sequence, stage, payload_json, created_at FROM job_event WHERE run_id=? AND sequence>? ORDER BY sequence ASC",
                (run_id, after),
            ).fetchall()
            return {
                "events": [
                    {
                        "sequence": r["sequence"],
                        "stage": r["stage"],
                        "payload": json.loads(r["payload_json"]),
                        "created_at": r["created_at"],
                    }
                    for r in rows
                ]
            }
        finally:
            conn.close()


@app.get("/api/v1/runs/{run_id}/timeseries")
def get_run_timeseries(run_id: str, max_points: int = Query(default=500, ge=10, le=5000)):
    with db._lock:
        conn = db.connect()
        try:
            art = conn.execute(
                """
                SELECT a.relative_key
                FROM run_artifact ra
                JOIN artifact a ON a.id = ra.artifact_id
                WHERE ra.run_id=? AND ra.purpose='waveform'
                LIMIT 1
                """,
                (run_id,),
            ).fetchone()
            if not art:
                return {"available": False, "series": None}
            data = json.loads(store.read_bytes(art["relative_key"]).decode("utf-8"))
            xs = data.get("x", [])
            n = len(xs)
            if n > max_points and n > 0:
                step = max(1, n // max_points)
                idxs = list(range(0, n, step))
                if idxs[-1] != n - 1:
                    idxs.append(n - 1)
                data["x"] = [xs[i] for i in idxs]
                data["channels"] = {k: [v[i] for i in idxs] for k, v in data.get("channels", {}).items()}
                if "reference_channels" in data:
                    data["reference_channels"] = {k: [v[i] for i in idxs] for k, v in data["reference_channels"].items()}
                data["decimated"] = True
            else:
                data["decimated"] = False
            return {"available": True, "series": data}
        finally:
            conn.close()


@app.post("/api/v1/runs/{run_id}/cancel")
def cancel_run(run_id: str):
    worker.request_cancel(run_id)
    return {"run_id": run_id, "cancellation_requested": True}


@app.get("/api/v1/benchmarks")
def get_benchmarks():
    if not BENCHMARK_PATH.exists():
        return {"available": False, "summary": None}
    return {"available": True, "summary": json.loads(BENCHMARK_PATH.read_text(encoding="utf-8"))}


@app.get("/api/v1/models")
def get_models():
    model = load_model_artifact(MODEL_PATH)
    bench = json.loads(BENCHMARK_PATH.read_text(encoding="utf-8")) if BENCHMARK_PATH.exists() else None
    if model is None:
        return {"models": [], "active_model_hash": None}
    return {
        "active_model_hash": model["model_hash"],
        "models": [
            {
                "id": model["model_hash"][:12],
                "model_hash": model["model_hash"],
                "algorithm": model["algorithm"],
                "schema_version": model["schema_version"],
                "trained_at": model["trained_at"],
                "feature_count": len(model["feature_names"]),
                "feature_names": model["feature_names"],
                "tree_count": len(model["forest"]["trees"]),
                "classes": model["forest"]["classes"],
                "confidence_threshold": model["policy"]["confidence_threshold"],
                "ood_threshold": model["ood"]["distance_threshold"],
                "promotion_state": bench["promotion_state"] if bench else "REFERENCE_ONLY",
                "promotion_gates": bench["promotion_gates"] if bench else {},
                "split_counts": bench["split_counts"] if bench else {},
                "env": bench["env"] if bench else {},
            }
        ],
    }


@app.post("/api/v1/reports", status_code=201)
def create_report(body: CreateReportIn):
    if body.run_id:
        data = get_run(body.run_id)
        payload = json.dumps({"kind": "run_report", "generated_at": utc_now(), "run": data}, indent=2).encode("utf-8")
        manifest_hash = data.get("input_hash", "")
    elif body.suite_id:
        bench = get_benchmarks()
        payload = json.dumps({"kind": "benchmark_report", "generated_at": utc_now(), "benchmark": bench["summary"]}, indent=2).encode("utf-8")
        manifest_hash = (bench["summary"] or {}).get("manifest_id", "")
    else:
        raise HTTPException(status_code=422, detail={"code": "MISSING_SOURCE", "message": "Provide run_id or suite_id."})

    art_id = db.save_artifact(store, data=payload, kind="report", mime="application/json", ext="json")
    rep_id = str(uuid.uuid4())
    with db._lock:
        conn = db.connect()
        try:
            conn.execute(
                "INSERT INTO report(id, workspace_id, run_id, suite_id, artifact_id, manifest_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (rep_id, DEFAULT_WORKSPACE_ID, body.run_id, body.suite_id, art_id, manifest_hash, utc_now()),
            )
            conn.commit()
        finally:
            conn.close()
    return {"id": rep_id, "artifact_id": art_id, "download_url": f"/api/v1/artifacts/{art_id}"}


@app.get("/api/v1/artifacts/{artifact_id}")
def download_artifact(artifact_id: str):
    with db._lock:
        conn = db.connect()
        try:
            row = conn.execute("SELECT * FROM artifact WHERE id=?", (artifact_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Artifact not found."})
            data = store.read_bytes(row["relative_key"])
            return Response(content=data, media_type=row["mime"])
        finally:
            conn.close()


@app.get("/api/v1/settings")
def get_settings():
    with db._lock:
        conn = db.connect()
        try:
            row = conn.execute("SELECT settings_json FROM workspace WHERE id=?", (DEFAULT_WORKSPACE_ID,)).fetchone()
            return {"settings": json.loads(row["settings_json"]) if row else {}}
        finally:
            conn.close()


@app.patch("/api/v1/settings")
def update_settings(body: UpdateSettingsIn):
    with db._lock:
        conn = db.connect()
        try:
            row = conn.execute("SELECT settings_json FROM workspace WHERE id=?", (DEFAULT_WORKSPACE_ID,)).fetchone()
            current = json.loads(row["settings_json"]) if row else {}
            updates = {k: v for k, v in body.model_dump().items() if v is not None}
            current.update(updates)
            conn.execute("UPDATE workspace SET settings_json=? WHERE id=?", (json.dumps(current), DEFAULT_WORKSPACE_ID))
            conn.commit()
            return {"settings": current}
        finally:
            conn.close()


if WEB_DIST_DIR.exists():
    assets_dir = WEB_DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        candidate = (WEB_DIST_DIR / full_path).resolve()
        if full_path and candidate.is_file() and candidate.is_relative_to(WEB_DIST_DIR.resolve()):
            return FileResponse(candidate)
        return FileResponse(WEB_DIST_DIR / "index.html")
