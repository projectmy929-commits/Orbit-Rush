import assert from 'node:assert/strict';
import { fetchWithRetry, isRetryableFailure, retryOperation } from '../retry-logic.js';

assert.equal(isRetryableFailure(Object.assign(new Error('temporary'), { status: 503 })), true);
assert.equal(isRetryableFailure(Object.assign(new Error('missing'), { status: 404 })), false);

let calls = 0;
const delays = [];
const recovered = await retryOperation(async () => {
  calls++;
  if (calls < 3) throw Object.assign(new Error('temporary'), { status: 503 });
  return 'loaded';
}, {
  attempts: 3,
  baseDelayMs: 100,
  maxDelayMs: 500,
  sleep: async milliseconds => delays.push(milliseconds)
});
assert.equal(recovered, 'loaded');
assert.equal(calls, 3);
assert.deepEqual(delays, [100, 200]);

calls = 0;
await assert.rejects(() => retryOperation(async () => {
  calls++;
  throw Object.assign(new Error('not found'), { status: 404 });
}, { attempts: 5, sleep: async () => {} }), /not found/);
assert.equal(calls, 1, 'Non-transient failures must not be retried');

calls = 0;
await assert.rejects(() => retryOperation(async () => {
  calls++;
  throw Object.assign(new Error('still unavailable'), { status: 503 });
}, { attempts: 20, sleep: async () => {} }), /still unavailable/);
assert.equal(calls, 5, 'Retry attempts must be capped at five');

const originalFetch = globalThis.fetch;
try {
  calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return calls < 3 ? new Response('busy', { status: 503 }) : new Response('ok', { status: 200 });
  };
  const response = await fetchWithRetry('https://example.invalid/asset.glb', {}, {
    attempts: 3,
    timeoutMs: 1000,
    baseDelayMs: 0,
    maxDelayMs: 0,
    sleep: async () => {}
  });
  assert.equal(response.status, 200);
  assert.equal(calls, 3);

  calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new TypeError('network unavailable');
  };
  await assert.rejects(() => fetchWithRetry('https://example.invalid/offline', {}, {
    attempts: 2,
    timeoutMs: 1000,
    baseDelayMs: 0,
    maxDelayMs: 0,
    sleep: async () => {}
  }), /network unavailable/);
  assert.equal(calls, 2, 'Network failures should retry only within the configured attempt limit');
} finally {
  globalThis.fetch = originalFetch;
}

console.log('Lucknow Run retry QA PASS: transient retry, exponential backoff, non-retryable stop and five-attempt cap.');
