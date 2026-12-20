# Contributing

Thanks for helping. This is a small project, so the process is light.

## Setup

C++: CMake ≥ 3.24, Ninja, GCC 13+ or Clang 18+. Web: Node 22 (`web/.nvmrc`).

```bash
git clone https://github.com/guilyx/decay-chains-bateman
cd decay-chains-bateman
cmake --workflow --preset dev
cd web && npm ci && npm run dev
```

## Making a change

1. Open an issue first for anything bigger than a small fix.
2. Branch from `master`: `fix/short-name`, `feat/short-name` or `docs/short-name`.
3. Solver changes go in the C++ first (`src/`), with a hand-computed test in
   `tests/test_bateman.cpp`. Then mirror them in `web/src/bateman.ts`, keeping the operations in
   the same order, and regenerate the fixtures:

   ```bash
   cmake --preset release && cmake --build --preset release
   cd web && npm run fixtures && npm test
   ```

4. Run everything CI runs:

   ```bash
   cmake --workflow --preset dev && cmake --workflow --preset asan
   clang-format --dry-run --Werror src/*.cpp include/*.h tests/*.cpp
   run-clang-tidy -p build/dev "$PWD/(src|include)/"
   cd web && npm run check && npm run build
   ```

5. Open a pull request and fill in the template.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat: add --activity`,
`fix: ...`, `docs: ...`, `chore: ...`, `test: ...`.

## Pull request checklist

- CI is green (g++ and clang++, sanitizers, lint, web parity)
- New behaviour has tests; nuclear data changes cite their source
- UI changes are checked in light and dark, at desktop and phone width
- README and CHANGELOG are updated when behaviour changes

Security issues go through [SECURITY.md](SECURITY.md), not public issues.
