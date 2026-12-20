# decay-chains-bateman

Simulate a radioactive decay chain over time: how much of each nuclide is there after a minute, a day, a century. C++17, three solvers that check each other.

[![CI](https://github.com/guilyx/decay-chains-bateman/actions/workflows/ci.yml/badge.svg)](https://github.com/guilyx/decay-chains-bateman/actions/workflows/ci.yml)
[![License: BSD-3-Clause](https://img.shields.io/badge/license-BSD--3--Clause-8b95f0?style=flat)](LICENSE)
[![C++17](https://img.shields.io/badge/C%2B%2B-17-8b95f0?style=flat)](CMakeLists.txt)

![Atoms of each member of the Rn-222 chain from 1 second to 100 years, log-log: radon decays over weeks, Pb-210 builds up and lasts decades, Pb-206 accumulates](docs/radon222.png)

An academic project from 2017 (physics, numerical methods), refreshed in 2026.

## Learn from this project

Exponential decay, the Bateman equations, and why the textbook formula needs care on a computer (division by zero, cancellation, stiff ODEs). Flashcards and exercises in [docs/LEARNING.md](docs/LEARNING.md).

## Quick start

```bash
cmake -S . -B build
cmake --build build
ctest --test-dir build              # checks against hand-computed values
./build/bateman > radon.csv         # t_s, then atoms per nuclide
python3 scripts/plot.py radon.csv -o radon.png   # needs matplotlib
```

Options: `bateman [chain.txt] [--t-max SECONDS] [--points K] [--linear] [--n0 ATOMS] [--method auto|closed|expm|rk4]`.

## How it solves

| Method | What it is | Good at | Weak at |
| :--- | :--- | :--- | :--- |
| `closed` | Bateman's 1910 formula | exact, fast | equal decay constants (divides by 0), very early times (cancellation) |
| `expm` | `exp(A t)` by scaling and squaring | any chain, early times | tiny drift after many squarings (~1e-9 at 100 years) |
| `rk4` | Runge-Kutta 4 on `dN/dt = A N` | any linear or nonlinear model | stiff chains: needs `h × λmax ≤ 0.1`, so 10⁸ steps for 100 years |
| `auto` | `closed`, falling back to `expm` when it can't be trusted | default | |

On the radon chain the three agree to within 2e-7 (relative, for every count above one atom).

## Chain files

One nuclide per line, parent first: `Z A symbol name mode energy_MeV half_life_s`, and `stable` for the end. `#` starts a comment. See [`radon222.txt`](radon222.txt); its Rn-222 half-life is 3.8235 d, the others are rounded.

## Layout

```
include/ src/   Nucleus, Reader, SolveBateman (closed form + expm), NumericalMethod (RK4), main
tests/          test_bateman.cpp, run by ctest
scripts/plot.py plot the CSV
```

## License

[BSD 3-Clause](LICENSE)
