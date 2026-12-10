// Plan-to-tests traceability: checks a Markdown test plan against the tests Playwright lists.
//   node trace.mjs <list.json> <plan.md>
// Env: COMPACT ("true" prints one line per gap), TITLE, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY.
//
// A plan is any Markdown table with a "File" column (optional: ID, Behaviour, Level, Tag). A row is a
// Playwright row when its Level says E2E or Playwright, or its file is one Playwright lists. Each
// Playwright row needs at least one listed test in its file (and with its tag, if it has one). Spec
// files no row mentions are "unplanned". Other rows (unit, static...) are reported as not checked.
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const clean = (cell) => cell.replace(/`/g, '').trim();
const norm = (p) => p.replace(/\\/g, '/').replace(/^\.\//, '');

export function parsePlan(md) {
  const rows = [];
  let header = null;
  for (const raw of md.split('\n')) {
    const line = raw.trim();
    if (!line.startsWith('|')) {
      header = null;
      continue;
    }
    const cells = line
      .replace(/^\||\|$/g, '')
      .split('|')
      .map(clean);
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue; // separator
    if (!header) {
      const lower = cells.map((c) => c.toLowerCase());
      if (lower.includes('file')) header = lower;
      continue;
    }
    const get = (name) => cells[header.indexOf(name)] ?? '';
    rows.push({
      id: get('id') || `row ${rows.length + 1}`,
      behaviour: get('behaviour') || get('behavior') || '',
      level: get('level'),
      files: get('file')
        .split(/[,\s]+/)
        .map(norm)
        .filter((f) => /\.\w+$/.test(f)),
      tags: [...get('tag').matchAll(/@([\w-]+)/g)].map((m) => m[1].toLowerCase()),
    });
  }
  return rows;
}

export function listTests(report) {
  const testDir = report.config?.projects?.[0]?.testDir ?? report.config?.rootDir ?? '';
  const tests = [];
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      tests.push({
        file: norm(join(testDir, spec.file)),
        title: spec.title,
        tags: (spec.tags ?? []).map((t) => t.replace(/^@/, '').toLowerCase()),
      });
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report.suites ?? []) walk(suite);
  return tests;
}

// "tests/a.spec.ts" matches /repo/pkg/tests/a.spec.ts, but not /repo/pkg/other-tests/a.spec.ts.
export const matches = (abs, rowFile) => abs === rowFile || abs.endsWith(`/${rowFile}`);

export function trace(rows, tests) {
  const specFiles = [...new Set(tests.map((t) => t.file))];
  const result = rows.map((row) => {
    const listed = row.files.some((f) => specFiles.some((s) => matches(s, f)));
    const e2e = /e2e|playwright/i.test(row.level);
    if (!e2e && !listed) return { ...row, status: 'not-checked', count: 0 };
    const inFiles = tests.filter((t) => row.files.some((f) => matches(t.file, f)));
    if (inFiles.length === 0) return { ...row, status: 'missing-file', count: 0 };
    const tagged = row.tags.length
      ? inFiles.filter((t) => t.tags.some((tag) => row.tags.includes(tag)))
      : inFiles;
    return { ...row, status: tagged.length ? 'covered' : 'missing-tag', count: tagged.length };
  });
  const planned = rows.flatMap((r) => r.files);
  const unplanned = specFiles.filter((s) => !planned.some((f) => matches(s, f)));
  const count = (s) => result.filter((r) => r.status === s).length;
  return {
    rows: result,
    unplanned,
    covered: count('covered'),
    missing: count('missing-file') + count('missing-tag'),
    notChecked: count('not-checked'),
  };
}

const LABEL = {
  covered: 'covered',
  'missing-file': 'MISSING: no tests in file',
  'missing-tag': 'MISSING: no test with tag',
  'not-checked': 'not a Playwright row',
};

export function markdown(t, { title = 'Test plan' } = {}) {
  const status = t.missing || t.unplanned.length ? 'GAPS' : 'TRACED';
  const lines = [
    `### ${title}: plan ${status}`,
    '',
    `${t.covered} covered, ${t.missing} missing, ${t.unplanned.length} unplanned file(s), ${t.notChecked} not checked.`,
    '',
    '| ID | Behaviour | File | Tag | Tests | Status |',
    '| --- | --- | --- | --- | --: | --- |',
    ...t.rows.map(
      (r) =>
        `| ${r.id} | ${r.behaviour.replace(/\|/g, '/')} | ${r.files.map((f) => `\`${f}\``).join(', ')} | ${r.tags.map((x) => `@${x}`).join(' ')} | ${r.count} | ${LABEL[r.status]} |`,
    ),
  ];
  if (t.unplanned.length) {
    lines.push('', '**Unplanned spec files** (no plan row covers them)', '');
    lines.push(...t.unplanned.map((f) => `- \`${f}\``));
  }
  return `${lines.join('\n')}\n`;
}

// One line per gap, for agents reading the log.
export function compact(t) {
  const gaps = [
    ...t.rows
      .filter((r) => r.status.startsWith('missing'))
      .map(
        (r) =>
          `${r.id} ${r.status} ${r.files.join(',')}${r.tags.length ? ` @${r.tags.join(',@')}` : ''}`,
      ),
    ...t.unplanned.map((f) => `unplanned ${f}`),
  ];
  return [
    `plan: ${t.covered} covered, ${t.missing} missing, ${t.unplanned.length} unplanned`,
    ...gaps,
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const rows = parsePlan(readFileSync(process.argv[3], 'utf8'));
    if (!rows.length) throw new Error(`no table with a "File" column in ${process.argv[3]}`);
    const t = trace(rows, listTests(JSON.parse(readFileSync(process.argv[2], 'utf8'))));
    const root = process.cwd().replace(/\\/g, '/');
    t.unplanned = t.unplanned.map((f) => (f.startsWith(`${root}/`) ? f.slice(root.length + 1) : f));
    console.log(
      process.env.COMPACT === 'true' ? compact(t) : markdown(t, { title: process.env.TITLE }),
    );
    const out = `plan_covered=${t.covered}\nplan_missing=${t.missing}\nplan_unplanned=${t.unplanned.length}\n`;
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, out);
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown(t, { title: process.env.TITLE }));
    }
  } catch (err) {
    console.log(`::error::Test plan: ${err.message}`);
    process.exit(1);
  }
}
