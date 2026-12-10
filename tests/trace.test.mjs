import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compact, listTests, markdown, matches, parsePlan, trace } from '../scripts/trace.mjs';

const plan = `
# Plan

Some text | with a pipe that isn't a table row.

| ID   | Behaviour      | Level | File                                   | Tag              |
| ---- | -------------- | ----- | -------------------------------------- | ---------------- |
| T-01 | Checkout works | E2E   | \`tests/checkout.spec.ts\`               | \`@smoke\`         |
| T-02 | Login          | e2e   | tests/login.spec.ts, tests/sso.spec.ts |                  |
| T-03 | Totals helper  | Unit  | \`src/totals.test.ts\`                   |                  |
| T-04 | Missing tag    | E2E   | tests/login.spec.ts                    | @nope @also-nope |

| Not a plan | Table |
| --- | --- |
| a | b |
`;

const report = {
  config: { projects: [{ testDir: '/repo/pkg/tests' }] },
  suites: [
    {
      specs: [
        { file: 'checkout.spec.ts', title: 'pays @smoke', tags: ['smoke'] },
        { file: 'checkout.spec.ts', title: 'refunds', tags: [] },
      ],
      suites: [{ specs: [{ file: 'login.spec.ts', title: 'signs in', tags: ['@Auth'] }] }],
    },
    { specs: [{ file: 'admin/users.spec.ts', title: 'lists users', tags: [] }] },
  ],
};

test('parsePlan reads only tables with a File column, cleaning backticks and tags', () => {
  const rows = parsePlan(plan);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], {
    id: 'T-01',
    behaviour: 'Checkout works',
    level: 'E2E',
    files: ['tests/checkout.spec.ts'],
    tags: ['smoke'],
  });
  assert.deepEqual(rows[1].files, ['tests/login.spec.ts', 'tests/sso.spec.ts']);
  assert.deepEqual(rows[3].tags, ['nope', 'also-nope']);
});

test('listTests makes paths absolute from testDir and normalises tags', () => {
  const tests = listTests(report);
  assert.deepEqual(
    tests.map((t) => t.file),
    [
      '/repo/pkg/tests/checkout.spec.ts',
      '/repo/pkg/tests/checkout.spec.ts',
      '/repo/pkg/tests/login.spec.ts',
      '/repo/pkg/tests/admin/users.spec.ts',
    ],
  );
  assert.deepEqual(tests[2].tags, ['auth']);
});

test('matches by whole trailing path segments only', () => {
  assert.ok(matches('/repo/pkg/tests/a.spec.ts', 'tests/a.spec.ts'));
  assert.ok(matches('/repo/pkg/tests/a.spec.ts', 'a.spec.ts'));
  assert.ok(!matches('/repo/pkg/other-tests/a.spec.ts', 'tests/a.spec.ts'));
  assert.ok(!matches('/repo/pkg/tests/aa.spec.ts', 'a.spec.ts'));
});

test('trace: covered, missing file, missing tag, not checked, unplanned', () => {
  const t = trace(parsePlan(plan), listTests(report));
  const byId = Object.fromEntries(t.rows.map((r) => [r.id, r]));
  assert.equal(byId['T-01'].status, 'covered');
  assert.equal(byId['T-01'].count, 1); // only the @smoke test
  assert.equal(byId['T-02'].status, 'covered'); // login has a test; sso doesn't need one too
  assert.equal(byId['T-03'].status, 'not-checked');
  assert.equal(byId['T-04'].status, 'missing-tag');
  assert.deepEqual(t.unplanned, ['/repo/pkg/tests/admin/users.spec.ts']);
  assert.deepEqual(
    { covered: t.covered, missing: t.missing, notChecked: t.notChecked },
    { covered: 2, missing: 1, notChecked: 1 },
  );
});

test('an E2E row whose file has no tests is missing', () => {
  const rows = parsePlan('| ID | Level | File |\n| - | - | - |\n| X | E2E | tests/gone.spec.ts |');
  assert.equal(trace(rows, listTests(report)).rows[0].status, 'missing-file');
});

test('compact prints one line per gap; markdown says GAPS or TRACED', () => {
  const t = trace(parsePlan(plan), listTests(report));
  assert.equal(
    compact(t),
    [
      'plan: 2 covered, 1 missing, 1 unplanned',
      'T-04 missing-tag tests/login.spec.ts @nope,@also-nope',
      'unplanned /repo/pkg/tests/admin/users.spec.ts',
    ].join('\n'),
  );
  assert.match(markdown(t), /plan GAPS/);
  const clean = trace(
    parsePlan(plan).slice(0, 1),
    listTests({ ...report, suites: [report.suites[0]] }),
  );
  assert.equal(clean.missing, 0);
});
