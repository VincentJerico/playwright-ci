// Planted failures for the pipeline's self-tests. These must make the pipeline fail; see ci.yml.
import { defineConfig } from '@playwright/test';
import base from './playwright.config.mjs';

export default defineConfig({
  ...base,
  testDir: './selftest',
  retries: 1,
});
