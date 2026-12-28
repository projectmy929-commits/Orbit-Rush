const RETRYABLE_HTTP_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

export function isRetryableFailure(error) {
  if (!error || error.retryable === false) return false;
  const status = Number(error.status ?? error.response?.status);
  if (Number.isInteger(status) && status > 0) return RETRYABLE_HTTP_STATUS.has(status);
  return error.name === 'AbortError' || error instanceof TypeError;
}

const defaultSleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

export async function retryOperation(operation, options = {}) {
  const requestedAttempts = Number(options.attempts ?? 3);
  const attempts = Number.isFinite(requestedAttempts)
    ? Math.max(1, Math.min(5, Math.floor(requestedAttempts)))
    : 3;
  const baseDelayMs = Math.max(0, Number(options.baseDelayMs ?? 200) || 0);
  const maxDelayMs = Math.max(baseDelayMs, Number(options.maxDelayMs ?? 1600) || 0);
  const shouldRetry = typeof options.shouldRetry === 'function' ? options.shouldRetry : isRetryableFailure;
  const sleep = typeof options.sleep === 'function' ? options.sleep : defaultSleep;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation(attempt);
    } catch (error) {
      if (attempt >= attempts || !shouldRetry(error)) throw error;
      try {
        options.onRetry?.(error, attempt, attempts);
      } catch {
        // Diagnostic callbacks must not interrupt the bounded retry sequence.
      }
      const delay = Math.min(maxDelayMs, baseDelayMs * (2 ** (attempt - 1)));
      await sleep(delay, attempt, error);
    }
  }
  throw new Error('Retry operation exited without a result');
}

export async function fetchWithRetry(input, init = {}, options = {}) {
  const timeoutMs = Math.max(500, Math.min(60000, Number(options.timeoutMs ?? 15000) || 15000));
  const { timeoutMs: _timeout, ...retryOptions } = options;

  return retryOperation(async () => {
    const controller = new AbortController();
    const externalSignal = init.signal;
    const abortFromCaller = () => controller.abort(externalSignal.reason);
    if (externalSignal?.aborted) controller.abort(externalSignal.reason);
    else externalSignal?.addEventListener('abort', abortFromCaller, { once: true });

    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(input, { ...init, signal: controller.signal });
      if (RETRYABLE_HTTP_STATUS.has(response.status)) {
        const error = new Error('Temporary HTTP response ' + response.status);
        error.status = response.status;
        throw error;
      }
      return response;
    } catch (error) {
      if (externalSignal?.aborted) {
        error.retryable = false;
        throw error;
      }
      if (controller.signal.aborted) {
        const timeoutError = new Error('Request timed out after ' + timeoutMs + ' ms');
        timeoutError.name = 'AbortError';
        throw timeoutError;
      }
      throw error;
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', abortFromCaller);
    }
  }, retryOptions);
}
