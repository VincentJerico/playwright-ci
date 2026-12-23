<h1>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.svg" />
  <img alt="playwright-ci: A reusable GitHub Actions pipeline for Playwright, with a gate that proves it can fail" src=".github/assets/banner-light.svg" width="100%" />
</picture>
</h1>

[![CI](https://github.com/VincentJerico/playwright-ci/actions/workflows/ci.yml/badge.svg)](https://github.com/VincentJerico/playwright-ci/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

<sub>QA portfolio: [01 journey](https://github.com/VincentJerico/qa-engineering-journey) · [02 framework](https://github.com/VincentJerico/playwright-framework-template) · [03 api](https://github.com/VincentJerico/api-testing-framework) · [04 taskflow](https://github.com/VincentJerico/taskflow-under-test) · [05 accessibility](https://github.com/VincentJerico/accessibility-testing) · [06 security](https://github.com/VincentJerico/security-testing) · [07 performance](https://github.com/VincentJerico/performance-testing) · **playwright-ci** · [live site](https://vincentjerico.vercel.app) · [profile](https://github.com/VincentJerico)</sub>

A reusable GitHub Actions pipeline for Playwright, built for Chromium first. One `uses:` line gives a
repo cached browsers, automatic sharding, one merged HTML report, a job summary, and a single
pass/fail check for branch protection. Its own CI proves the gate fails when it should.

```yaml
jobs:
  e2e:
    uses: VincentJerico/playwright-ci/.github/workflows/playwright.yml@v1
```

It runs the Playwright suites in four of my other repos:
[taskflow-under-test](https://github.com/VincentJerico/taskflow-under-test),
[playwright-framework-template](https://github.com/VincentJerico/playwright-framework-template),
[qa-engineering-journey](https://github.com/VincentJerico/qa-engineering-journey) and
[accessibility-testing](https://github.com/VincentJerico/accessibility-testing).
[security-testing](https://github.com/VincentJerico/security-testing) uses only its cached browser
setup, `VincentJerico/playwright-ci/setup@v1`.

## Why

Most Playwright repos copy the same steps into every workflow: set up Node, install dependencies,
`npx playwright install --with-deps chromium`, run, upload the report. That last install downloads
the browser and its system packages on every run, and each copy drifts on its own. This repo keeps
those steps in one place and makes them faster.

## What it does

```
plan ──► test (shard 1) ─┐
     ──► test (shard 2) ─┼─► report ──► result
     ──► test (shard n) ─┘
```

| Job        | What happens                                                                                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **plan**   | Installs dependencies (no browsers), lists the tests with `playwright test --list`, and picks the shard count. `shards: auto` sizes it from the number of tests (`tests-per-shard`, capped by `max-shards`), so a suite gets more machines as it grows. |
| **test**   | One job per shard. Browsers come from a cache keyed by the exact Playwright version. On a cache hit it checks the Chromium binary's shared libraries and only runs `apt` if one is missing. Each shard uploads a blob report.                           |
| **report** | Merges the shards into one HTML report (uploaded as an artifact), adds failure annotations to the PR, and writes a job summary: passed / failed / flaky / skipped, every failed and flaky test, and the five slowest tests.                             |
| **result** | One job that is green only if the tests passed. Point branch protection at it: its name doesn't change when the shard count does.                                                                                                                       |

Other details:

- **Chromium headless shell.** `only-shell: true` (the default) installs Chromium's smaller headless
  shell instead of the full browser. Turn it off for headed runs or `channel: 'chrome'`.
- **Flaky tests fail the gate** (`fail-on-flaky: true`): a test that only passes on retry is reported
  and fails the run, instead of hiding behind retries.
- **npm, pnpm or yarn**, detected from the lockfile (npm and pnpm are proven in CI; yarn isn't tested
  yet). Monorepos: point `working-directory` at the package.
- **Two runner modes.** `native` (default) runs on the GitHub runner with the browser cache.
  `container` runs each shard in the official `mcr.microsoft.com/playwright` image matching your
  installed Playwright version, so browsers and system packages are already there.
- **`only-changed`** (off by default): on a pull request, runs only test files that changed against the
  base branch, plus test files that import a changed file.
- **Version-pinned helpers.** The workflow checks out its own helper actions and scripts at the exact
  commit you call it at (`job.workflow_sha`), so `@v1` never mixes versions.

## Inputs

| Input                   | Default      | Notes                                                                                            |
| ----------------------- | ------------ | ------------------------------------------------------------------------------------------------ |
| `working-directory`     | `.`          | Folder with `package.json`, the lockfile and the Playwright config.                              |
| `node-version`          | `22`         | Ignored when `node-version-file` is set.                                                         |
| `node-version-file`     |              | `.nvmrc`, `.node-version` or `package.json`.                                                     |
| `browsers`              | `chromium`   | Space-separated: `chromium firefox webkit`.                                                      |
| `only-shell`            | `true`       | Chromium headless shell only.                                                                    |
| `shards`                | `auto`       | `auto` or a number. Never more shards than tests.                                                |
| `tests-per-shard`       | `40`         | Used by `auto`.                                                                                  |
| `max-shards`            | `8`          | Used by `auto`.                                                                                  |
| `args`                  |              | Passed to both listing and running, e.g. `--project=chromium --grep @smoke`                      |
| `only-changed`          | `false`      | Pull requests only.                                                                              |
| `fail-on-flaky`         | `true`       |                                                                                                  |
| `mode`                  | `native`     | `native` or `container` (Linux).                                                                 |
| `id`                    | `playwright` | Artifact name prefix. Set it if one workflow calls this more than once.                          |
| `report-retention-days` | `14`         |                                                                                                  |
| `expect`                | `pass`       | `fail` is for self-tests that must prove a failure is caught.                                    |
| `env`                   |              | Extra env vars for the tests, one `KEY=value` per line. Not for secrets.                         |
| `secret-env`            |              | Secrets for the tests, one per line: `NAME` or `ENV_NAME=SECRET_NAME`. Needs `secrets: inherit`. |
| `compact-output`        | `false`      | Condensed test log via RTK for AI agents; full log uploaded as an artifact. Linux only.          |
| `rtk-version`           | `1.3.0`      | RTK release for `compact-output` (SHA-256 pinned for the default).                               |
| `test-plan`             |              | Markdown plan (from the repo root) to trace against the tests. See below.                        |
| `test-plan-mode`        | `report`     | `report` (summary only) or `enforce` (fail on gaps).                                             |

Outputs: `tests`, `shards`, `passed`, `failed`, `flaky`, `playwright-version`, and with `test-plan`:
`plan-covered`, `plan-missing`, `plan-unplanned`.

## Use it

```yaml
name: CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read

jobs:
  e2e:
    uses: VincentJerico/playwright-ci/.github/workflows/playwright.yml@v1
    with:
      shards: auto

  # Optional: keep an existing required-check name without editing branch protection.
  e2e-gate:
    name: E2E tests (Playwright)
    needs: e2e
    if: always()
    runs-on: ubuntu-latest
    steps:
      - run: test "${{ needs.e2e.result }}" = success
```

Your Playwright config needs nothing special: the pipeline adds `--shard`, the blob reporter and
`--fail-on-flaky-tests` on the command line. Keep `webServer` in the config if the tests start an app.

## Secrets and environment

```yaml
jobs:
  e2e:
    uses: VincentJerico/playwright-ci/.github/workflows/playwright.yml@v1
    secrets: inherit
    with:
      env: |
        BASE_URL=https://staging.example.test
      secret-env: |
        E2E_PASSWORD
        API_TOKEN=STAGING_API_TOKEN
```

Only the secrets listed in `secret-env` are exported, and they are masked in logs. A missing one fails
early with the reason. GitHub never passes secrets to pull requests from forks, so those runs fail at
that step instead of running tests against nothing. `PATH`, `GITHUB_*`, `RUNNER_*` and `ACTIONS_*` can't
be overwritten.

## Compact output for AI agents

`compact-output: true` runs the tests through [RTK](https://github.com/rtk-ai/rtk) (Rust Token Killer),
so the step log an agent reads is a few lines instead of the full list reporter output. The installer
checks the release's SHA-256 against a value pinned in this repo. Nothing is lost: the full log is
uploaded as `<id>-log-<attempt>-<shard>`, the HTML report is unchanged, and the job summary lists
each failed test with the first line of its error. RTK keeps only the end of the output, which drops
assertion details, so the summary is the place to read why a test failed.

## Test-plan traceability

Point `test-plan` at a Markdown plan, such as one written with the [`ci-test-plan`](skills/ci-test-plan/SKILL.md)
skill, and the pipeline checks the plan against the tests that actually exist, on every run:

```yaml
with:
  test-plan: docs/TEST-PLAN.md
  test-plan-mode: enforce # or report
  compact-output: true # agents get one line per gap; RTK condenses the test log
```

The plan is any table with a `File` column (`ID`, `Behaviour`, `Level` and `Tag` are optional):

- Every **E2E row** (Level `E2E`/`Playwright`, or a file Playwright lists) needs at least one test in
  that file, and with its `@tag` if it has one. Otherwise it is **missing**.
- Every spec file **no row mentions** is **unplanned**: tests nobody planned.
- Unit and other rows are listed as "not checked", never silently dropped.

The job summary shows the full table. `enforce` fails the run on any missing row or unplanned file,
after the tests have run. It's checked against the tests `args` selects, and ignores `only-changed`.
CI proves both directions: the example's plan traces cleanly, and a planted broken plan (one missing
file, one unused tag) fails the gate.

## Proof

The full test plan, with what each job proves and what isn't covered, is in
[docs/TEST-PLAN.md](docs/TEST-PLAN.md).

[`ci.yml`](.github/workflows/ci.yml) runs this pipeline on every push against [`example/`](example/), a
small app with 24 tests:

| Job                                           | Proves                                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------------- |
| Example (native)                              | Auto-sharding (24 tests at 10 per shard: 3 shards), caching, merged report   |
| Example (container)                           | The same suite in the official Playwright image                              |
| Example (single shard, fast path)             | `shards: 1` skips the plan and report jobs                                   |
| Example (pnpm, `node-version-file`)           | pnpm is detected from the lockfile, and the Node version is read from a file |
| Example (`only-changed`)                      | The changed-files mode plans without errors                                  |
| Outputs are correct                           | `tests`, `shards`, `passed`, `failed` and `flaky` match the known counts     |
| Self-test: a failing test                     | A planted wrong assertion fails the gate                                     |
| Self-test: a failure in one of several shards | The failure survives the merge and fails the gate                            |
| Self-test: a flaky test                       | A test that fails once then passes fails the gate                            |
| Self-test: flaky allowed                      | The same test passes when `fail-on-flaky` is off                             |
| Env and secrets reach the tests               | `env` and `secret-env` (mapping `GITHUB_TOKEN`) arrive in the test process   |
| Example (compact output via RTK)              | The suite passes through RTK with sharding                                   |
| Self-test: compact output                     | A planted failure still fails the gate through RTK                           |
| Test plan enforced, compact output            | The example's plan traces: 2 rows covered, 0 missing, 0 unplanned            |
| Self-test: a broken test plan                 | A missing file and an unused tag fail the gate                               |
| Lint + unit tests                             | Prettier, actionlint, and unit tests for the planner and summary scripts     |

## Measured

Every number below is from a real GitHub Actions run on `ubuntu-latest`. Runs are linked in the PRs
they came from.

**TaskFlow, a 5-test Express app** ([taskflow-under-test#28](https://github.com/VincentJerico/taskflow-under-test/pull/28)).
E2E wall time, from the first E2E job starting to the required check finishing:

| Setup                                        |         E2E wall time |    Test job |
| -------------------------------------------- | --------------------: | ----------: |
| Before: own job, browser installed every run |      37–86 s (6 runs) |     37–86 s |
| v1.0.0: plan + shard + report                | 93 s cold / 76 s warm | 40 s / 22 s |
| **v1.1.0: single-shard fast path**           |       **33 s / 37 s** | 20 s / 20 s |

In the "before" runs, `playwright install --with-deps chromium` alone took 20–66 s and the tests 4–5 s.
v1.0.0 made this small suite slower, because its plan and report jobs ran in series around the test
job. That's why v1.1.0 has the fast path: with `shards: 1`, it is one cached job.

**playwright-framework-template, a 107-test suite run on four browsers**
([playwright-framework-template#21](https://github.com/VincentJerico/playwright-framework-template/pull/21)).
Wall time from the first smoke job starting to the required check finishing:

| Setup                                           |                         Wall time |
| ----------------------------------------------- | --------------------------------: |
| Before: its own pipeline, 4 projects × 2 shards | 282–311 s, median 296 s (10 runs) |
| After, cold cache                               |                     186 s (1 run) |
| After, warm cache                               |                     158 s (1 run) |

**This repo's example, 24 tests in 3 shards** (CI runs on PR #1):

| Shard job          |                        Setup step | Whole job |
| ------------------ | --------------------------------: | --------: |
| Native, cold cache |                           15–25 s |   24–38 s |
| Native, warm cache |                             5–8 s |   14–20 s |
| Container          | 1–3 s + 20–28 s pulling the image |   35–41 s |

On a warm cache the setup step skipped apt entirely: the Chromium binary had every shared library.
Container mode was slower than a warm native cache here, so `native` stays the default.

**Rule of thumb:** below roughly one shard's worth of tests (`tests-per-shard`, 40 by default), set
`shards: 1`. Above it, `auto` spreads the suite across machines.

## Test-planning skill

[`skills/ci-test-plan`](skills/ci-test-plan/SKILL.md) is an agent skill for planning tests that end up
running here: a risk-based breakdown (ISTQB techniques, an ISO 25010 checklist), the CI wiring, a
self-test proving the gate can fail, and before/after numbers from real runs. It never invents
targets. Install it for Claude Code:

```bash
npx skills add VincentJerico/playwright-ci --skill ci-test-plan --agent claude-code
```

Adapted from `breakdown-test` in [github/awesome-copilot](https://github.com/github/awesome-copilot) (MIT).

## Limits

- Jobs run on `ubuntu-latest`; `runs-on` isn't an input yet.
- `container` mode is Linux only, and runs as user 1001 as the Playwright image recommends.
- The headless shell can't run headed tests or branded channels; set `only-shell: false` for those.
- `job.workflow_sha` isn't available on GitHub Enterprise Server, so this workflow is for github.com.
- `only-changed` follows imports between files. It can't know about tests affected by changes outside
  the import graph (for example a server the tests start), so keep a full run on `main`.

## License

MIT
