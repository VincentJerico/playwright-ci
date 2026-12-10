// Turns a merged Playwright JSON report into a job summary and job outputs.
//   node summary.mjs <results.json>
// Writes passed, failed, flaky, skipped and duration_s to $GITHUB_OUTPUT, and a Markdown summary to
// $GITHUB_STEP_SUMMARY.
import { appendFileSync, readFileSync } from 'node:fs';

// First line of the first error in a test's attempts, without terminal colours, at most 200 chars.
export function firstError(results = []) {
  const msg = results.flatMap((r) => r.errors ?? (r.error ? [r.error] : []))[0]?.message;
  if (!msg) return '';
  const line =
    msg
      .replace(/\u001b\[[0-9;]*m/g, '')
      .split('\n')
      .find((l) => l.trim()) ?? '';
  return line.trim().length > 200 ? `${line.trim().slice(0, 197)}...` : line.trim();
}

export function collect(report) {
  const tests = [];
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        tests.push({
          title: spec.title,
          file: spec.file,
          line: spec.line,
          project: t.projectName,
          status: t.status,
          duration: (t.results ?? []).reduce((ms, r) => ms + (r.duration ?? 0), 0),
          attempts: (t.results ?? []).length,
          error: t.status === 'unexpected' ? firstError(t.results) : '',
        });
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report.suites ?? []) walk(suite);
  const s = report.stats ?? {};
  return {
    tests,
    passed: s.expected ?? 0,
    failed: s.unexpected ?? 0,
    flaky: s.flaky ?? 0,
    skipped: s.skipped ?? 0,
    durationS: Math.round((s.duration ?? 0) / 100) / 10,
  };
}

export function markdown(r, { title = 'Playwright' } = {}) {
  const where = (t) => `\`${t.file}:${t.line}\` ${t.title}${t.project ? ` (${t.project})` : ''}`;
  const status = r.failed > 0 ? 'FAILED' : r.flaky > 0 ? 'FLAKY' : 'PASSED';
  const lines = [
    `### ${title}: ${status}`,
    '',
    '| Passed | Failed | Flaky | Skipped | Reported duration |',
    '| --: | --: | --: | --: | --: |',
    `| ${r.passed} | ${r.failed} | ${r.flaky} | ${r.skipped} | ${r.durationS} s |`,
  ];
  const failed = r.tests.filter((t) => t.status === 'unexpected');
  const flaky = r.tests.filter((t) => t.status === 'flaky');
  if (failed.length) {
    lines.push('', '**Failed**', '');
    lines.push(
      ...failed.map((t) => `- ${where(t)}${t.error ? `: ${t.error.replace(/[|`]/g, '')}` : ''}`),
    );
  }
  if (flaky.length) {
    lines.push('', '**Flaky** (failed, then passed on retry)', '');
    lines.push(...flaky.map((t) => `- ${where(t)}, ${t.attempts} attempts`));
  }
  const slowest = [...r.tests].sort((a, b) => b.duration - a.duration).slice(0, 5);
  if (slowest.length) {
    lines.push('', '**Slowest tests**', '', '| Test | Time |', '| --- | --: |');
    lines.push(...slowest.map((t) => `| ${where(t)} | ${(t.duration / 1000).toFixed(1)} s |`));
  }
  return `${lines.join('\n')}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = collect(JSON.parse(readFileSync(process.argv[2], 'utf8')));
  const out = `passed=${r.passed}\nfailed=${r.failed}\nflaky=${r.flaky}\nskipped=${r.skipped}\nduration_s=${r.durationS}\n`;
  process.stdout.write(out);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, out);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown(r, { title: process.env.TITLE }));
  }
}
