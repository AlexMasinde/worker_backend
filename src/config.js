import 'dotenv/config';
import os from 'node:os';
import path from 'node:path';

const REQUIRED_ENV = [
  'BASE_URL',
  'COUNTY_VERIFIED_COOKIE',
  'RECIPIENT_ID',
  'PAGE_TOKEN',
  'AWARD_PUBLIC_ID',
];

function loadConfig() {
  const values = {};
  const missing = [];

  for (const name of REQUIRED_ENV) {
    const value = process.env[name]?.trim();
    if (!value) {
      missing.push(name);
      values[name] = undefined;
    } else {
      values[name] = value;
    }
  }

  console.log('Environment variables:');
  for (const name of REQUIRED_ENV) {
    console.log(`  ${name}=${values[name] ?? '(missing)'}`);
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}`,
    );
  }

  const stepDelayMs = Number(process.env.STEP_DELAY_MS?.trim() || 4000);
  if (!Number.isFinite(stepDelayMs) || stepDelayMs < 0) {
    throw new Error('STEP_DELAY_MS must be a non-negative number of milliseconds');
  }

  const runDelayMs = Number(process.env.RUN_DELAY_MS?.trim() || 10000);
  if (!Number.isFinite(runDelayMs) || runDelayMs < 0) {
    throw new Error('RUN_DELAY_MS must be a non-negative number of milliseconds');
  }

  const workerId =
    process.env.WORKER_ID?.trim() ||
    os.hostname() ||
    `worker-${process.pid}`;

  const metricsDir = path.resolve(
    process.env.METRICS_DIR?.trim() || path.join(process.cwd(), 'metrics'),
  );

  console.log(`  STEP_DELAY_MS=${stepDelayMs}`);
  console.log(`  RUN_DELAY_MS=${runDelayMs}`);
  console.log(`  WORKER_ID=${workerId}`);
  console.log(`  METRICS_DIR=${metricsDir}`);

  return {
    baseUrl: values.BASE_URL.replace(/\/$/, ''),
    countyVerifiedCookie: values.COUNTY_VERIFIED_COOKIE,
    recipientId: values.RECIPIENT_ID,
    pageToken: values.PAGE_TOKEN,
    awardPublicId: values.AWARD_PUBLIC_ID,
    metricsDir,
    stepDelayMs,
    runDelayMs,
    workerId,
    hostname: os.hostname(),
  };
}

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(
    'Startup terminated:',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
}

export { config };
