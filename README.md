# OhmFlux

![Python](https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)

## Overview

A local-first passive-circuit and sparse numerical-solver workbench with a deterministic residual guard and reproducible benchmark evidence.

## Key components

- Circuit and sparse-solver analysis with residual-check concepts.
- Separate Python API and React workbench.

## Project structure and technical reference

- [`package.json`](package.json)
- [`requirements.txt`](requirements.txt)
- [`apps/web/package.json`](apps/web/package.json)
- [`.github/workflows/ci.yml`](.github/workflows/ci.yml)
- [`apps/web/index.html`](apps/web/index.html)
- [`apps/api/ohmflux/main.py`](apps/api/ohmflux/main.py)
- [`docs/SECURITY.md`](docs/SECURITY.md)

## Local development

Use a development environment and review the repository's configuration templates before running the application. Configure only your own local values; never commit credentials or use production records.

```bash
python -m pip install -r requirements.txt
```

```bash
npm install
npm run dev
```

## Validation commands

The following scripts are declared in the project manifests; this documentation review did not execute them or establish passing results.

- `package.json`: `build`, `lint`, `typecheck`
- `apps/web/package.json`: `build`, `typecheck`

## Scope and limitations

The hosted demo was retired on Vercel. Numerical results are educational and require independent verification before engineering use.

## License

See the tracked [LICENSE](LICENSE) for terms.
