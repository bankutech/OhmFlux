# OhmFlux

![Python](https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)

**Make a numerical solver's speed meaningful without hiding the accuracy check.**

OhmFlux is a passive-circuit and sparse numerical-solver research workbench with deterministic residual validation and documented benchmark evidence.

### The problem

A sparse solver-selection policy can look promising by selecting a faster algorithm in isolation, yet become slower once feature extraction and prediction overhead are counted. OhmFlux makes the numerical validity check and total runtime benchmark part of the investigation rather than assuming optimization succeeded.

### Inside the workspace

**Passive network workbench.** Explore ordinary educational RLC networks, DC operating points, AC frequency sweeps and fixed-step backward-Euler transients, with a restricted parser.

**Numerical assembly and inspection.** Convert a validated circuit description into a canonical structure and assembled sparse modified nodal analysis; review matrices and solver output.

**Solver eligibility and residual guard.** Compare only compatible numerical methods and inspect an independent residual/backward-error guard. A direct sparse LU baseline remains the reference.

**Policy experiment.** Evaluate a JSON-serialized classifier on topology-grouped train, validation, test and held-out family splits, with confidence and out-of-distribution boundaries.

**Benchmark inspector.** Review partition-level runtime, prediction and fallback results; the registry exposes a failed promotion rather than automatically treating a learned policy as better.

### System Architecture

![System architecture diagram](docs/portfolio-architecture.svg)

```mermaid
flowchart TD
    A["Educational circuit or sparse system"] --> B
    B["Validated parser and matrix assembly"] --> C
    C["Eligible solvers and policy"] --> D
    D["Residual and fallback checks"] --> E
    E["React run inspector and benchmark registry"]
```

React/TypeScript interface → Python workspace API → strict parser and deterministic matrix assembly → feature extraction and eligible solvers → residual check and fallback → recorded result. The separate research package generates grouped benchmark cases and evaluates model promotion.

**A typical workflow:** Choose a permitted educational circuit or sparse example → inspect assembled system → compare eligible methods → review residual and reference status → inspect measured benchmark registry.

### Engineering decisions

The workspace restricts its scope to passive educational components and bounded independent sources. Circuit descriptions become canonical data structures and deterministic sparse matrices, with separate conductance and storage terms where applicable. Eligibility checks prevent a solver from being chosen solely because a learned policy predicts it will be faster. Iterative and direct methods remain comparisons, not replacements for a correctness check.

The benchmark evaluation groups related circuit topologies together before train/validation/test splitting. This reduces overly optimistic evaluation from near-duplicate circuit families. It counts total policy time, including the cost of feature extraction and prediction.

The failed promotion is a useful finding: on the small sparse problems in this experiment, choosing a solver overhead can dominate the factorization itself. The system retains its direct baseline until the predeclared speed and uncertainty gates are met. It is a numerical research instrument for ordinary educational passive networks, not a certified engineering design package.

### Research evidence and trade-offs

The recorded [benchmark snapshot](data/research/benchmark_summary.json) contains 24 training, 10 validation, 12 test and 4 held-out family cases. Its test median speedup was 0.0776× and tail ratio 8.71×, failing predefined gates. The policy remains **REFERENCE_ONLY**; no speed improvement is claimed. External ngspice reference was not installed for the recorded run, so the residual-checked internal baseline is the reference. [NOTICE](NOTICE) records third-party attribution.

### Explore the implementation

- [`packages/lab_core`](packages/lab_core)
- [`packages/research`](packages/research)
- [`apps/web`](apps/web)
- [`data/research/benchmark_summary.json`](data/research/benchmark_summary.json)
- [`NOTICE`](NOTICE)

**Scope:** Numerical results are educational and require independent verification before engineering use.

[LICENSE](LICENSE) · [NOTICE](NOTICE)
