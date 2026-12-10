import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countTests, planShards } from '../scripts/plan.mjs';
import { collect, markdown } from '../scripts/summary.mjs';

const listReport = {
  suites: [
    {
      specs: [{ tests: [{}, {}] }],
      suites: [{ specs: [{ tests: [{}] }, { tests: [{}] }], suites: [] }],
    },
  ],
};

test('countTests counts every test in nested suites, once per project', () => {
  assert.equal(countTests(listReport), 4);
  assert.equal(countTests({ suites: [] }), 0);
});

test('auto sharding sizes from the test count and respects the cap', () => {
  const opts = { shards: 'auto', testsPerShard: 10, maxShards: 8 };
  assert.equal(planShards(24, opts), 3);
  assert.equal(planShards(10, opts), 1);
  assert.equal(planShards(1000, opts), 8);
});

test('a fixed shard count is used as given, but never above the test count', () => {
  const opts = { testsPerShard: 10, maxShards: 8 };
  assert.equal(planShards(24, { ...opts, shards: '4' }), 4);
  assert.equal(planShards(24, { ...opts, shards: '12' }), 12);
  assert.equal(planShards(3, { ...opts, shards: '5' }), 3);
});

test('no tests means no shards', () => {
  assert.equal(planShards(0, { shards: 'auto', testsPerShard: 10, maxShards: 8 }), 0);
});

test('invalid shard counts are rejected', () => {
  for (const shards of ['0', '-1', 'two', '']) {
    assert.throws(() => planShards(5, { shards, testsPerShard: 10, maxShards: 8 }), /shards must/);
  }
});

const results = {
  stats: { expected: 3, unexpected: 1, flaky: 1, skipped: 2, duration: 12345 },
  suites: [
    {
      specs: [
        {
          title: 'ok',
          file: 'a.spec.ts',
          line: 1,
          tests: [{ projectName: 'chromium', status: 'expected', results: [{ duration: 100 }] }],
        },
        {
          title: 'broken',
          file: 'a.spec.ts',
          line: 9,
          tests: [{ projectName: 'chromium', status: 'unexpected', results: [{ duration: 900 }] }],
        },
      ],
      suites: [
        {
          specs: [
            {
              title: 'wobbly',
              file: 'b.spec.ts',
              line: 4,
              tests: [
                {
                  projectName: 'chromium',
                  status: 'flaky',
                  results: [{ duration: 300 }, { duration: 200 }],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

test('collect reads the stats and every test', () => {
  const r = collect(results);
  assert.deepEqual(
    { passed: r.passed, failed: r.failed, flaky: r.flaky, skipped: r.skipped, s: r.durationS },
    { passed: 3, failed: 1, flaky: 1, skipped: 2, s: 12.3 },
  );
  assert.equal(r.tests.length, 3);
  assert.equal(r.tests.find((t) => t.title === 'wobbly').attempts, 2);
});

test('markdown lists failures, flaky tests and the slowest tests', () => {
  const md = markdown(collect(results), { title: 'e2e' });
  assert.match(md, /### e2e: FAILED/);
  assert.match(md, /\*\*Failed\*\*\n\n- `a\.spec\.ts:9` broken \(chromium\)/);
  assert.match(md, /`b\.spec\.ts:4` wobbly \(chromium\), 2 attempts/);
  assert.match(md, /\| `a\.spec\.ts:9` broken \(chromium\) \| 0\.9 s \|/);
});

test('a clean run is reported as PASSED with no failure sections', () => {
  const md = markdown(collect({ stats: { expected: 2 }, suites: [] }));
  assert.match(md, /: PASSED/);
  assert.doesNotMatch(md, /\*\*Failed\*\*|\*\*Flaky\*\*/);
});
