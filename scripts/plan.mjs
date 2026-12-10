// Decides how many shards to run from `playwright test --list --reporter=json` output.
//   node plan.mjs <list.json>
// Env: SHARDS ("auto" or a number), TESTS_PER_SHARD, MAX_SHARDS.
// Writes tests, shards and matrix (a JSON array of shard indexes) to $GITHUB_OUTPUT.
import { appendFileSync, readFileSync } from 'node:fs';

export function countTests(report) {
  const walk = (suite) =>
    (suite.specs ?? []).reduce((n, spec) => n + (spec.tests?.length ?? 0), 0) +
    (suite.suites ?? []).reduce((n, child) => n + walk(child), 0);
  return (report.suites ?? []).reduce((n, suite) => n + walk(suite), 0);
}

export function planShards(tests, { shards, testsPerShard, maxShards }) {
  if (tests === 0) return 0;
  const wanted =
    shards === 'auto' ? Math.ceil(tests / testsPerShard) : Number.parseInt(String(shards), 10);
  if (!Number.isInteger(wanted) || wanted < 1) {
    throw new Error(`shards must be "auto" or a whole number >= 1, got "${shards}"`);
  }
  // Never more shards than tests (an empty shard fails), and auto stays under the cap.
  const capped = shards === 'auto' ? Math.min(wanted, maxShards) : wanted;
  return Math.min(capped, tests);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  if (report.errors?.length) {
    for (const e of report.errors) console.log(`::error::${e.message ?? JSON.stringify(e)}`);
    process.exit(1);
  }
  const tests = countTests(report);
  const shards = planShards(tests, {
    shards: process.env.SHARDS ?? 'auto',
    testsPerShard: Number(process.env.TESTS_PER_SHARD ?? 40),
    maxShards: Number(process.env.MAX_SHARDS ?? 8),
  });
  const matrix = JSON.stringify(Array.from({ length: shards }, (_, i) => i + 1));
  console.log(`${tests} test(s) -> ${shards} shard(s)`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `tests=${tests}\nshards=${shards}\nmatrix=${matrix}\n`,
    );
  }
}
