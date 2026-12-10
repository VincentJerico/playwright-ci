// Exports extra environment variables and selected secrets for the test steps, via $GITHUB_ENV.
//   ENV_LINES     one KEY=value per line (not for secrets)
//   SECRET_LINES  one per line: NAME, or ENV_NAME=SECRET_NAME to rename
//   SECRETS_JSON  toJSON(secrets) from the workflow (needs `secrets: inherit` on the calling job)
// Only the listed secrets are exported. Names are printed, values never are.
import { appendFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED = /^(PATH|GITHUB_\w*|RUNNER_\w*|ACTIONS_\w*)$/;

const lines = (text) =>
  (text ?? '')
    .split('\n')
    .map((l) => l.replace(/\r$/, ''))
    .filter((l) => l.trim() !== '' && !l.trim().startsWith('#'));

export function checkName(name) {
  if (!NAME.test(name)) throw new Error(`"${name}" is not a valid environment variable name`);
  if (RESERVED.test(name))
    throw new Error(`"${name}" is reserved by GitHub Actions and can't be set`);
  return name;
}

export function parseEnvLines(text) {
  return lines(text).map((line) => {
    const eq = line.indexOf('=');
    if (eq < 1) throw new Error(`env line must be KEY=value, got "${line.trim()}"`);
    return { name: checkName(line.slice(0, eq).trim()), value: line.slice(eq + 1) };
  });
}

export function parseSecretLines(text) {
  return lines(text).map((line) => {
    const [name, secret = name] = line.split('=').map((s) => s.trim());
    if (!NAME.test(secret)) throw new Error(`"${secret}" is not a valid secret name`);
    return { name: checkName(name), secret };
  });
}

// GitHub's multi-line syntax for $GITHUB_ENV, with a delimiter that can't appear in the value.
export function envBlock(name, value) {
  let delimiter;
  do delimiter = `EOF_${randomBytes(12).toString('hex')}`;
  while (value.includes(delimiter));
  return `${name}<<${delimiter}\n${value}\n${delimiter}\n`;
}

export function resolveSecrets(wanted, given) {
  // Secret names are case-insensitive on GitHub, and the secrets context may hold them in lowercase.
  const secrets = Object.fromEntries(Object.entries(given).map(([k, v]) => [k.toUpperCase(), v]));
  wanted = wanted.map((w) => ({ ...w, secret: w.secret.toUpperCase() }));
  const missing = wanted.filter(({ secret }) => !secrets[secret]);
  if (missing.length) {
    throw new Error(
      `secret(s) not available: ${missing.map((m) => m.secret).join(', ')}. ` +
        'Add `secrets: inherit` to the calling job and check the secret exists. ' +
        'Secrets are never passed to pull requests from forks.',
    );
  }
  return wanted.map(({ name, secret }) => ({ name, value: secrets[secret] }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const vars = parseEnvLines(process.env.ENV_LINES);
    const wanted = parseSecretLines(process.env.SECRET_LINES);
    const secrets = wanted.length
      ? resolveSecrets(wanted, JSON.parse(process.env.SECRETS_JSON || '{}'))
      : [];
    const all = [...vars, ...secrets];
    const dupes = all.map((v) => v.name).filter((n, i, a) => a.indexOf(n) !== i);
    if (dupes.length) throw new Error(`set more than once: ${[...new Set(dupes)].join(', ')}`);
    for (const { value } of secrets) {
      for (const part of value.split('\n')) if (part) console.log(`::add-mask::${part}`);
    }
    for (const { name, value } of all)
      appendFileSync(process.env.GITHUB_ENV, envBlock(name, value));
    console.log(
      `Exported ${vars.length} variable(s) and ${secrets.length} secret(s): ${all.map((v) => v.name).join(', ')}`,
    );
  } catch (err) {
    console.log(`::error::${err.message}`);
    process.exit(1);
  }
}
