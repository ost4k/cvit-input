import test from 'node:test';

test('the package entry point loads without browser globals', async () => {
  await import('@cvit/input');
});
