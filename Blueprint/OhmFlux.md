# OhmFlux

## Production blueprint — Adaptive Circuit Solver & Numerical Evidence Workbench

**Edition:** 1.0 · 1 January 2027 · Product and research specification  
**Product owner:** Sagnik Mitra · B.Tech CSE (AI & ML), SRMIST  
**Challenge inspiration:** SCETATHON 2.0 · Industry 5.0 · IN-07 Track A  
**Release state:** Proposed product, not implemented. No experiments or benchmark results exist yet. Every performance threshold below is a proposed acceptance target, not an achieved metric.

> **Choose the solver that fits the circuit. Prove the answer is still correct.**
>
> OhmFlux is a local-first engineering research workbench which learns to select numerical solvers for ordinary educational circuit simulation, measures runtime, validates accuracy against independent references, and falls back instead of returning an untrustworthy result. The machine learning recommends a method; a deterministic numerical guard decides whether the solution is acceptable.

## 1. Opportunity, challenge mapping and value proposition

Official SCETATHON 2.0 is scheduled for 29–30 January 2027 at Sarvajanik College of Engineering & Technology, Surat. Its Industry 5.0 challenge IN-07 distinguishes Track A, learning-based improvements to circuit or timing simulation runtime while maintaining numerical accuracy, from Track B, agent-assisted physical design. OhmFlux specifically addresses Track A through adaptive sparse linear solves. The source is the organizer's [challenge board](https://www.scetathon.com/). This is an independently proposed portfolio project inspired by that problem, not an official organizer solution, registration, submission, prize or partnership.

The technical bottleneck is not that ML should approximate voltages and hope for correctness. Ordinary educational circuits produce sparse systems; no one numerical method is optimal for every matrix structure, size, conditioning and right-hand side. Direct factorization may be reliable but costly on some structures; iterative approaches can converge quickly on suitable inputs yet stall, break down or lose accuracy. A policy estimating the most promising eligible solver can reduce unnecessary work. It cannot replace the scientific model or validation.

The system separates selection (measurable supervised learning) from solution (well-defined numerical routines with verification). It accepts a tightly bounded set of educational passive analog circuits and generic sparse matrices, constructs canonical numerical problems, exposes evidence from competing methods, and preserves reproducible experiments. The result is a software product, not a physical electronics kit.

| Stakeholder | Existing friction | Outcome |
|---|---|---|
| Engineering student | Simulation feels like a black box | Editable educational example, matrix inspector and solver evidence |
| Numerical ML researcher | Multiple scripts and poorly tracked experiments | Versioned dataset, grouped split, method comparisons and auditable model registry |
| Educator | Hard to demonstrate algorithm behavior visually | Controlled presets, result traces, printable worksheets and exact manifest |
| Software engineer | Tuning based on intuition; regressions lack context | API, pinned baselines, guarded policy and structured diagnostics |
| Recruiter | Conventional AI projects end with a prediction and dashboard | End-to-end scientific ML, real solver, quantitative evaluation and premium engineering UX |

Business value is experimentally measured speed and numerical fidelity, not an advertised universal percentage. Do not market it as a sign-off tool, certified circuit simulator or replacement for professional validation. An accurate, reproducible negative result is worthwhile scientific work.

### Scope and intentional boundaries

In scope: ordinary passive resistors, capacitors, inductors, bounded independent sources for linear educational analog examples, DC/AC/fixed-step transient numerical experiments, reviewed generic square sparse mathematical matrices, and solver selection. Source values are abstract simulation parameters, not instructions for physical construction.

Out of scope: weapons or weapon-specific hardware, targeting, guidance, surveillance, production chip tape-out, real-world safety-critical electrical engineering, hazardous high-voltage systems, transistor model libraries, arbitrary executable SPICE directives, automatic operation of real equipment, and engineering sign-off. Never infer physical safety from a numerical residual. Additional industrial applications require separately reviewed validation, not a feature toggle.

### Product principles

- Numerical correctness comes before speed. Questionable results are withheld, explained or replaced by the reference.
- Scope is explicit. Reject unsupported syntax rather than guessing behavior.
- Charts derive from real runs or clearly identified original fixtures; no invented metrics.
- Offline operation is first class. No required model API, telemetry, cloud token or account.
- The frontend guides an engineering decision, not a collage of KPI cards.
- Each report identifies the immutable input, model, settings, dataset split and environment.

## 2. Research landscape and differentiation

