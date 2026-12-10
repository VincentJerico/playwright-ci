// The 24 example tests plus the planted failure, run across several shards: the failure must
// survive the shard merge and fail the gate. See ci.yml (selftest-sharded-failing).
import { defineConfig } from '@playwright/test';
import base from './playwright.config.mjs';

export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: ['tests/**/*.spec.mjs', 'selftest/planted.spec.mjs'],
  grepInvert: /@flaky|@env/,
});
