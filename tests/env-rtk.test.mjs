import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkName,
  envBlock,
  parseEnvLines,
  parseSecretLines,
  resolveSecrets,
} from '../scripts/export-env.mjs';
import { PINNED, checksumFrom, targetFor } from '../scripts/install-rtk.mjs';
import { firstError } from '../scripts/summary.mjs';

test('env lines: KEY=value, value may contain "=", blanks and comments skipped', () => {
  assert.deepEqual(parseEnvLines('A=1\n\n# note\nB=x=y\r\nC='), [
    { name: 'A', value: '1' },
    { name: 'B', value: 'x=y' },
    { name: 'C', value: '' },
  ]);
  assert.throws(() => parseEnvLines('novalue'), /KEY=value/);
  assert.throws(() => parseEnvLines('=1'), /KEY=value/);
});

test('reserved and malformed names are rejected', () => {
  for (const bad of ['PATH', 'GITHUB_TOKEN', 'RUNNER_TEMP', 'ACTIONS_X', '1A', 'A-B', 'A B']) {
    assert.throws(() => checkName(bad));
  }
  assert.equal(checkName('BASE_URL'), 'BASE_URL');
});

test('secret lines: same name or ENV_NAME=SECRET_NAME', () => {
  assert.deepEqual(parseSecretLines('API_KEY\nTOKEN = GITHUB_TOKEN'), [
    { name: 'API_KEY', secret: 'API_KEY' },
    { name: 'TOKEN', secret: 'GITHUB_TOKEN' },
  ]);
  assert.throws(() => parseSecretLines('GITHUB_TOKEN'), /reserved/);
  assert.throws(() => parseSecretLines('X=bad-name'), /not a valid secret name/);
});

test('secrets resolve case-insensitively, only the listed ones, and missing ones fail clearly', () => {
  const given = { github_token: 'ghs_abc', OTHER: 'nope' };
  assert.deepEqual(resolveSecrets([{ name: 'T', secret: 'GITHUB_TOKEN' }], given), [
    { name: 'T', value: 'ghs_abc' },
  ]);
  assert.throws(
    () => resolveSecrets([{ name: 'K', secret: 'API_KEY' }], given),
    /not available: API_KEY.*secrets: inherit/,
  );
});

test('envBlock uses a delimiter that does not occur in the value', () => {
  const block = envBlock('MULTI', 'line one\nline two');
  const [head, ...rest] = block.trimEnd().split('\n');
  const delimiter = head.split('<<')[1];
  assert.equal(head, `MULTI<<${delimiter}`);
  assert.equal(rest.at(-1), delimiter);
  assert.equal(rest.slice(0, -1).join('\n'), 'line one\nline two');
});

test('RTK target per runner; non-Linux and unknown arch are refused', () => {
  assert.equal(targetFor('Linux', 'X64'), 'x86_64-unknown-linux-musl');
  assert.equal(targetFor('Linux', 'ARM64'), 'aarch64-unknown-linux-musl');
  assert.throws(() => targetFor('macOS', 'ARM64'), /Linux/);
  assert.throws(() => targetFor('Linux', 'ARM'), /architecture/);
});

test('the default RTK version is pinned for both Linux targets', () => {
  for (const target of ['x86_64-unknown-linux-musl', 'aarch64-unknown-linux-musl']) {
    assert.match(PINNED['1.3.0'][target], /^[0-9a-f]{64}$/);
  }
});

test('checksumFrom picks the exact asset line', () => {
  const text =
    'aaa  rtk-oss-x86_64-unknown-linux-musl.tar.gz\nbbb  rtk-x86_64-unknown-linux-musl.tar.gz\n';
  assert.equal(checksumFrom(text, 'rtk-x86_64-unknown-linux-musl.tar.gz'), 'bbb');
  assert.throws(() => checksumFrom(text, 'rtk-nope.tar.gz'), /not listed/);
});

test('firstError strips colours and keeps the first non-empty line', () => {
  const results = [
    {
      errors: [
        { message: '\u001b[31mError: expect(locator).toHaveText()\u001b[39m\n\nExpected: "x"' },
      ],
    },
  ];
  assert.equal(firstError(results), 'Error: expect(locator).toHaveText()');
  assert.equal(firstError([{ error: { message: 'boom' } }]), 'boom');
  assert.equal(firstError([]), '');
  assert.equal(firstError([{ errors: [{ message: 'x'.repeat(300) }] }]).length, 200);
});
