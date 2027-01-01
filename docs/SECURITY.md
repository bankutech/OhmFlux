# OhmFlux Security & Threat Model

1. **Positive Allowlist Parser (`packages/lab_core/parse.py`)**: Only `R`, `C`, `L`, `V`, `I` lines with bounded finite values and explicit ground are accepted. Dot-directives (`.include`, `.control`, `.model`), null bytes, oversized inputs (>256 KiB), duplicate IDs, self-loops, floating nodes, and voltage-source loops are rejected before reaching the worker.
2. **No Unsafe Model Deserialization**: Trained `scikit-learn` `RandomForestClassifier` policies are exported directly to inspectable, SHA-256 hashed JSON tree arrays (`data/research/model_artifact.json`). No `pickle` or `joblib` files are ever loaded.
3. **Loopback & Artifact Containment**: Backend binds to `127.0.0.1`. Artifact store keys are content-addressed SHA-256 paths validated with `Path.resolve().is_relative_to(root)` to prevent path traversal.
4. **Bounded Compute**: Single worker FIFO executor (`queue_max=8`), `OPENBLAS_NUM_THREADS=2`, finite element/unknown/sample caps, and explicit cancellation flags.
5. **External Reference Isolation**: `ngspice` is disabled until a verified isolated binary is present on the host (`mode: guard_only`).
