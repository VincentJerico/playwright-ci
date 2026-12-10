---
name: ci-test-plan
description: >
  Plan the tests for a feature or repo that runs Playwright in CI, and wire them into the
  playwright-ci pipeline. Produces a risk-based test breakdown, the CI changes (shards, tags, env,
  secrets, required checks), a self-test proving the gate can fail, and measured before/after
  numbers. Use when asked to plan tests, break down testing for a feature, set up or review E2E CI,
  or adopt VincentJerico/playwright-ci in a repo.
---

# CI test plan

Turn "what should we test?" into tests that run, gates that are proven to fail, and numbers that come
from real runs. Work from the repo as it is, not from documents it doesn't have.

Adapted from `breakdown-test` in [github/awesome-copilot](https://github.com/github/awesome-copilot)
(MIT): it keeps its ISTQB techniques and ISO 25010 checklist, and adds the parts that make a plan land
in CI.

## Rules

1. **No invented numbers.** No coverage targets, pass rates, story points or time budgets unless a
   measured baseline exists. If you need a target, measure first ("currently 37–86 s over 6 runs"),
   then propose one.
2. **A gate that can't fail isn't a gate.** Every new gate gets a self-test: a planted failure that
   must turn it red.
3. **Read before you plan.** Base the plan on the code, the existing tests, `playwright.config.*`,
   `.github/workflows/*` and the branch ruleset. If there's a PRD or issue, use it. If there isn't,
   don't pretend there is.
4. **Plan only what you will wire up.** Every row in the plan maps to a test file and a CI job.

## Step 1: Ground truth

Collect, and keep the results for the plan:

- What changed, or what the feature does (diff, issue, PRD, or reading the code).
- Existing tests and where they live; the Playwright version; projects and browsers.
- How CI runs now, and how long the E2E path takes. Take wall times from recent green runs, e.g.
  `gh run list --workflow ci.yml --branch main` and each run's jobs.
- Required checks: `gh api repos/<owner>/<repo>/rulesets` (and `branches/main/protection`).
- Secrets and env the tests need (logins, base URLs, API tokens).

## Step 2: Risk-based breakdown

List the behaviours, most important first. For each, decide the risk (what breaks for the user if
it's wrong), the test level (unit, API, E2E), and the technique:

| Technique                      | Use when                                      |
| ------------------------------ | --------------------------------------------- |
| Equivalence partitioning       | Inputs fall into classes that behave the same |
| Boundary value analysis        | Limits matter: lengths, ranges, dates, money  |
| Decision table                 | Several conditions combine into an outcome    |
| State transition               | A flow has states (sign-in, cart, approval)   |
| Experience-based / exploratory | Known weak spots, past bugs, odd integrations |

Push each check down to the cheapest level that can catch the bug. E2E is for user journeys and
wiring, not for every input combination.

Then go through ISO 25010 as a checklist and keep only what applies, each with how it will be tested:
functional suitability, performance efficiency, compatibility (browsers, devices), usability and
accessibility (WCAG 2.2 AA), reliability, security, maintainability, portability. Write "not in
scope" with a reason, rather than leaving a characteristic out silently.

## Step 3: The plan

Write it where the repo keeps docs (e.g. `docs/TEST-PLAN.md`; create it only if nothing fits):

| ID   | Behaviour                  | Risk | Level | Technique        | File                     | Tag      |
| ---- | -------------------------- | ---- | ----- | ---------------- | ------------------------ | -------- |
| T-01 | Guest can't reach checkout | High | E2E   | State transition | `tests/checkout.spec.ts` | `@smoke` |

Add the out-of-scope list, test data and environments needed, and the known limits of the plan.

## Step 4: Wire it into CI (playwright-ci)

```yaml
jobs:
  e2e:
    uses: VincentJerico/playwright-ci/.github/workflows/playwright.yml@v1
    secrets: inherit # only if secret-env is used
    with:
      shards: '1' # see "Shards" below
      args: --grep @smoke # tags from the plan, if a subset runs here
      env: |
        BASE_URL=https://staging.example.test
      secret-env: |
        E2E_PASSWORD
```

- **Shards.** Up to about one shard's worth of tests (`tests-per-shard`, 40 by default), use
  `shards: '1'`: the fast path skips the plan and report jobs. Above that, use `auto`. Decide with
  measured runs, not by feel.
- **Required checks.** If the job name a ruleset requires would change, add a gate job with that exact
  name (`needs: e2e`, `if: always()`, passes only when `needs.e2e.result == 'success'`). Don't edit
  rulesets without the owner's OK.
- **Flaky tests** fail the gate (`fail-on-flaky`, on by default). Fix or quarantine them; don't turn it
  off to make CI green.
- **Secrets** go through `secret-env`, never `env`. Fork PRs don't get secrets, so plan for that
  (skip or mock those tests for forks).
- **Agents reading CI**: `compact-output: true` condenses the log via RTK. The job summary keeps each
  failure's first error line, and the full log is an artifact.
- **Services** the tests need (a database, a Docker app): start them from Playwright's `webServer`
  where possible. If that doesn't fit, keep your own job and use only `VincentJerico/playwright-ci/setup@v1`
  for the cached browsers.
- Features above `@v1.1.0` (`env`, `secret-env`, `compact-output`) need `@v1` at v1.2.0 or later.

## Step 5: Prove the gate

Add a self-test job: a planted failing test (wrong expected value, kept out of the main suite by
tag or config) run with `expect: fail`. It must make the gate catch the failure. For a new kind of
gate (accessibility, performance, security headers), plant the defect that gate exists for.

## Step 6: Measure and report

- Before: E2E path wall time from recent green runs (first E2E job start to required check end).
- After: this PR's runs, cold then a warm re-run.
- Put the table in the PR. If it isn't faster, say so and say what it buys instead (one merged
  report, the flaky gate, less copied YAML). Don't round or pick favourable runs.

## Findings

Write a defect found while testing as a ticket: ID, severity, evidence (screenshot, log, numbers),
steps to reproduce, expected and actual, root cause if known, recommendation, and the test that now
tracks it.

## Deliverables

1. The plan (step 3).
2. The tests, tagged as planned.
3. The CI change, with gate and self-test jobs.
4. One PR containing the before/after table, the plan link and anything left out with the reason. The
   repo owner reviews and merges it.
