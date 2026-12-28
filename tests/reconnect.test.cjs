const { test } = require('node:test');
const assert = require('node:assert/strict');

let retryDelay;
test.before(async () => {
  ({ retryDelay } = await import('../src/reconnect.mjs'));
});

const codes = ['NETWORK', 'TIMEOUT', 'DISCONNECTED'];
const delays = [[0, 2000], [1, 5000], [2, 10000]];

test('reconnects after unexpected drop with backoff', () => {
  for (const code of codes) {
    for (const [attempt, ms] of delays) {
      assert.equal(
        retryDelay({ enabled: true, connectedBefore: true, attempt, code, manual: false }),
        ms, `${code} attempt ${attempt} -> ${ms} ms`);
    }
  }
});

test('returns null when reconnect is not allowed', () => {
  const bad = [
    { enabled: false, connectedBefore: true, attempt: 0, code: 'NETWORK', manual: false },
    { enabled: true, connectedBefore: false, attempt: 0, code: 'NETWORK', manual: false },
    { enabled: true, connectedBefore: true, attempt: 0, code: 'NETWORK', manual: true },
    { enabled: true, connectedBefore: true, attempt: 0, code: 'AUTHENTICATION', manual: false },
    { enabled: true, connectedBefore: true, attempt: 0, code: 'CERTIFICATE', manual: false },
    { enabled: true, connectedBefore: true, attempt: 0, code: 'SESSION_BUSY', manual: false },
    { enabled: true, connectedBefore: true, attempt: 0, manual: false },
    { enabled: true, connectedBefore: true, attempt: 3, code: 'NETWORK', manual: false },
    { enabled: true, connectedBefore: true, attempt: 7, code: 'TIMEOUT', manual: false },
  ];
  for (const args of bad) assert.equal(retryDelay(args), null, JSON.stringify(args));
});
