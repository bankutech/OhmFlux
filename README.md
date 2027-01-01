# OhmFlux

**Live public demo:** [https://ohmflux.vercel.app](https://ohmflux.vercel.app)

Recorded educational evidence explorer; new simulations require local installation.

**Adaptive Circuit Solver & Numerical Evidence Workbench**  
Local-first Windows ARM64 engineering research product independently inspired by SCETATHON 2.0 (Industry 5.0 · IN-07 Track A).

> Choose the solver that fits the circuit. Prove the answer is still correct.

## Status & Honest Scope
- **Independent research & portfolio product** — not an official SCETATHON submission, certified EDA tool, or safety sign-off instrument.
- **In scope:** Ordinary educational passive networks (`R`, `C`, `L`, bounded independent `V`/`I` sources, explicit ground `0`/`GND`) across DC operating point (`G x = z`), AC frequency sweep (`(G + jωC) x = z`), and fixed-step implicit backward Euler transient (`A = G + C/h`), plus generic sparse square systems.
- **Out of scope:** Arbitrary SPICE directives (`.include`, `.control`, `.model`), transistors, hazardous voltages, weapons/guidance, user-supplied `pickle`/`joblib`, paid APIs, or public compute endpoints.
- **External reference:** `ngspice` is not bundled/installed on this host, so runs execute in `guard_only` mode and are labeled `linear_residual_checked` against the internal direct sparse LU baseline (`direct_splu`).

## Measured ARM64 Benchmark Snapshot (`suite-2027-eee80acb`)
Run on Windows 11 ARM64 (`Python 3.13.17`, `NumPy 2.6.0`, `SciPy 1.18.1`, `scikit-learn 1.10.0`, `OPENBLAS_NUM_THREADS=2`):

| Metric | Value | Gate | Result |
|---|---:|---:|---|
| Split (`train` / `val` / `test` / `ood`) | `24 / 10 / 12 / 4` cases (`12 / 5 / 6 / 2` groups) | Zero group leakage | PASS |
| Test median speedup (paired 95% group CI) | `0.0776×` (`[0.0749, 0.0986]`) | `≥ 1.10×`, CI low `≥ 1.00` | FAIL |
| Test p95 tail ratio vs baseline | `8.713×` | `≤ 1.10×` | FAIL |
| Test winner accuracy / fallback rate | `41.7%` / `0.0%` | Reported honestly | — |
| **Registry Promotion State** | **`REFERENCE_ONLY`** | All gates pass | **Not promoted** |

Why `REFERENCE_ONLY`? On sub-millisecond sparse systems (`n ≤ 256`), Python feature extraction and tree traversal overhead exceeds `splu` factorization time. OhmFlux enforces its predeclared promotion gates and defaults safely to the direct sparse LU baseline rather than claiming an unverified speedup.

## Architecture
- `packages/lab_core/` — strict positive allowlist parser, canonical circuit AST & SHA-256 hash, deterministic MNA assembler (`COO → sorted CSC`), pre-solve sparse feature extractor, deterministic solver eligibility (`direct_splu`, `direct_mmd_ata`, SPD-certified `cg_diag`, `gmres_none`, `gmres_ilu`, `bicgstab_none`), and independent residual/backward-error guard with fallback.
- `packages/research/` — seeded corpus generator with topology-grouped splits (`train`/`val`/`test` + held-out `ood` family), real CPU benchmark runner, **pickle-free JSON-serialized** `RandomForestClassifier`, confidence calibration, OOD abstention, and paired topology-group bootstrap 95% CI.
- `apps/api/ohmflux/` — FastAPI loopback server (`127.0.0.1`), SQLite WAL persistence with restart recovery, SHA-256 content-addressed artifact store, single bounded FIFO worker queue with cancellation & idempotency replay.
- `apps/web/` — React + Vite + TypeScript strict UI featuring a unified spatial RLC circuit → sparse MNA matrix → live computed transient hero artwork (pointer/touch spring tilt, 5 s phase playback, Play/Pause, keyboard arrows, hover crosshair, reduced-motion support) plus Workbench, Run Inspector, Benchmarks, Models, Method, and Settings routes.
- `data/research/` — frozen benchmark snapshot (`benchmark_summary.json`) and SHA-256 hashed JSON policy model (`model_artifact.json`).

## Local Launch (Windows PowerShell)
```powershell
# Quick launch (uses .venv, binds 127.0.0.1:8000, serves built SPA)
.\scripts\run_local.ps1

# Or manual setup from scratch:
uv venv .venv --python 3.13
uv pip install --python .venv\Scripts\python.exe -r requirements.txt
Set-Location apps\web
pnpm install --frozen-lockfile
pnpm run build
Set-Location ..\..
.\scripts\run_local.ps1
```

## Verification & CI
```powershell
# Unit, numerical, security, artifact integrity & API integration tests
.\.venv\Scripts\python.exe -m pytest tests -v

# Frontend strict typecheck & production build
Set-Location apps\web
pnpm run build
```
GitHub Actions workflow: [.github/workflows/ci.yml](.github/workflows/ci.yml).

## License & Attribution
MIT License ([LICENSE](LICENSE)) · Third-party & challenge attribution in [NOTICE](NOTICE) · Security model in [docs/SECURITY.md](docs/SECURITY.md).


## Hosted portfolio demo

The public Vercel build is a static, read-only replay of the existing educational backend showcase and measured benchmark/model snapshots. It retains the interactive homepage, response inspector, benchmark partitions and model registry; it cannot submit a solve, upload a netlist, access private local workspace state or invoke the private API. To run the full local workbench, follow the launch steps above.

Reproduce the frozen educational evidence with `.venv/Scripts/python.exe scripts/export_public_demo.py` from the repository root. The exporter uses a temporary isolated data directory and only the fixed authored educational showcase plus tracked benchmark/model metadata. Then in `apps/web`, run `pnpm run build:demo` (Vercel root: `apps/web`, output: `dist-demo`). Measured times are recorded local CPU values, not the visitor's browser performance.
