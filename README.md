# decay-chains-bateman

Simulate a radioactive decay chain over time: how much of each nuclide is there after a minute, a day, a century. A C++20 CLI with three solvers that check each other, and a web explorer you can drag around.

[![CI](https://github.com/guilyx/decay-chains-bateman/actions/workflows/ci.yml/badge.svg)](https://github.com/guilyx/decay-chains-bateman/actions/workflows/ci.yml)
[![Pages](https://github.com/guilyx/decay-chains-bateman/actions/workflows/pages.yml/badge.svg)](https://github.com/guilyx/decay-chains-bateman/actions/workflows/pages.yml)
[![License: BSD-3-Clause](https://img.shields.io/badge/license-BSD--3--Clause-8b95f0?style=flat)](LICENSE)
[![C++20](https://img.shields.io/badge/C%2B%2B-20-8b95f0?style=flat)](CMakeLists.txt)
[![Explorer](https://img.shields.io/badge/explorer-live-8b95f0?style=flat)](https://guilyx.github.io/decay-chains-bateman/)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/explorer-light.png">
  <img alt="Decay chain explorer: half-life sliders on the left, log-log curves of all eight Rn-222 chain members from 1 second to 100 years with a crosshair readout, and a table comparing the closed form, matrix exponential, RK4 and auto solvers" src="docs/explorer.png">
</picture>

**Explorer:** https://guilyx.github.io/decay-chains-bateman/ (once Pages is enabled)

An academic project from 2017 (physics, numerical methods), refreshed in 2026.

## Why it matters

Almost nothing decays straight to stable, and the Bateman equations say how much of each member you have at any moment. That shows up in:

- **Radon at home:** most of the lung dose comes from radon's short-lived daughters, not the gas.
- **Nuclear medicine:** Mo-99 → Tc-99m generators work because of transient equilibrium.
- **Reactors:** decay heat after shutdown, and depletion codes that solve thousands of these equations.
- **Dating and forensics:** Pb-210 dates recent sediments; parent-daughter ratios date when nuclear material was purified.

Why build it: it's the smallest real problem where a textbook formula meets floating point. You get division by zero when two half-lives match, cancellation, stiffness, a choice between three solvers, and numbers that have to be tested rather than eyeballed. The explorer's **Show me** buttons set up each idea in one click.

## Learn from this project

Exponential decay, the Bateman equations, and why the textbook formula needs care on a computer: division by zero, cancellation, stiff ODEs, rounding you can test bit for bit. Flashcards and exercises in [docs/LEARNING.md](docs/LEARNING.md).

## Quick start

You need CMake ≥ 3.24, Ninja and a C++20 compiler (GCC 13 or Clang 18 are tested).

```bash
cmake --workflow --preset dev          # configure, build, test (Debug, -Werror)
cmake --preset release && cmake --build --preset release
./build/release/bateman > radon.csv    # t_s, then atoms per nuclide
python3 scripts/plot.py radon.csv -o radon.png   # needs matplotlib
```

Options: `bateman [chain.txt] [--t-max SECONDS] [--points K] [--linear] [--n0 ATOMS] [--method auto|closed|expm|rk4]`. Numbers are printed in shortest round-trip form.

Web explorer (Node 22):

```bash
cd web && npm ci && npm run dev
```

## How it solves

| Method | What it is | Good at | Weak at |
| :--- | :--- | :--- | :--- |
| `closed` | Bateman's 1910 formula | exact, fast | equal decay constants (divides by 0); cancellation while deep members are tiny |
| `expm` | `exp(A t)` by scaling and squaring | any chain, early times | tiny drift after many squarings (~1e-9 at 100 years) |
| `rk4` | Runge-Kutta 4 on `dN/dt = A N` | any linear or nonlinear model | stiff chains: `h × λmax ≤ 0.1` means 1.2 × 10⁸ steps for 100 years |
| `auto` | `closed`, falling back to `expm` when it can't be trusted | default | |

On the radon chain the three agree within 2e-7 (relative, for every count above one atom). The web port matches the CLI bit for bit for `expm` and `rk4`, and within 1e-14 for `closed`.

## Chain files

One nuclide per line, parent first: `Z A symbol name mode energy_MeV half_life_s`, and `stable` for the end. `#` starts a comment. [`radon222.txt`](radon222.txt) (Rn-222 at 3.8235 d, the others rounded) plus two teaching chains in [`chains/`](chains/). The CLI and the explorer read the same files.

## Layout

```
include/ src/      Nucleus, Reader, SolveBateman (closed form + expm), NumericalMethod (RK4),
                   Simulation (time grid + method dispatch), main
tests/             GoogleTest suite, run by ctest
web/               Vite + TypeScript explorer; web/tests/parity.test.ts compares it with the CLI
scripts/plot.py    plot the CSV
CMakePresets.json  dev, release, asan (AddressSanitizer + UBSan)
```

## Develop

```bash
cmake --workflow --preset asan                        # sanitizers
clang-format --dry-run --Werror src/*.cpp include/*.h tests/*.cpp
run-clang-tidy -p build/dev "$PWD/(src|include)/"
cd web && npm run check                               # typecheck, lint, format, tests
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [CHANGELOG.md](CHANGELOG.md).

## License

[BSD 3-Clause](LICENSE)
