# Repository Guidance

This file applies to the entire `react-map-gl` repository.

## Setup Commands

- Install dependencies from the repo root: `yarn`
- Build packages: `yarn build`
- Run lint: `yarn lint`
- Build and run the node tests: `yarn test-fast`
- Run the browser tests: `yarn test-headless` (run `yarn playwright:install` once first). CI sets
  `VITE_MAPBOX_TOKEN` for the Mapbox tests; without it they log token errors.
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
- Add the regression test to each copy the fix applies to: `modules/react-maplibre/test`,
  `modules/react-mapbox/test`, and `modules/main/test` for `mapbox-legacy`.

## Before Committing

- Run `yarn lint` and the tests for the changed modules. If a failure is unrelated, say so.
- If dependencies or package metadata changed, run `yarn` in the repo root and include the
  `yarn.lock` update.

## Documentation

- Use short sentences and plain English. State what is true; avoid "X, not Y" constructions.
- Reference pages describe current behavior only. Read the matching page for the other map
  library before editing a page, and keep the two pages in step.
- Link to the page or `{#anchor}` that explains a concept instead of repeating it.

### What's new

`docs/whats-new.md` announces new features to users.

- Each minor release has a `## react-map-gl vX.Y` section, then `Release date:`. Use `TBD` until
  the release ships.
- Write one bullet per feature: what it lets users do, in one or two sentences, with a link to its
  reference page or anchor. Link the page for each map library the feature applies to.
- Leave out bug fixes, internal changes and dependency bumps, even notable ones. The release lists
  fixes in `CHANGELOG.md`.
- If the release has upgrade guide entries, end the section with a link to them.

### Upgrade guide

`docs/upgrade-guide.md` lists what users must change in their code to upgrade.

- Each release has a `## Upgrading to vX.Y` section. Add an entry only for a breaking change, a
  removal, a deprecation, or a behavior change that users may rely on. A bug fix that makes the
  code match its docs needs no entry.
- Say who each entry applies to ("This applies if you ..."), give one instruction, and
  show a short `// Before` and `// After` example when code changes. Link the PR. Leave out the
  rationale and internals.
- Entries for both map libraries are top-level bullets. An entry for one library goes under
  `### MapLibre` or `### Mapbox`, with a `####` heading that names the change.
