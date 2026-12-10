# Planted broken plan

The traceability self-test must fail on this: T-01's file has no tests and no test carries T-02's tag.

| ID   | Behaviour                     | Level | File                      | Tag     |
| ---- | ----------------------------- | ----- | ------------------------- | ------- |
| T-01 | Checkout (file doesn't exist) | E2E   | `tests/checkout.spec.mjs` |         |
| T-02 | A tag nobody uses             | E2E   | `tests/total.spec.mjs`    | `@nope` |
