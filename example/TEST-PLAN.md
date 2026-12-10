# Example test plan

Checked by the pipeline's traceability gate (`test-plan`) in this repo's CI.

| ID   | Behaviour                                  | Level | File                        | Tag      |
| ---- | ------------------------------------------ | ----- | --------------------------- | -------- |
| T-01 | Totals and discounts are calculated right  | E2E   | `tests/total.spec.mjs`      |          |
| T-02 | Keyboard submit and visible labels (smoke) | E2E   | `tests/total.spec.mjs`      | `@smoke` |
| T-03 | Planner sizes shards from the test count   | Unit  | `../tests/scripts.test.mjs` |          |
