// Installs RTK (Rust Token Killer, github.com/rtk-ai/rtk) for this runner and puts it on PATH.
// The default version's SHA-256 is pinned here, so a replaced release file fails the check.
// Env: RTK_VERSION, RUNNER_OS, RUNNER_ARCH, RUNNER_TEMP, GITHUB_PATH.
import {
  appendFileSync,
  chmodSync,
  mkdirSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export const PINNED = {
  '1.3.0': {
    'x86_64-unknown-linux-musl': 'cdef84131115926a1a9c42aa4ec24cdadfac430d757f90424d3c07876aa83163',
    'aarch64-unknown-linux-musl':
      '82c3f2e3e60dc11f7e2c55656ca262fd52108ebe521f5cd3cae90c6a17691dc9',
  },
};

export function targetFor(os, arch) {
  if (os !== 'Linux') throw new Error(`compact-output needs a Linux runner, not ${os}`);
  const target = { X64: 'x86_64-unknown-linux-musl', ARM64: 'aarch64-unknown-linux-musl' }[arch];
  if (!target) throw new Error(`no RTK build for runner architecture ${arch}`);
  return target;
}

export function checksumFrom(text, asset) {
  const line = text.split('\n').find((l) => l.trim().endsWith(`  ${asset}`));
  if (!line) throw new Error(`${asset} is not listed in checksums.txt`);
  return line.trim().split(/\s+/)[0];
}

function findBinary(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) {
      const found = findBinary(p);
      if (found) return found;
    } else if (entry === 'rtk') return p;
  }
  return null;
}

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (attempt === 3) throw new Error(`download failed (${res.status}): ${url}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const version = process.env.RTK_VERSION;
    const target = targetFor(process.env.RUNNER_OS, process.env.RUNNER_ARCH);
    const asset = `rtk-${target}.tar.gz`;
    const base = `https://github.com/rtk-ai/rtk/releases/download/v${version}`;
    let expected = PINNED[version]?.[target];
    if (!expected) {
      console.log(
        `::warning::RTK ${version} isn't pinned here; checking it against the release's own checksums.txt.`,
      );
      expected = checksumFrom((await download(`${base}/checksums.txt`)).toString(), asset);
    }
    const tarball = await download(`${base}/${asset}`);
    const actual = createHash('sha256').update(tarball).digest('hex');
    if (actual !== expected)
      throw new Error(`SHA-256 mismatch for ${asset}: expected ${expected}, got ${actual}`);

    const dir = join(process.env.RUNNER_TEMP, 'rtk');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, asset), tarball);
    execFileSync('tar', ['-xzf', join(dir, asset), '-C', dir]);
    const bin = findBinary(dir);
    if (!bin) throw new Error(`no rtk binary inside ${asset}`);
    chmodSync(bin, 0o755);
    appendFileSync(process.env.GITHUB_PATH, `${join(bin, '..')}\n`);
    console.log(execFileSync(bin, ['--version']).toString().trim(), `(${asset}, sha256 ok)`);
  } catch (err) {
    console.log(`::error::${err.message}`);
    process.exit(1);
  }
}
