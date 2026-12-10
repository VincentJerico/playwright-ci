# Test plan: playwright-ci

What this repo promises to callers, and the test that proves each promise. Written with the
[`ci-test-plan`](../skills/ci-test-plan/SKILL.md) skill. Every row maps to a file and a CI job in
[`ci.yml`](../.github/workflows/ci.yml).

## Scope

The reusable workflow (`.github/workflows/playwright.yml`), the setup action (`setup/`) and the
scripts (`scripts/`). The system under test is the pipeline itself, so most tests are the pipeline
running against the example projects, with planted failures where a gate has to be proven.

## Plan

Risk: what a caller loses if the behaviour is wrong. High means a broken build could pass.

| ID   | Behaviour                                                          | Risk   | Level           | Technique                | Where                                                          | CI job                                          |
| ---- | ------------------------------------------------------------------ | ------ | --------------- | ------------------------ | -------------------------------------------------------------- | ----------------------------------------------- |
| P-01 | A failing test fails the gate (one shard)                          | High   | Pipeline        | Error guessing (planted) | `example/selftest/planted.spec.mjs` `@failing`                 | Self-test (a failing test…)                     |
| P-02 | A failure in one of several shards survives the merge              | High   | Pipeline        | Error guessing (planted) | `example/playwright.selftest-sharded.config.mjs`               | Self-test (a failure in one of several shards…) |
| P-03 | A flaky test fails the gate when `fail-on-flaky` is on             | High   | Pipeline        | Decision table (on/off)  | `planted.spec.mjs` `@flaky`                                    | Self-test (a flaky test…)                       |
| P-04 | The same flaky test passes when `fail-on-flaky` is off             | Medium | Pipeline        | Decision table (on/off)  | `planted.spec.mjs` `@flaky`                                    | Self-test (flaky allowed…)                      |
| P-05 | Outputs (`tests`, `shards`, `passed`, `failed`, `flaky`) are exact | High   | Pipeline        | Equivalence partitioning | Known counts: 24 tests, 25 with the planted failure            | Outputs are correct                             |
| P-06 | `auto` sizes shards from the test count                            | Medium | Unit + pipeline | Boundary value analysis  | `tests/scripts.test.mjs`; 24 tests at 10 per shard = 3         | Example (native)                                |
| P-07 | `shards: 1` skips plan and report (fast path)                      | Medium | Pipeline        | State transition         | `example/` full suite                                          | Example (single shard, fast path)               |
| P-08 | Container mode runs in the official image                          | Medium | Pipeline        | Equivalence partitioning | `example/`                                                     | Example (container)                             |
| P-09 | pnpm is detected from the lockfile; `node-version-file` is read    | Medium | Pipeline        | Equivalence partitioning | `example-pnpm/`, `example/.nvmrc`                              | Example (pnpm, node-version-file)               |
| P-10 | `only-changed` plans without errors                                | Medium | Pipeline        | Experience-based         | `example/`                                                     | Example (only-changed)                          |
| P-11 | `env` and `secret-env` reach the test process                      | High   | Unit + pipeline | Equivalence partitioning | `example/selftest/env.spec.mjs` `@env`                         | Env and secrets reach the tests                 |
| P-12 | Reserved, malformed and missing names are refused                  | High   | Unit            | Boundary value analysis  | `tests/env-rtk.test.mjs`                                       | Lint + unit tests                               |
| P-13 | Compact output keeps the exit code and the full log                | High   | Pipeline        | Error guessing (planted) | `planted.spec.mjs` `@failing`                                  | Self-test (compact output…)                     |
| P-14 | RTK install refuses a wrong checksum or platform                   | High   | Unit            | Equivalence partitioning | `tests/env-rtk.test.mjs`                                       | Lint + unit tests                               |
| P-15 | Summary lists failures with their first error line                 | Low    | Unit            | Equivalence partitioning | `tests/scripts.test.mjs`, `tests/env-rtk.test.mjs`             | Lint + unit tests                               |
| P-17 | A test plan with no gaps passes `enforce`; counts are exact        | High   | Pipeline        | Equivalence partitioning | `example/TEST-PLAN.md`                                         | Example (test plan enforced, compact output)    |
| P-18 | A missing file or unused tag in the plan fails `enforce`           | High   | Unit + pipeline | Error guessing (planted) | `example/selftest/TEST-PLAN.broken.md`, `tests/trace.test.mjs` | Self-test (a broken test plan…)                 |
| P-16 | Workflows are valid; code is formatted                             | Low    | Static          |                          | actionlint, Prettier                                           | Lint + unit tests                               |

Added by this plan: P-02, P-05, P-09, P-10 (with `example-pnpm/`, `example/.nvmrc` and the sharded
self-test config).

## Quality characteristics (ISO 25010)

| Characteristic         | In scope            | How                                                                                                                                                                   |
| ---------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Functional suitability | Yes                 | P-01 to P-15                                                                                                                                                          |
| Performance efficiency | Measured, not gated | README "Measured" section from real runs. A time budget in CI would fail on runner noise, so there's no gate.                                                         |
| Compatibility          | Partly              | npm and pnpm (P-09); native and container (P-08). Yarn isn't tested (see limits).                                                                                     |
| Usability              | Yes                 | The job summary and annotations are what callers read (P-15)                                                                                                          |
| Reliability            | Yes                 | Flaky gate (P-03, P-04); failures survive sharding (P-02)                                                                                                             |
| Security               | Yes                 | Only listed secrets exported, masked, reserved names refused (P-11, P-12); pinned RTK checksum (P-14); inputs come from the caller's workflow, branch names validated |
| Maintainability        | Yes                 | Unit tests for every script; actionlint; Dependabot                                                                                                                   |
| Portability            | No                  | Jobs run on `ubuntu-latest` only; `runs-on` isn't an input yet                                                                                                        |
| Accessibility          | No                  | No UI of its own; the example app isn't the product                                                                                                                   |

## Baseline

`main` CI wall time over the last 4 green runs: 84–98 s (runs 48499493077, 48500693655, 48501504778,
48520667377). The jobs run in parallel, so new jobs add runner minutes more than wall time; this PR's
runs report the new number.

## Limits

- **Yarn** is detected from `yarn.lock` but no CI job proves it. The README now says so.
- **`only-changed`** is only proven not to break planning: on a PR that changes no test file it selects
  0 tests and passes. Whether it picks the right files is Playwright's own behaviour.
- **Browser cache hits** and the apt skip are shown by measured runs, not asserted: the first run on a
  new Playwright version always misses.
- **Missing secrets** failing early is unit-tested only; a CI job for it would be red by design.
- `main` has no branch protection, so the **CI result** check isn't required. That's a repo setting for
  the owner to decide.

## Findings

- **F-01 (Low):** the README claimed yarn support with no test behind it. Fixed in wording, tracked
  under limits.