| Reference | What it provides | OhmFlux distinction |
|---|---|---|
| [ngspice](https://ngspice.sourceforge.io/) | Mature general-purpose circuit simulation and batch operation | Independent reference for bounded lab examples; not repackaged as an original engine |
| [KiCad simulator](https://docs.kicad.org/8.0/en/eeschema/eeschema.html) | Schematic simulation workflow using ngspice | Numerical method research and teaching, not PCB layout or full EDA |
| [LTspice](https://www.analog.com/en/resources/design-tools-and-calculators/LTspice-simulator.html) | Schematic capture, waveform display and simulation | No proprietary engine; transparent adaptive recommendation and benchmark audit |
| [SciPy sparse methods](https://docs.scipy.org/doc/scipy/reference/sparse.linalg.html) | Direct and iterative numerical routines | Learns an eligible configuration and verifies answers before exposure |
| [SuiteSparse Collection](https://sparse.tamu.edu/about) | Curated real-application sparse matrices and provenance | Optional external numerical generalization suite, separate from generated circuits |

No competitor search alone establishes “world-first” novelty. The defensible original contribution is an evidence-first adaptive policy, clearly bounded MNA engine, reproducible experiment management, failure-aware solver workflows, and coherent interactive product. Research algorithm selection and sparse numerical literature before claiming novel science; a robust replication-plus-extension is a valid portfolio result.

## 3. Product scope, priorities and acceptance

The target is complete portfolio-grade V1, not a hackathon MVP. P0 establishes the critical numerical core; P1 is mandatory for the full product; P2 is optional only after V1 gates pass.

| Capability | Priority | Acceptance evidence |
|---|---:|---|
| Local installation and health | P0 | ARM64/WSL dependency check, one-command launch, missing-reference diagnosis |
| Circuit editor and canonical revisions | P0 | Edit sources, nodes, passive components; create, clone, validate, save |
| Educational preset library | P0 | Divider, ladder, bridge, RC low-pass, damped RLC and sparse grid documented and checked |
| Restricted netlist import | P0 | Allowlisted syntax, line-specific errors, unsupported input never reaches worker |
| Numerical assembly and sparse solve | P0 | Independent matrix assembly, ordering and reference tests |
| Baseline direct solution | P0 | Versioned numeric routine with known educational examples |
| Candidate benchmark | P0 | Repeated elapsed times, resources, all failures retained |
| Adaptive learning policy | P0 | Real training labels, independent holdout, confidence and OOD abstention |
| Correctness guard and fallback | P0 | Invalid candidate never presented as verified; preserve failure and fallback evidence |
| Simulation inspector | P0 | Schematic, sparsity, waveform/residual, method and explicit status |
| Independent reference comparator | P1 | Supported responses compared with separate generated-only ngspice reference |
| Experiment suite manager | P1 | Frozen manifest, seed, split, methods and rerun/export |
| Queue and cancellation | P1 | Running/verified/fallback/failed/cancelled; release resources on stop |
| Dataset laboratory | P1 | Generate, inspect, filter, freeze groups, show provenance |
| Model registry and card | P1 | Version hash, actual split, features, metrics, promotion/rollback |
| Benchmark evidence | P1 | Distributions, accuracy, uncertainty, strata and failure cases |
| Report export | P1 | JSON/CSV, accessible print/PDF, exact manifest and units |
| Responsive accessible UI | P1 | 320–1920 px journeys, keyboard, reduced motion |
| Recoverable history | P1 | Restart recovers status; backup, export and reset controls |
| Read-only public demo | P2 | Labelled replay of synthetic fixtures; no public compute or upload |
| More solver configurations | P2 | Only after separately validated eligibility and resource limits |

No disabled fake features, invented metrics, placeholder controls or claimed release before all required gates. A reference-only research release can be valid if adaptive metrics disappoint, but it must be explicitly labelled and not described as an achieved adaptive acceleration product.

## 4. Users, journeys and information architecture

**Student** needs a fast way to understand sparse solves. Entry journey: landing → preset → editor → compare → inspect verification → export. Target useful first result in under three minutes after installation.

**Researcher** freezes a dataset split, benchmarks competing configurations, trains policy, inspects discordant holdout cases, registers model only if gates pass. Outcome: a reproducible experiment citation, not a screenshot of a leaderboard.

**Instructor** selects an analytic educational example, provides consistent manifest, asks learners to predict convergence and compare. Baseline/manual methods remain available without a learned model.

**Returning developer** reruns an old case on a new version. Compares hashes and metadata, pins earlier validated method, sees differences without rewriting history.

| Route | Screen / task | Required state handling |
|---|---|---|
| / | Public product story and real workflow links | local lab, methods, explicitly labelled replay |
| /workspace | Projects, history, new/import | empty, local storage unavailable |
| /workspace/new | Choose preset or manual circuit | unsaved draft not persisted without save |
| /workspace/projects/:id | Project details and immutable revisions | missing ID, clone/export/archive |
| /workbench/:projectId/:revisionId | Editor, schematic, settings and run | dirty edit, validation errors |
| /runs/:runId | Pipeline, attempts, results and reference | queued/running/fallback/failed/cancelled/reconnect |
| /compare | Pick comparable runs | input/settings compatibility check |
| /benchmarks | Research suites | empty starter suite, actual metrics only |
| /benchmarks/:suiteId | Per-case results and methodology | split/seed/env manifests, failures |
| /datasets | Dataset catalog and provenance | generated/public/optional acquisition |
| /datasets/:datasetId | Case data, groups and split | frozen manifests, version creation |
| /models | Candidate and active model registry | no model → reference available |
| /models/:modelId | Model card and promotion gate | explicit rejection, rollback |
| /reports | Reports and exports | immutable sources, print/download |
| /docs | Methods, grammar, tutorials, citations | offline search of bundled docs |
| /settings | Local limits, health, motion, storage | scoped backup/reset |
| /about | Scope, license, version, challenge attribution | no unofficial affiliation claims |

Routes have stable IDs. State must survive reload without global selected-tab tricks. Public showcase cannot access local files or execute submissions.

## 5. Frontend design direction — the precision instrument

### Concept: “A lab at the speed of thought”

Use an editorial ivory canvas, deep cobalt engineering ink, understated copper circuit traces, and graphite instrument panels. It should feel like a scientific notebook combined with a modern scope, not a generic dark AI SaaS. The homepage hero uses original SVG of a sparse matrix transforming through an ordered row into a measured waveform. The motion explains the workflow; no decorative 3D, particles, giant glow, fake telemetry, animated stock graphics, or video background.

Desktop composition is a large editorial heading and concise one-line explanation on ivory beside an original technical illustration. One primary action “Open the lab”, secondary “See the method.” Below, a single staged pipeline links circuit, matrix, method and verification. Surface an actually recorded experiment only after it exists, labelled replay if precomputed. Until then display a clearly identified illustrative sample with no claimed runtime. Next explain deterministic fallback. End with straightforward method/license links, actual repo and independent challenge attribution, no fake testimonials/customer counts.

| Token | Specification |
|---|---|
| Paper | #F5F3EB warm ivory research surface |
| Cobalt | #1B3665 deep engineering ink for headings and blueprint lines |
| Graphite | #10171C main instrument screen |
| Instrument surface | #182630 panels, grid and inspector |
| Copper | #A86039 restrained trace accents, adjust contrast for text |
| Signal teal | #62EAD5 verified path on dark only, not decorative everywhere |
| Warning amber | #F3B766 uncertainty, OOD or fallback |
| Failure vermilion | #EF7970 failure; never sole indicator |
| Body ink | #17242D on light; #E6EFEE on dark |
| Typography | Self-hosted licensed grotesk (Inter or suitable equivalent); distinct serif-free editorial display; IBM Plex Mono or equivalent for numeric values |
| Layout | Desktop 12-column, tablet 6-column, mobile 4-column; 1440px max; full-bleed plots where appropriate |
| Geometry | 2–5px instrument edges; lines rather than card borders everywhere; 4/8/12/16/24/32/48/64 spacing |
| Icons | Original accessible schematic SVG, licensed functional icon set; 1.5px consistent strokes |

Actual rendered contrast must meet 4.5:1 for ordinary text, 3:1 for meaningful non-text UI and large text where applicable; adjust copper and muted colors. Status is text, icon and color, not color alone. Typography uses tabular numeric figures, native labels and one H1. No repetitive generic eyebrow labels, marketing jargon, or unnecessary heading duplicates.

Motion specification: 650–900ms once-through hero sequence; no scroll-jacking; 160ms inspector drawer and 120ms hover; actual job lifecycle drives progress labels (no fake percentages). Scope waveform draws over 240ms only on first verified result, then stable. Prefers-reduced-motion or setting disables animation or uses short opacity transition. Graph diagrams have a complete keyboard-accessible table alternative. Never require WebGL or Blender. Plot dense series using bounded canvas/SVG and label display decimation; expose exact downloadable data.

### Page-by-page wireframes

**Home — visual hierarchy**

```
[OhmFlux]                                      Lab  Benchmarks  Method
--------------------------------------------------------------------
Choose the solver               [Blueprint/circuit-to-matrix diagram]
that fits the circuit.          [Scope panel: illustrative waveform]
Prove the answer.               [Accessible explanation]
[Open the lab] [See method]
--------------------------------------------------------------------
Circuit → sparse system → eligible solver → validation
--------------------------------------------------------------------
Reproducible experiment          Case / method / guard / evidence
Why the guard matters            Reasons for abstention and fallback
[Open example]                   [Read method]
--------------------------------------------------------------------
Independent research project · docs / licenses / privacy
```

Hero is editorial, not gradient cards. Mobile shows heading and primary CTA before diagram; no required scrolling animation for navigation.

**Workspace:** top bar with local status, new project and search. Project table: name / revision / analysis / last status / actions, then recent runs, starter presets with simple schematic thumbnail SVG. Mobile stacks rows with textual headings rather than clipping columns. Empty state leads directly to built-in preset. Search stays on device.

**New/project details:** choose template or manual; form validates name and bounded options. Project details include immutable revision ID, description, last actual run, clone/export/archive. Archive non-destructive with undo; deletion explicit and scoped. Warn about unsaved draft if switching.

**Workbench — signature interaction**

```
[OhmFlux / RC Low-pass r3]                       [Validate] [Run]
-------------------------------------------------------------------
Circuit outline/editor      | Schematic canvas     | Inspector
[Form] [Netlist]            | nodes / elements     | analysis
components & values         | selection / zoom     | time/freq grid
line error references       | [text alternative]   | tolerance
                            |                      | solver mode
-------------------------------------------------------------------
Compiler diagnostics / actual recent run log (collapsible)
```

Form and restricted text editor share one typed representation; diagram dragging changes only layout in V1, not arbitrary electrical connections. Selection highlights component, both nodes and accessible list entry. Keyboard support for full editing and run. Mobile uses tabs for form and diagram, stacked run sheet, generous 44px actions, no nested horizontal scrolling. Diagram zoom has buttons and reset; use CSS scaling carefully. Error focus jumps to first invalid component but preserves all inputs.

**Run inspection:** concise header identifies case, analysis, origin, version and state. Timeline shows validating, assembling, selecting, solving, checking. Verified result has waveform/reference overlay and separate uncertainty/error panel, units, selectable channels and common cursor. Candidate attempts show convergence status, residual, duration, warning and fallback reason. Feature list, eligible set, model version and actual confidence in inspector. OOD message “Reference-only: outside trained distribution.” Failure screen has diagnostics and retry controls with no invented flat-line plot. Cancel remains visible during execution; disconnected browser resumes actual status from event cursor.

**Compare:** select two to four runs. Check physical input hash, analysis and tolerances match before displaying ratio. Different cases can be compared descriptively, no speedup claim. Shared chart axes, toggle baseline/candidate/errors, actual timing breakdown, tabular values and export of both manifests. On mobile use a single chart with stacked settings; never overlay inaccessible legend.

**Benchmarks:** research-paper-like console; header exact dataset version, split, environment, model/timing policy and sample count. Primary section latency distribution or error scatter; strata controls, consistent binning and units. Every point links case/manifest. Table lists censored, failed, unsupported and verified cases; default view never quietly drops failures. Mobile charts stack; labelled scroll only for complex table plus CSV alternative. Include actual bootstrap interval, not false confidence graphs.

**Data lab:** actual sparse matrix glyph gallery with synthetic/public badges. Row details: dimensions, nonzeros, structure, source, seed, family, hash, split. Generate version, Build split and Benchmark buttons enabled only for valid inputs. Estimate time/disk conservatively after a pilot and label estimates. Progress actual counts. Never call generated cases industrial measurements.

**Models:** active/candidate history, train/validation/test identities, baseline comparison, environment and gate status. Card shows feature schema, confidence calibration, limitations, class distribution, OOD and reasons for failed promotion. Train action queues local job. Promotion explicit, auditable and reversible; baseline works when no model exists.

**Reports:** paper-like view; contents, input, method, actual plots, numerical comparison, failures, limitations and citations. Print CSS keeps plots and typography usable; export real JSON/CSV/PDF/print view; regenerate from immutable runs without mutation.

**Docs:** tutorials, grammar and units, analysis assumptions, solver eligibility, residual/fallback interpretation, experiment walkthrough, limitations, attribution, installation and troubleshooting. Use offline search of bundled text. Valid supported examples only.

**Settings/about:** resource bounds, worker status, database storage, backups, fonts/motion, keyboard shortcuts, installed software and license. No secrets dumped. Deleting workspace shows exact record/file scope and confirms; export selected artifacts intentionally. About distinguishes independent portfolio study from organizer and states scope.

## 6. System and software architecture

Prefer a single Python API and TypeScript frontend. Initial choice FastAPI + Pydantic + NumPy/SciPy + scikit-learn + SQLite WAL, React/Vite + TypeScript, native SVG, efficient licensed plotting library. Exact compatible versions pinned after verified ARM64/WSL install. No GPU or paid service. Containers optional only; WSL CPU runtime may be practical when native ARM packages unavailable. Use one package manager, strict TypeScript and real lockfiles.

```
React SPA / original SVG / accessible plot tables
       │ local HTTP JSON + SSE or resumable polling
       ▼
FastAPI on 127.0.0.1 ── validation / same-origin token / limits
       ├─ projects / revisions / manifests → SQLite WAL
       ├─ scoped retrieval → local immutable artifact store
       └─ bounded job queue → worker process manager
                             ├─ restricted parser / typed AST
                             ├─ MNA assembler → canonical A,b
                             ├─ features / eligibility / learned policy
                             ├─ SciPy solver candidates and fixed baseline
                             ├─ numerical guard and fallback
                             ├─ optional generated-only ngspice reference
                             └─ immutable run artifacts and metrics
Offline research pipeline generates permitted data, benchmarks labels,
trains and evaluates policies from frozen manifests.
```

**Repository organization**

```
ohmflux/
  apps/web/src/{routes,features,components,design,lib,charts}
  apps/api/ohmflux/{api,schemas,services,storage,jobs}
  packages/lab_core/{ast,parse,assemble,features,solvers,guard,reference}
  packages/research/{generator,datasets,splits,benchmark,train,evaluate}
  fixtures/{circuits,expected,malformed,manifests}
  configs/{limits,solver_profiles,experiment_defaults}
  tests/{unit,integration,contract,property,e2e}
  docs/{architecture,methods,model_card,data_card,security,accessibility}
  scripts/{bootstrap,run_local,benchmark,export_report}
  .github/workflows/ci.yml
  pyproject.toml   requirements.lock   package.json   package-lock.json
  README.md   LICENSE   NOTICE   CHANGELOG.md
```

Keep pure numeric functions separate from server state, no circular imports. Research generator independent of measured labels. Never accept user model pickle/joblib; trusted internally generated format with hash and known version, preferably a documented simple estimator serialization. No LLM in numerical decision path.

Lifecycle: DRAFT → VALIDATING → QUEUED → ASSEMBLING → SELECTING → SOLVING → VERIFYING → VERIFIED, VERIFIED_FALLBACK, FAILED or CANCELLED. Queued cancels directly; running transitions through cancellation requested and worker termination. Recovery marks orphaned jobs INTERRUPTED with evidence. Final results immutable; retry creates linked run. One candidate attempt is not a final scientific result.

### Local resource budgets

Target: Windows 11 ARM64, Snapdragon X, 16 GB RAM. These are proposed conservative limits: one simulation/training worker at a time, 2 BLAS threads per run, no competing renderers, total app/worker practical RSS under roughly 5 GB, worker cap 1.5–2 GB, trainer cap 2 GB. Run wall timeout 30s default / 90s explicit extended run, queue max eight pending. Initial circuit cap 1,000 unknowns, 5,000 supported components and 5,000 reported samples; input text 256 KiB. Optional public generic matrix range ≤15,000 rows and 300,000 nonzeros under memory/fill checks, 10 MiB import cap. Lower after actual target tests if needed. Keep report plots bounded, no giant serialized matrix in frontend.

Reference runner capped independently, no shell interpolation, sanitized environment, process-group termination, temporary job directory. Use supported OS limits and test actual WSL isolation; if reliable isolation unavailable disable external reference rather than claim sandboxing. Numeric artifact NPZ produced only by own validated pipeline, no pickle. Public static demo separate from local service.

## 7. Persistence schema and API

Use UUID primary keys, ISO UTC timestamps, monotonic duration, explicit CHECK enums, foreign keys, SQLite WAL and migrations. Artifacts content-addressed with atomic write and checksum. Project-scoped access even in single-user workspace; no multi-tenant SaaS assumption.

| Entity | Main fields / links |
|---|---|
| workspace | id PK, title, created_at, schema_version, settings_json |
| project | id PK, workspace_id FK, name, description, archived_at, current_revision_id FK |
| circuit_revision | id PK, project_id FK, revision_no, parent_revision_id, canonical_ast_json, canonical_hash, grammar_version, source_kind, created_at; UNIQUE project+revision |
| dataset | id PK, workspace_id FK, source_kind, name, version, license, manifest_hash, immutable |
| matrix_case | id PK, dataset_id FK, family_id, topology_hash, source_attribution, matrix_hash, artifact_id FK, rows, nnz, rhs_kind, generator_version, seed, features_json |
| split_manifest | id PK, dataset_id FK, seed, group_rule, manifest_hash, created_at |
| split_member | split_id + case_id composite PK, partition(train/val/test/ood) |
| suite | id PK, dataset_id, split_id, scope, profiles_json, repeat_count, tolerance_json, env_hash, state |
| model_version | id PK, dataset_id, split_id, algorithm, feature_schema, parameters_json, model_hash, artifact_id, promotion_state |
| model_evaluation | id PK, model_version FK, suite_id FK, metrics_json, gates_json, report_artifact_id |
| run | id PK, workspace_id FK, revision_id or matrix_case_id XOR, suite_id, model_version_id, parent_run_id, input_hash, analysis_json, mode, state, timestamps, final_reason |
| attempt | id PK, run_id FK, method_id, order, eligibility_json, solver_config_hash, setup_ms, feature_ms, policy_ms, solve_ms, guard_ms, peak_rss nullable, solver_info, residual, backward_error, comparison_json, outcome/error |
| artifact | id PK, workspace_id FK, sha256, kind, mime, relative_key, bytes, state; unique workspace+hash+kind |
| run_artifact | run_id + artifact_id + purpose(matrix/waveform/reference/log/manifest) |
| job_event | sequence PK, run_id/model_version FK, stage, safe_event_json, created_at |
| report | id PK, workspace_id, run_id or suite_id, artifact_id, manifest_hash, version |

One project has many immutable revisions; each run has one source and many attempts. Suites group runs by split, case and policy. Models retain independent evaluated versions, not overwritten. Split members must belong to same dataset. Generated artifact keys resolve only within workspace; no user-supplied arbitrary path. Atomic write then DB pointer commit; recover incomplete jobs safely.

### REST interface, /api/v1

| Endpoint | Contract |
|---|---|
| GET /health | compatible schema, readiness, reference available, queue; no secrets |
| GET /projects?cursor=&q= | stable pagination and local search |
| POST /projects | name/description/template_id, returns ID |
| GET /projects/:id | project/current revision/history |
| POST /projects/:id/revisions | valid canonical form or limited netlist, immutable |
| POST /circuits/validate | bounded input; parsed AST plus line diagnostics; no execution |
| POST /runs | source, analysis, mode, reference flag, idempotency key; 202 run ID |
| GET /runs/:id | state, safe diagnostics, attempts, artifacts |
| GET /runs/:id/events?after= | sequence-based SSE / fallback polling |
| POST /runs/:id/cancel | idempotent cancellation |
| GET /runs/:id/timeseries?channel=&max_points= | safe named channel, bounded display points, decimation indicator |
| GET /artifacts/:id | scoped immutable download, correct content type |
| GET/POST /datasets | list/create generated or approved manifest |
| GET /datasets/:id/cases | cursor, family/partition filter |
| POST /datasets/:id/splits | group rules and seed; freeze immutable split |
| POST /suites | dataset, split, profiles, repetitions, tolerances; queued suite |
| GET /suites/:id/summary | denominators, metrics, strata, failures |
| GET /models; POST /models/train | registry and allowlisted estimator training |
| GET /models/:id | metadata and actual promotion gates |
| POST /models/:id/promote | explicit only if evidence gates passed |
| POST /models/:id/rollback | pin earlier validated version |
| POST /reports | run/suite, generated artifact |
| GET /settings; PATCH /settings | scoped validated limits with optimistic version |
| POST /workspace/export | deliberate local backup of selected records |

Illustrative JSON request shape, not real result:

```json
{
  "revision_id":"018f3c40-0000-4000-8000-000000000101",
  "analysis":{"type":"dc_op","relative_tolerance":1e-8},
  "mode":"adaptive",
  "reference_compare":true,
  "idempotency_key":"example-run-001"
}
```

Example 202:

```json
{"run_id":"018f3c40-0000-4000-8000-000000000201",
 "state":"QUEUED","status_url":"/api/v1/runs/018f3c40-0000-4000-8000-000000000201"}
```

Final response includes actual attempts, units, manifest, residual/accuracy bounds, error reasons and reference availability. Null before computation, not zero. Use schema-derived frontend types and validate both client/server.

```json
{"error":{"code":"UNSUPPORTED_DIRECTIVE",
"message":"Only the restricted passive-circuit grammar is supported.",
"details":[{"line":7,"column":1,"expected":"R, C, L, V or I"}],
"correlation_id":"example-corr-01"}}
```

HTTP 400 malformed syntax; 413 oversized; 422 invalid schema/range; 409 stale revision/mismatched comparison; 429 local queue saturated with Retry-After; 503 worker/reference unavailable. Numerical failure after acceptance is terminal run state, not a silent 500. Writes require same-origin anti-CSRF token; stable resource/ownership check. No raw tracebacks or sensitive filesystem paths.

## 8. Numerical core and correctness

### Restricted modeling and assembly

Do not support all SPICE. Use a narrow line grammar for educational R,C,L and independent sources with bounded numeric literals, canonical node names and explicit ground. Analysis selection in typed validated fields, not arbitrary directives. Normalize SI units; document suffix convention and distinguish SPICE case conventions from UI. Require positive finite R/C/L, finite bounded source values, unique component IDs and supported topology. Reject unsupported source forms, disconnected floating networks and inconsistent ideal constraints. No guessing device behavior. Canonical AST hash includes grammar version and deterministic element ordering; preserve source-map for errors.

For a resistor between nodes i and j, stamp its conductance g=1/R into diagonal and off-diagonal matrix entries; exclude ground as unknown. Voltage sources introduce branch-current variables and constraint equations. Capacitors and inductors contribute descriptor terms; explicitly test sign convention and branch equations. Modified nodal analysis (MNA):

```
G x(t) + C d x(t)/dt = z(t)
```

x includes non-ground voltages and selected branch currents. z is independent source vector. C is a descriptor coefficient matrix, not merely the physical capacitors. Use COO accumulation, merged duplicates and canonical sorted CSC. Check finite entries and explicit-zero elimination. Stamp-level dimensional checks and independent analytical matrix fixtures before simulation.

- DC operating point solves Gx=z with the supported capacitive open and inductive DC constraints according to stamps. Reject singular/inconsistent ideal-source loops, never silently add undisclosed resistor.
- AC for supported linear circuits solves (G+jωC)x=z at a declared bounded frequency grid. Record phase units, unwrap only explicitly, fixed channels.
- Transient starts with fixed-step implicit backward Euler: A=G+C/h, RHS=z(t_k)+(C/h)x(t_{k−1}); declare initial conditions and supported source forms. Candidate/reference use identical scheme and settings for solver comparison. If A is unchanged, factor reuse allowed only with matching matrix hash, dtype, ordering and other configuration.
- A demonstrated improvement is solver selection, not changing physics, timestep or tolerance to gain speed. Adaptive integration would be separate later research with convergence validation.

### Solver profiles and eligibility

| Eligible method | Required conditions | Correctness strategy |
|---|---|---|
| Fixed direct sparse LU via splu | square finite nonsingular supported A within cap | primary baseline; inspect singular warning and fill/resource |
| Direct ordering alternative | same as LU, predefined supported ordering | include factor/setup costs |
| CG + positive diagonal preconditioner | certified SPD/Hermitian positive definite A; appropriate preconditioner | general MNA saddle systems excluded |
| GMRES bounded restart | square supported system, dtype/caps | bounded iterations, unpreconditioned residual check |
| BiCGSTAB | general approved square system and finite values | break-down/non-convergence fail |
| GMRES + ILU | eligible factorization, dtype and fill budget | include setup; ILU failure fallback |
| Cached LU for changing RHS | same matrix hash and numerical configuration | separate cold/warm comparisons |

CG must not be enabled simply because a matrix looks symmetric or has positive diagonal. Grounded connected resistor-only networks can have a certified positive weighted graph Laplacian principal minor; use a structural certificate or trusted bounded verification for other small matrices. MNA voltage-source constraints often cause indefinite systems. SciPy explicitly requires SPD/Hermitian positive-definite A and proper preconditioner for CG; check [official CG page](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.cg.html). Iterative convergence flag does not replace independent guard. Candidate profiles pinned and allowlisted; report dtype/library/backend. Same A,b,tolerances across candidates.

### Numerical guard and fallback

For candidate x independently recompute residual on canonical A,b:

```
r = b − A x
rho = ||r||₂ / max(||b||₂, absolute_floor)
eta = ||r||∞ / (||A||∞ ||x||∞ + ||b||∞ + epsilon)
```

Require finite values, matching dimensions/dtype, solver success status/no warning, residual within declared tolerance and backward error bound. Proposed initial rtol=1e-8, atol=1e-10 in properly scaled equations, eta≤1e-8; explicit unit scaling for mixed voltage/current constraints. Test near-zero RHS separately with absolute criterion, avoid floor concealing failure. Relative residual alone does not certify forward error for ill-conditioned systems; report condition concerns and escalate to trusted direct reference.

Reference-known validation computes ||x−x_ref||₂ / max(||x_ref||₂,eps) and per-channel abs/relative error bound at every sample. Initial example tolerances: voltage 1e-6 V, current 1e-8 A plus relative 1e-5 where scale permits. These are proposed lab targets, not universal engineering tolerances. Compare all declared channels; don't hide max error behind mean. Label “linear residual checked,” “independent reference compared,” “analytically verified” separately.

Use explicit double-precision direct numerical baseline, independent analytic small checks and separately executed ngspice for physical response. ngspice receives only a newly generated file from typed canonical AST, never user raw text. Align polarity, stimulus, initial states and sample grid. Transient discretization differences may explain errors; compare declared common sample grid with bounded interpolation where appropriate, separately quantify time-discretization difference. No claim of replacing ngspice internal solver, exact byte-identical output, identical integration, or industrial full-SPICE capability.

If candidate ineligible, low confidence, OOD, timeout, breakdown, non-finite, convergence warning or error gate failure, record explicit reason and try fixed direct reference within independent cap. If reference fails, finish FAILED without exposing numeric result as verified. At most one learned candidate + one baseline fallback in adaptive mode. Benchmarks may test more within independent caps. Reference-comparison request lacking compatible ngspice returns guard-only/unavailable status, not a falsely claimed independent comparison. Include fallback overhead in actual measurements.

## 9. Data generation and real ML experimentation

### Provenance and corpus

No proprietary dataset or expensive instrumentation required. Reproducible corpus of ordinary educational passive networks and generic sparse mathematical systems generated from documented seeds. Case manifests can regenerate matrices; small original fixtures checked into repository, larger artifacts local. Proposed sizes: smoke 30–60 cases, pilot ~300 variants, full target ~1,000–2,000 distinct matrices after actual runtime/space measurement. Multiple solver attempts × repetitions can create many thousands of runs, so estimate after pilot and resume bounded batches.

| Family | Coverage | Intended evaluation |
|---|---|---|
| Grounded resistor chains and ladders | varied node counts, conductance scales | SPD and ordering |
| Bridged resistor graphs / sparse grids | topology variants, degree | structural efficiency |
| Source-constrained passive networks | ideal voltage branch variables | general MNA eligibility |
| RC ladders and filters | static matrices, fixed step and RHS series | factor reuse |
| Simple damped RLC examples | inductive branch values, descriptor terms | dynamic/correctness |
| Controlled ill-conditioned generic cases | bounded unusual scales | abstention and failure guard |
| Explicit malformed/singular fixtures | invalid constraints, floating nodes | rejection; not success-label training |

Record generator revision, parameter manifest, family/group IDs, topology hash, source and matrix/RHS hash. A variation of same topology in train and test is leakage, even with different seed; group all near-related templates. Frequency sweeps, time steps and RHS variants remain within case group. Separate in-distribution holdout and held-out whole family/subfamily/size OOD test. No claims of real operational data.

Optional external benchmark [SuiteSparse Matrix Collection](https://sparse.tamu.edu/about), Davis and Hu original [DOI 10.1145/2049662.2049663](https://doi.org/10.1145/2049662.2049663). Collection documents CC BY 4.0 license for matrices and attribution/modification obligations. Review individual entries and metadata before downloading; choose generic math/statistical or safe ordinary graph/circuit matrices. Exclude military, weapon-specific, guidance, ambiguous and safety-critical data. Allowlist approved IDs, source page, contributor, license, access date, content hash and size; no arbitrary URL download. If no RHS exists, set deterministic known x* and b=A x*, labelled synthetic RHS attached to public matrix. Do not imply real physical circuit condition. External matrices separate held-out evaluation; no training using final benchmark. No redistributing whole dataset without item-level license/provenance. Name modified matrices distinctly as collection requests. Optional acquisition deliberate and bounded; public demo includes own synthetic fixtures only.

### Benchmark labels

Measure each eligible method for the identical A,b, same numerical tolerances, warmup count and repeat schedule in a resource-bounded process. Count setup/factorization/preconditioning, solve, feature extraction, policy, guard and fallback separately and end-to-end. Record actual elapsed, process CPU time, peak RSS if reliable, solver iterations where observable, warnings, convergence status, timeout/cancel/failure and accuracy. Preserve failed/censored attempts. Winner label is fastest median **verified eligible** candidate with acceptable stability, not fastest single outlier. Candidate failing validation under declared repetitions disqualified from winner, with failure still recorded. Ties within declared 5% runtime prefer baseline for stability. Hold sample counts and confidence; no hiding censored trials.

Pre-register one warmup + five timed repetitions as initial pilot (adapt total before freezing full benchmark based on observed cost). Seeded randomized method order, controlled thread count, same machine/software/power conditions. Separate cold setup from warm factor-reuse experiments. Record monotonic perf_counter_ns and CPU time; capture OS, architecture, package versions, BLAS backend, enabled thread cap, hash. No comparing CI/other hardware to laptop headline speed. Guard reference overhead included consistently when comparing policies. If reference comparison outside measured optimization scope, explicitly show both guarded per-run and full verified workflow timing, never cherry-pick.

### Features available before inference

Log n, log nnz, nnz/n, row-degree distribution, bandwidth statistics, diagonal-zero fraction, diagonal dominance ratio distribution, structural symmetry, sampled numerical symmetry ratio, dtype, known SPD certificate flag, logarithmic value dynamic range, circuit component counts and branch-constraint count, analysis type and reuse flag, bounded scale/conditioning proxy only when cheap. Explicit missingness/schema/version. Compute sparse statistics without densifying. Feature cost measured; if estimating conditioning erases gain, remove or restrict. Train-only feature standardization/imputation.

Forbidden predictor leakage: measured candidate timings, iterations, factor fill after solving, true errors, labels, case IDs, file names, source identity, actual winning method, test set stats. Cannot solve all methods to “predict” the fastest. Eligibility is deterministic, not probabilistic ML output.

### Model baselines and policy

A: fixed direct LU. B: deterministic size/structure heuristic with train-only tuned threshold. C: fastest average single eligible profile fitted on train. Main learner: regularized decision tree or random forest classifier best eligible method; compare per-candidate runtime regressors (e.g. RandomForestRegressor or HistGradientBoostingRegressor on log duration with separate candidate validation-success probability). Prefer simple CPU models and inspect class imbalance. Macro-F1 secondary; decision regret and actual guarded runtime dominate.

Policy ranks only deterministic eligible methods. Score predicted total runtime plus expected fallback cost. Calibrate success/confidence on validation, choose learned candidate only when confidence and improvement thresholds pass and no OOD. Proposed validation thresholds confidence >=0.80 and improvement >=15% after overhead, finalized using validation only. Otherwise choose baseline. No probability substitutes for guard. Validation-only thresholds immutable for held-out test. Cheap row count/sparsity baselines may beat costly complex model, and results should show this.

OOD detection: train-only feature support quantiles and normalized distances, unknown structural category, untrained size/dynamic range or missing critical features. Known support is not proof of correctness. Define OOD thresholds using validation, report held-out true rejection and false reject; baseline-only if within hard numeric domain; reject beyond hard caps.

### Frozen evaluation plan

Group split 60% train/20% validation/20% test with approximate family coverage as groups allow; named unseen family/subfamily or larger size separately OOD. GroupShuffleSplit or GroupKFold within train, hold independent final test. All topology siblings, sweeps, repeated RHS and parameter variants kept in same group. No test tuning, no metrics invented. Modify methodology only on new version and disclose reason.

| Experiment | Evidence to collect |
|---|---|
| E0 numerical proof | analytic small circuit checks, reference, singular rejection |
| E1 baseline comparisons | fixed direct, fixed heuristic, eligible candidates |
| E2 learner | classifier vs per-candidate regressor, same split |
| E3 feature ablation | sparsity only vs structure vs conditioning proxy incl. overhead |
| E4 confidence/OOD | unguarded policy evaluated offline only vs guarded policy |
| E5 variance | separate cold/warm timing, repeated runs |
| E6 held-out topology/size | generalization, actual OOD and fallback |
| E7 independent reference | supported physical channels vs ngspice |
| E8 resource stress | bounded large matrices, timeout, interruption, cancel |
| E9 optional public matrix | separate external version, attribution and limits |

Hyperparameters and solver profiles fixed before final test. Save split manifest and training version; don't report scores based on near-duplicate topology. Research reproducibility includes script, environment, input hashes, source, exact timing rules, actual error outcomes and limitations.

## 10. Metrics, gates and honest results

| Metric | Definition | Proposed acceptance / reporting |
|---|---|---|
| Output verification coverage | verified + verified fallback vs accepted supported runs | every returned numerical result meets guard, failures explicit |
| Independent reference agreement | all supported compared channels/samples inside fixed bound | 100% known analytical regression fixtures; actual held-out percentage and failures |
| Residual and backward error | rho and eta above | predeclared bounds; warning/non-finite fails |
| Forward error | candidate vs independent reference | max/median/p95, no averaging away failures |
| End-to-end speed | baseline elapsed / adaptive elapsed, identical case, includes feature/setup/policy/validation/fallback | Target median >=1.10x and lower paired 95% group bootstrap CI ≥1.0; otherwise no demonstrated speedup |
| Tail latency | p50/p90/p95/p99/maximum and censored failures | Target p95 no >10% slower than baseline, disclose actual |
| Solver-only speed | setup + solve, same numerical settings | diagnostic, not headline |
| Fallback | completed fallback / adaptive requests | exact numerator/denominator, target after pilot |
| Abstention/OOD | defers and OOD outcomes | coverage and false rejections, actual cases |
| Selector regret | policy observed cost/best verified eligible cost−1 | median/p95; undefined ratios excluded and counted |
| Reliability | terminal outcomes incl. fail/cancel/timeout | all outcomes visible |
| ML metrics | macro-F1, balanced accuracy, calibration/reliability, log-runtime regression error | secondary to scientific result |
| Memory/throughput | peak worker RSS and completed jobs per actual time | bounded; no leaked subprocesses |

Paired speed evaluation uses same machine/configuration/case; compute ratio only for comparable successful results, disclose excluded cases and total counts. Bootstrap by topology group instead of treating repetitions as independent observations. Report number of independent groups and paired uncertainty. If slower or inconclusive, state it; benchmark regression is a scientific finding. No promotion unless correctness and actual predeclared evaluation gates pass. Do not market accuracy beyond bounded cases tested. Model confidence is not a physical safety certificate.

## 11. Security, privacy and responsible failure

| Threat / misuse | Mandatory control |
|---|---|
| Netlist tries arbitrary file access or commands | strict positive grammar, forbid include/control/external paths/behavioral commands; no raw forwarding |
| Malicious archives or huge matrix | V1 no arbitrary archives, decompressed limits, dimensions/nnz check, reject path traversal/symlink, bounded memory |
| Long or excessive computations | cap inputs, iterations, setup/fill, CPU/RSS and wall time; single worker, bounded queue and cancel |
| Unsafe model import | never load user-supplied pickle/joblib; trusted local signed/hash-checked artifact only |
| Cross-project ID access | workspace scope, checked opaque ID and resource path |
| Localhost browser abuse | bind loopback, strict Origin and Host, same-origin token, no wildcard CORS |
| Path injection/download | generated artifact keys, containment check, no arbitrary path or shell=True |
| External simulator isolation issue | generated AST only, capped process, sanitized environment, temp dir and no ambient file/network; disable if isolation cannot be verified |
| Secret leakage in logs | code, correlation ID, safe metadata; redact environment/raw path/private circuit text |
| Invalid claims from model | deterministic eligibility, guard, reference/fallback, actual manifests |
| Data destruction | explicit scoped export/delete confirmation, referential integrity |
| Public API abuse | no public calculation endpoint; static synthetic showcase only |

Positive parser allowlist is the main boundary, not a naive denylist. Test malformed grammar, prohibited token, Unicode oddity, huge lines, NaN/extreme values, excessive components. No action on real hardware. No network/device scanning. Privacy policy: all user circuits, runs and models stored locally, no analytics or automatic upload, export deliberately and scrub private paths where shared. No credentials committed. Logs bounded and separately removable; scientific experiment records immutable unless explicitly deleted. Content hash detects artifact integrity, does not imply numerical correctness.

## 12. Testing, diagnostics and release operations

| Area | Representative tests / evidence |
|---|---|
| Parser/type system | valid grammar, finite values/units, duplicate IDs, missing ground and range checks, unsupported fields, canonical ordering; no worker on rejected input |
| MNA assembly | independent expected stamp matrices, current/source sign, equivalent reordered inputs, sparse merging |
| Solver eligibility | certified SPD vs indefinite/non-symmetric, unsupported dtype, near-zero b and singular cases |
| Physical math | analytic divider, simple RC response/time refinement, supported AC magnitude/phase and educational RLC reference |
| Guard/fallback | finite wrong candidate, solver warning, non-convergence, timeout, reference failure, fallback success/failure |
| Dataset | topology grouping, duplicate detection, immutable manifests and train-only preprocessing |
| ML | candidate labels originate from actual attempts, baseline comparisons, calibrated abstention/coverage, actual held-out report |
| Job lifecycle | queue saturation, idempotency, cancel, orphaned worker/restart, terminal event and no process leak |
| Contracts | valid/invalid payload, cursor, ids/scope, stale edit, errors |
| Security | origin/Host, path containment, oversized/untrusted syntax, no execution, no traceback leak |
| Browser | full journey, refresh/resume, compare, export, empty/loading/error, no fake functionality |
| Accessibility | keyboard, focus restore, readable contrast, reduced motion, zoom, labelled charts and tables |
| Layout | 320/390/768/1024/1366/1920; Chromium and Firefox where feasible; actual no-overflow/console report |
| Performance | clean launch, first case, UI responsiveness while worker active, bounded plot and worker |
| Backup | selected backup/restore, migration and interrupted job evidence |

Use pytest, numerical tolerances, constrained property tests, pure functions and independent expectations. Reference comparison and numeric integration tests exercise real local solver, not fake network mocks except named isolated failure-path tests. TypeScript Vitest, strict typecheck/build; Playwright actual browser. Optional ngspice tests may skip during unsupported development but no independent-reference release claim until actual compatible run demonstrated. Record package/build/power environment. Test time-step halving for declared discretization order against analytic or trusted reference. Numerical invariants differ from physical sign-off.

Structured logs: run_id, stage, profile, durations, outcome code, cap events and correlation_id; no raw input by default. Diagnostic panel queue wait, active worker count, heartbeat/last completed, disk/artifact storage, model/version and actual stage timings. Show only measured durations from server and separate UI timings. Local rotating logs, export scrubbed bundle only on user action.

CI/CD: clean repo, versioned source and small original fixtures; never private circuit data, SQLite workspace or caches. Pin workflow actions/dependencies. CI on approved repository: lint, TypeScript/Python unit, schema/contract, numerical invariant/property tests, real backend integration, short reproducibility smoke, frontend production build and Playwright. Long benchmark manual on target machine with commit-linked artifacts, not uncontrolled CI timing. License manifest/SBOM and dependency scan. No deployment without owner authorization. Public demo static with labelled synthetic replay, sanitized artifacts, no arbitrary compute. Local build served same-origin with SPA fallback; dev processes documented, no wildcard CORS.

Packaging: bootstrap checks native Python/Node environment, venv, clean npm install, initializes migrations and starts loopback. Verify exact ARM64/WSL commands after actual install; no claims of compatible untested platform. Keep one worker, stop only owned child process, persist queue interrupted states on restart.

### Hard launch checklist

- Correct challenge attribution and limitations, no unofficial affiliation.
- Parser and bounded scope verified, no arbitrary executable input.
- Known analytic cases and independent reference tested with fixed tolerances.
- Dataset provenance and leakage-resistant split validated.
- Actual experiment results, all outcomes and baseline comparisons preserved.
- Adaptive gate passes on held-out data or explicitly mark reference-only.
- All declared routes and actions real; no mobile clipping, actual keyboard/reduced-motion test.
- Target laptop/WSL installation, memory, cancellation and recovery verified.
- Privacy, artifact scope, source licenses checked; no data/secrets in repo.
- README, actual test commands/results, source and release manifest exact.
- Owner approves public GitHub/Vercel or other publication separately.

## 13. Implementation roadmap and work estimates

Sequence prevents visually polished deception. Effort estimates depend on actual numerical debugging; not commitments.

| Phase | Estimated focused effort | Deliverable/dependencies |
|---|---:|---|
| A Scope/design research | 0.5–1 day | grammar, wireframes, licenses, gates, environment |
| B Numerical core | 2–4 days | deterministic stamps, analytic checks, baseline |
| C Guard/queue | 1–2 days | profiles, eligibility, bounded worker and fallback |
| D Dataset/benchmark | 2–3 days | provenance, grouped split and measured labels |
| E ML/reference | 2–4 days | trained models, holdout, confidence, ngspice comparator |
| F Full product frontend | 3–5 days | all routes, strong technical art, real API flows |
| G Hardening | 2–3 days | tests, security, accessibility, performance and backups |
| H Target verification | 1–2 days | release manifest, reports, docs, demo |

A one-day sprint can produce a prototype and initial measurement, not guaranteed V1. Do not run broad compute sweeps during other intensive tasks. Keep pilot small and resumable. If no measured gain, publish honest research findings in reference-only mode, not fabricated badge. Backlog order: OHM-01 parser; 02 stamps; 03 analytic fixtures; 04 baseline; 05 candidate profiles; 06 eligibility; 07 worker limits; 08 guard/fallback; 09 corpus; 10 split; 11 benchmark; 12 training; 13 calibration/OOD; 14 reference; 15 API/schema; 16 editor; 17 run inspector; 18 compare; 19 data/model routes; 20 reporting; 21 accessibility/mobile; 22 security; 23 packaging; 24 retest; 25 demo. Done means actual data path and evidence, not screenshot alone.

## 14. Portfolio, README and demo video

README: exact pitch and challenge inspiration; honest project status and version; scope/usage/limitations; architecture and algorithm; setup commands verified on supported environment; source/license manifest; sample walkthrough; dataset generation and split; actual experiment tables and failures; reproducibility commands; test/backup/export; screenshots matching release; acknowledgements and contributions. No unsupported awards, customer names, performance, actual deployment or research-paper claims.

Two-minute storyboard after verified build:

- 0:00–0:15: Editorial homepage and reason solver choice matters.
- 0:15–0:35: Open ordinary preset, inspect component and sparsity; validate.
- 0:35–0:55: Run both policies with identical numerical settings; explain eligible method and why learned recommendation chooses it.
- 0:55–1:15: Show actual reference/error overlay and timing breakdown. If no speed gain, show actual result.
- 1:15–1:35: Controlled OOD or failed convergence, visible fallback. The guard refuses untrusted output.
- 1:35–1:50: Dataset holdout, model card, true distribution and uncertainty.
- 1:50–2:00: Export report with manifest and limitations.

Resume bullet only after build: describe implementation, checked supported scope, evaluation and measured result with denominator/holdout. Do not say first-ever, industrial certified, winner, or a numerical percentage unless supported.

## 15. Complete implementation prompt for Astra or Antigravity

Copy when Sagnik explicitly requests implementation. Do not start a paid session, edit or publish other repositories, or claim any code complete based on this planning artifact.

> Act as the product design lead, numerical analyst, scientific ML researcher, full-stack architect, frontend engineer, accessibility specialist, security engineer and strict QA reviewer of OhmFlux. Build a complete local-first engineering research product independently inspired by SCETATHON 2.0 IN-07 Track A, based on this blueprint. Work inside the explicitly designated project directory only; inspect existing files and retain user data. No paid API, mandatory hardware, external telemetry, Blender/heavy 3D, GPU or unauthorized publication. Target Windows 11 ARM64 Snapdragon X / 16GB with WSL if native dependencies are unavailable. Verify versions and licenses from official sources rather than inventing compatibility.
>
> Begin with research and scope: official organizer problem, ngspice and SciPy primary docs, each permitted optional matrix provenance/license, and measured acceptance criteria. Keep scope ordinary educational passive RC/RLC and resistor graphs and reviewed generic sparse math matrices. Exclude weapons, weapon-specific systems, targeting/guidance, arbitrary scripts, unsafe physical or real-world safety-critical engineering and automatic equipment. Numeric accuracy does not certify physical safety.
>
> Implement verified numerical core before visual claims: strict typed allowlist parser, canonical circuit AST and immutable revisions, deterministic MNA stamps, constrained supported analysis, direct baseline, candidate profiles with deterministic eligibility, independent true residual/backward error and appropriate reference comparison, bounded worker, correct fallback, cancellation, resource limits and error recovery. Never forward raw submissions to external simulator or relax numerical settings to manufacture speed. ngspice reference from typed generated input only under tested isolation; disable and clearly disclose if unsupported. Analytic fixtures plus independent reference required before claims. No output marked reference-verified without actual reference.
>
> Generate real reproducible data and actual solver timing labels. Partition by topology group so same family variants, sweep points and RHS cannot leak across train/test. Train and compare fixed direct, deterministic heuristic, classifier and runtime-regression alternatives on measured verified attempts, using feature costs/setup/guard/fallback overhead and all failures. Calibrate confidence, implement OOD abstention and deterministic fallback. Freeze split, methods and thresholds before final test. Produce real model/experiment cards with actual metrics, paired uncertainty and limitations; never fake performance. If adaptive promotion fails, preserve explicit reference-only mode.
>
> Implement full API/database, scoped local store, atomic artifacts, job events and recovery, model registry, evidence exports, backups and diagnostic panel. Use strict input budgets, one bounded worker, same-origin loopback, safe error codes and no secret/path leakage. No arbitrary URLs, executable imported models or shell interpolation. Docs include actual compatibility and installation. Keep public demonstration static sanitized synthetic fixture replay only, not public compute.
>
> Implement premium unique engineering-editorial UI: warm ivory technical blueprint grid, deep cobalt ink, restrained copper traces, dark graphite scope area with high-contrast numerics, self-hosted licensed grotesk/monospace. Original meaningful SVG circuit-to-matrix visual, inspectable sparse data, correct labels/units, responsive workbench, no generic gradient-heavy AI dashboard, duplicate eyebrow headings or fake live metrics. Build every route and actual user pathway in blueprint including product landing, workspace, circuit editor/genuine validation, schematic, run inspector, candidate/reference comparison, dataset lab, benchmarks, model card, reports, docs and settings. Provide keyboard, reduced motion and accessible tabular plot alternatives. Design images are guidance, not fabricated runtime evidence. Screenshot and verify actual browser at required widths; correct everyday errors and interactions, not just appearance.
>
> Work in defined phases, keep a development evidence ledger. Verify unit, analytic numerical, property, parser, solver-eligibility, fallback, data-leakage, API/database, failure/cancel/recovery, security rejection, resource caps, accessibility, responsive/browser, typecheck and production build. Run actual local end-to-end and measure target laptop before claiming success; disclose skipped or blocked checks. Do not launch compute-heavy sweeps without estimate, caps and checkpoint. Commit only authorized source/fixtures with license manifest, not private data, caches or secrets. Do not publish unless separately approved.
>
> At completion, act as a critical numerical scientist, ML reviewer, UI designer, security engineer and QA specialist. Score only demonstrated evidence. Fix critical defects, rerun affected tests and provide exact verified tests, commit/manifest identifiers, current limitations, actual benchmark results with comparison setup, offline launch commands, screenshots and reproducible demo. Never claim universal acceleration, physical safety, external clients or awards. Prepare the full local release and documentation; if a result fails, report accurately.

## 16. Verified primary references

Inspected 31 December 2026. Reverify version-specific documentation and actual licenses before implementation. This blueprint does not assert that packages are installed or tests passed.

1. [SCETATHON 2.0 official challenge board](https://www.scetathon.com/), Industry 5.0 IN-07 Track A; dates and descriptions.
2. [ngspice overview](https://ngspice.sourceforge.io/), [tutorial](https://ngspice.sourceforge.io/ngspice-tutorial.html), [reference manual](https://ngspice.sourceforge.io/docs/ngspice-manual.pdf), [developer and license notes](https://ngspice.sourceforge.io/devel.html). Principally modified BSD with documented exceptions; check exact bundled component licenses.
3. [SciPy sparse numerical methods](https://docs.scipy.org/doc/scipy/reference/sparse.linalg.html), [CG](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.cg.html), [GMRES](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.gmres.html), [BiCGSTAB](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.bicgstab.html), [ILU](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.spilu.html), [direct solve](https://docs.scipy.org/doc/scipy/reference/generated/scipy.sparse.linalg.spsolve.html).
4. [SuiteSparse Matrix Collection provenance and license](https://sparse.tamu.edu/about), Davis & Hu (2011) [original paper](https://doi.org/10.1145/2049662.2049663). CC BY 4.0 documented; retain individual attribution/modification notes.
5. scikit-learn [grouped split documentation](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.GroupShuffleSplit.html).
6. [KiCad circuit simulator](https://docs.kicad.org/8.0/en/eeschema/eeschema.html) and [Analog Devices LTspice](https://www.analog.com/en/resources/design-tools-and-calculators/LTspice-simulator.html), product comparison only; do not copy UI/code/assets.

**Closing criterion:** a verified numerical solver-selection system whose methods, data, failures, measurements and limitations can be independently reproduced. An accurate and honest result beats an impressive invented speedup.

