import { spawnSync } from 'node:child_process';
const commands = [
  ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.test.json'],
  ['--require', './tests/register.cjs', '--test', ...['giftCertificates', 'existingScheduler', 'weekendBooking', 'zipRouting', 'publicBookingContract'].map(name => `.test-dist/tests/${name}.test.js`)],
  ['--test', 'tests/giftRegistry.test.mjs'],
  ['node_modules/eslint/bin/eslint.js', 'lib/gifts', 'app/api/gifts', 'app/(marketing)/gift', 'tests/giftCertificates.test.ts', 'tests/giftRegistry.test.mjs', 'scripts/check-gifts.mjs', 'scripts/gifts-register.mjs'],
];
for (const args of commands) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (result.error || result.status !== 0) process.exit(result.status || 1);
}
