export function logStep(step, message, details) {
  if (process.env.LOG_VERBOSE?.trim().toLowerCase() !== 'true') return;
  console.log(`[${step}] ${message}`);
  if (details !== undefined) {
    console.log(`[${step}] vars:`, details);
  }
}

export function logStepOk(step, details) {
  if (process.env.LOG_VERBOSE?.trim().toLowerCase() !== 'true') return;
  console.log(`[${step}] ok`);
  if (details !== undefined) {
    console.log(`[${step}] result:`, details);
  }
}

export function logStepError(step, err, details) {
  const message = err instanceof Error ? err.message : String(err);
  const cause =
    err instanceof Error && err.cause
      ? ` | cause: ${err.cause.message ?? err.cause}`
      : '';

  console.error(`[${step}] FAILED: ${message}${cause}`);
  if (details !== undefined) {
    // In continuous runs, keep failure context small to avoid log spam / secrets.
    if (process.env.LOG_VERBOSE?.trim().toLowerCase() === 'true') {
      console.error(`[${step}] vars at failure:`, details);
    } else {
      const minimal = {
        countyCode: details?.countyCode,
        cookieName: details?.cookieName,
        durationMs: details?.durationMs,
      };
      console.error(`[${step}] context:`, minimal);
    }
  }
}
