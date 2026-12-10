import { test, expect } from '@playwright/test';

// Run by ci.yml with env: EXAMPLE_GREETING=hello world=1 and secret-env: EXAMPLE_TOKEN=GITHUB_TOKEN.
test('extra env and secrets reach the tests @env', () => {
  expect(process.env.EXAMPLE_GREETING).toBe('hello world=1');
  // Check the secret arrived without ever printing it.
  expect(process.env.EXAMPLE_TOKEN?.length ?? 0).toBeGreaterThan(10);
});
