# Repository Guidance

This file applies to the entire `react-map-gl` repository.

## Setup Commands

- Install dependencies from the repo root: `yarn`
- Build packages: `yarn build`
- Run lint: `yarn lint`
- Build and run the node tests: `yarn test-fast`
- Run the browser tests: `yarn test-headless` (run `yarn playwright:install` once first)
- Run all tests: `yarn test`

## Mapbox and MapLibre

Each map library has its own copy of the wrappers:

| Library | Source | Docs | Examples |
| --- | --- | --- | --- |
| MapLibre | `modules/react-maplibre` | `docs/api-reference/maplibre` | `examples/maplibre` |
| Mapbox | `modules/react-mapbox` | `docs/api-reference/mapbox` | `examples/mapbox` |
| Mapbox GL JS v1 and v2 | `modules/main/src/mapbox-legacy` | | |

- A fix or feature in one copy usually applies to the others. Make the same change in each copy
  of the source, tests, docs and examples in the same PR.
- Skip a copy only when the change can't apply there, such as an API that one map library does
  not have (`GlobeControl`, `TerrainControl` and the globe example are MapLibre-only). Say which
  copy was skipped and why in the PR description.
- Keep behavior the same across the libraries where users would expect it to be the same, such as
  what happens when a prop is removed.
- Add the regression test to both `modules/react-maplibre/test` and `modules/react-mapbox/test`.
  `mapbox-legacy` has no tests of its own; `yarn build` checks its types.

## Before Committing

- Run `yarn lint` and the tests for the changed modules. If a failure is unrelated, say so.
- If dependencies or package metadata changed, run `yarn` in the repo root and include the
  `yarn.lock` update.

## Documentation

- Reference pages describe current behavior only. New features go in `docs/whats-new.md`, and
  changes that need users to update their code go in `docs/upgrade-guide.md`. Bug fixes don't go
  in either: the release lists them in `CHANGELOG.md`.
- Read the matching page for the other map library before editing a page, and keep the two pages
  in step.
