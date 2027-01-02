from __future__ import annotations

import hashlib
import json
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DEFAULT_WORKSPACE_ID = "00000000-0000-4000-8000-000000000001"
SCHEMA_VERSION = 1

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS workspace (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    schema_version INTEGER NOT NULL,
    settings_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS project (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspace(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    family TEXT NOT NULL DEFAULT 'custom',
    archived_at TEXT,
    current_revision_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS circuit_revision (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    revision_no INTEGER NOT NULL,
    parent_revision_id TEXT,
    canonical_ast_json TEXT NOT NULL,
    netlist_text TEXT NOT NULL,
    canonical_hash TEXT NOT NULL,
    grammar_version TEXT NOT NULL,
    source_kind TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(project_id, revision_no)
);

CREATE TABLE IF NOT EXISTS artifact (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspace(id) ON DELETE CASCADE,
    sha256 TEXT NOT NULL,
    kind TEXT NOT NULL,
    mime TEXT NOT NULL,
    relative_key TEXT NOT NULL,
    bytes INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(workspace_id, sha256, kind)
);

CREATE TABLE IF NOT EXISTS run (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspace(id) ON DELETE CASCADE,
    project_id TEXT REFERENCES project(id) ON DELETE SET NULL,
    revision_id TEXT REFERENCES circuit_revision(id) ON DELETE SET NULL,
    parent_run_id TEXT,
    input_hash TEXT NOT NULL,
    idempotency_key TEXT,
    analysis_json TEXT NOT NULL,
    mode TEXT NOT NULL CHECK(mode IN ('baseline','adaptive','manual')),
    requested_method TEXT,
    state TEXT NOT NULL CHECK(state IN (
        'DRAFT','VALIDATING','QUEUED','ASSEMBLING','SELECTING',
        'SOLVING','VERIFYING','VERIFIED','VERIFIED_FALLBACK','FAILED','CANCELLED','INTERRUPTED'
    )),
    chosen_method TEXT,
    fallback_used INTEGER NOT NULL DEFAULT 0,
    verification_label TEXT,
    final_reason TEXT,
    result_summary_json TEXT,
    features_json TEXT,
    sparsity_json TEXT,
    policy_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT,
    UNIQUE(workspace_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS attempt (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES run(id) ON DELETE CASCADE,
    method_id TEXT NOT NULL,
    attempt_order INTEGER NOT NULL,
    config_hash TEXT NOT NULL,
    setup_ms REAL NOT NULL,
    feature_ms REAL NOT NULL,
    policy_ms REAL NOT NULL,
    solve_ms REAL NOT NULL,
    guard_ms REAL NOT NULL,
    cpu_ms REAL NOT NULL,
    solver_info INTEGER,
    iterations INTEGER,
    residual_rel REAL,
    residual_abs REAL,
    backward_error REAL,
    outcome TEXT NOT NULL,
    reason TEXT,
    error TEXT,
    warnings_json TEXT NOT NULL DEFAULT '[]',
    reused_factor INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS job_event (
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL REFERENCES run(id) ON DELETE CASCADE,
    stage TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS run_artifact (
    run_id TEXT NOT NULL REFERENCES run(id) ON DELETE CASCADE,
    artifact_id TEXT NOT NULL REFERENCES artifact(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL,
    PRIMARY KEY(run_id, artifact_id, purpose)
);

CREATE TABLE IF NOT EXISTS report (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspace(id) ON DELETE CASCADE,
    run_id TEXT REFERENCES run(id) ON DELETE SET NULL,
    suite_id TEXT,
    artifact_id TEXT NOT NULL REFERENCES artifact(id) ON DELETE CASCADE,
    manifest_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class ArtifactStore:
    def __init__(self, root: Path):
        self.root = root.resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _safe_path(self, relative_key: str) -> Path:
        # Stored keys use POSIX separators on every platform; never accept
        # Windows drive/UNC syntax or alternate path separators.
        if (
            not relative_key
            or "\\" in relative_key
            or ":" in relative_key
            or "\x00" in relative_key
            or any(part in {"", ".", ".."} for part in relative_key.split("/"))
        ):
            raise ValueError("Path traversal blocked in artifact store.")
        candidate = (self.root / relative_key).resolve()
        if not candidate.is_relative_to(self.root):
            raise ValueError("Path traversal blocked in artifact store.")
        return candidate

    def put_bytes(self, data: bytes, ext: str = "json") -> tuple[str, str, int]:
        sha = hashlib.sha256(data).hexdigest()
        safe_ext = "".join(ch for ch in ext if ch.isalnum()) or "bin"
        rel = f"{sha[:2]}/{sha}.{safe_ext}"
        path = self._safe_path(rel)
        path.parent.mkdir(parents=True, exist_ok=True)
        if not path.exists():
            tmp = path.with_suffix(f".{uuid.uuid4().hex[:8]}.tmp")
            tmp.write_bytes(data)
            tmp.replace(path)
        return sha, rel, len(data)

    def read_bytes(self, relative_key: str) -> bytes:
        path = self._safe_path(relative_key)
        return path.read_bytes()

    def disk_usage_bytes(self) -> int:
        total = 0
        for p in self.root.rglob("*"):
            if p.is_file():
                total += p.stat().st_size
        return total


class Database:
    def __init__(self, db_path: Path):
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._init_schema()

    def connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=15.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def _init_schema(self) -> None:
        with self._lock:
            conn = self.connect()
            try:
                conn.executescript(SCHEMA_SQL)
                now = utc_now()
                settings = {
                    "blas_threads": 2,
                    "wall_timeout_s": 30.0,
                    "queue_max_pending": 8,
                    "reduced_motion": False,
                    "default_rtol": 1e-8,
                    "default_atol": 1e-10,
                }
                conn.execute(
                    """
                    INSERT OR IGNORE INTO workspace(id, title, created_at, schema_version, settings_json)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (DEFAULT_WORKSPACE_ID, "OhmFlux Local Lab", now, SCHEMA_VERSION, json.dumps(settings)),
                )
                # Recover any interrupted jobs from a previous unclean shutdown
                conn.execute(
                    """
                    UPDATE run
                    SET state='INTERRUPTED',
                        final_reason='Server restarted while job was active.',
                        updated_at=?
                    WHERE state IN ('QUEUED','VALIDATING','ASSEMBLING','SELECTING','SOLVING','VERIFYING')
                    """,
                    (now,),
                )
                conn.commit()
            finally:
                conn.close()

    def record_event(self, run_id: str, stage: str, payload: dict[str, Any]) -> None:
        with self._lock:
            conn = self.connect()
            try:
                conn.execute(
                    "INSERT INTO job_event(run_id, stage, payload_json, created_at) VALUES (?, ?, ?, ?)",
                    (run_id, stage, json.dumps(payload), utc_now()),
                )
                conn.commit()
            finally:
                conn.close()

    def save_artifact(
        self,
        store: ArtifactStore,
        *,
        data: bytes,
        kind: str,
        mime: str,
        ext: str,
        workspace_id: str = DEFAULT_WORKSPACE_ID,
    ) -> str:
        sha, rel, size = store.put_bytes(data, ext=ext)
        with self._lock:
            conn = self.connect()
            try:
                row = conn.execute(
                    "SELECT id FROM artifact WHERE workspace_id=? AND sha256=? AND kind=?",
                    (workspace_id, sha, kind),
                ).fetchone()
                if row:
                    return str(row["id"])
                art_id = str(uuid.uuid4())
                conn.execute(
                    """
                    INSERT INTO artifact(id, workspace_id, sha256, kind, mime, relative_key, bytes, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (art_id, workspace_id, sha, kind, mime, rel, size, utc_now()),
                )
                conn.commit()
                return art_id
            finally:
                conn.close()
