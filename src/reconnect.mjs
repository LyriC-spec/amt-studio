const delays = [2000, 5000, 10000];

export function retryDelay({enabled, connectedBefore, attempt, code, manual}) {
  if (!enabled || manual || !connectedBefore || !Number.isInteger(attempt)) return null;
  if (!['NETWORK', 'TIMEOUT', 'DISCONNECTED'].includes(code)) return null;
  return delays[attempt] ?? null;
}

export function networkCode(code) {
  if (code === 'ETIMEDOUT') return 'TIMEOUT';
  if (['ECONNRESET','EPIPE','EHOSTUNREACH','EAI_AGAIN','ENETUNREACH','ECONNREFUSED'].includes(code)) return 'NETWORK';
  return code;
}
