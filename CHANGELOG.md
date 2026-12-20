# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Explorer: a "Why this matters" section (where decay chains show up, why build it, who it's
  for) and six "Show me" scenes that set the chain, half-lives and solver to show one idea each:
  transient and secular equilibrium, no equilibrium, the formula dividing by zero, rounding noise,
  stiffness. Their captions are checked against the numbers in `tests/scenes.test.ts`.
- README "Why it matters" section.

### Changed

- Explorer state and its URL form moved to `web/src/state.ts`.

## [2.1.0] - 2026-12-20

### Added

- Web explorer (`web/`, Vite + TypeScript): chain picker, half-life sliders, live log-log
  curves with a keyboard-driven crosshair, the three solvers side by side, RK4 in a Web Worker,
  shareable URL state, light and dark themes. Deployed to GitHub Pages.
- Vitest parity suite: the TypeScript port is bit-identical to the CLI for the matrix
  exponential and RK4. CI regenerates the fixtures from the C++ and fails on drift.
- `CMakePresets.json` (`dev`, `release`, `asan`) and an ASan + UBSan CI job.
- `.clang-format`, `.clang-tidy` and a lint CI job.
- `chains/textbook.txt` and `chains/equal.txt`.
- Dependabot, contributing guide, security policy, PR template.

### Changed

- C++20 and CMake ≥ 3.24: `std::span`, `std::format`, `std::from_chars`, ranges,
  `[[nodiscard]]`; warnings and sanitizers on an interface target.
- Tests use GoogleTest (`FetchContent` with `FIND_PACKAGE_ARGS`).
- The CLI prints shortest round-trip numbers, so readers get the exact doubles back.
- Time grid and method dispatch moved from `main` into `Simulation`.
- An exactly-cancelling closed-form sum now reports infinite cancellation instead of 1e300.
- Built with `-ffp-contract=off`, so results don't depend on whether the CPU target has FMA.

## [2.0.0] - 2026-12-20

### Fixed

- Rn-222 half-life (was 3.0 d, is 3.8235 d), atom conservation, a 172-year loop printing
  billions of lines, heap overflow on short chains.

### Added

- Closed form, matrix exponential and whole-system RK4; CTest suite; CI.

## [1.0.0] - 2019-12-22

- Academic version from 2017, moved to CMake.
