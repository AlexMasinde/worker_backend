import 'dotenv/config';
import os from 'node:os';

const REQUIRED_ENV = [
  'BASE_URL',
  'COUNTY_VERIFIED_COOKIE',
  'RECIPIENT_ID',
  'PAGE_TOKEN',
  'AWARD_PUBLIC_ID',
  'DATABASE_HOST',
  'DATABASE_PORT',
  'DATABASE_USER',
  'DATABASE_PASSWORD',
  'DATABASE_NAME',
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
    if (name === 'DATABASE_PASSWORD') {
      console.log(
        `  DATABASE_PASSWORD=${values[name] ? '***' : '(missing)'}`,
      );
    } else {
      console.log(`  ${name}=${values[name] ?? '(missing)'}`);
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}`,
    );
  }

  const databasePort = Number(values.DATABASE_PORT);
  if (!Number.isInteger(databasePort) || databasePort < 1) {
    throw new Error('DATABASE_PORT must be a positive integer');
  }

  const stepDelayMs = Number(process.env.STEP_DELAY_MS?.trim() || 3000);
  if (!Number.isFinite(stepDelayMs) || stepDelayMs < 0) {
    throw new Error('STEP_DELAY_MS must be a non-negative number of milliseconds');
  }

  const runDelayMs = Number(process.env.RUN_DELAY_MS?.trim() || 5000);
  if (!Number.isFinite(runDelayMs) || runDelayMs < 0) {
    throw new Error('RUN_DELAY_MS must be a non-negative number of milliseconds');
  }

  const workerId =
    process.env.WORKER_ID?.trim() ||
    os.hostname() ||
    `worker-${process.pid}`;

  const nodeEnv = process.env.NODE_ENV?.trim().toLowerCase() || 'development';
  const sslRaw = process.env.DATABASE_SSL?.trim().toLowerCase();
  const rejectUnauthorizedRaw = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED
    ?.trim()
    .toLowerCase();

  // Default behavior:
  // - local/dev: no SSL required
  // - production: SSL required
  // You can override with DATABASE_SSL=true/false explicitly.
  const databaseSsl =
    sslRaw === undefined || sslRaw === ''
      ? nodeEnv === 'production'
      : sslRaw === 'true';

  // Default to strict cert verification only when SSL is enabled and we're in production.
  // Override with DATABASE_SSL_REJECT_UNAUTHORIZED=true/false.
  const databaseSslRejectUnauthorized =
    rejectUnauthorizedRaw === undefined || rejectUnauthorizedRaw === ''
      ? databaseSsl && nodeEnv === 'production'
      : rejectUnauthorizedRaw === 'true';
  const allowPublicKeyRetrievalRaw = process.env.DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL
    ?.trim()
    .toLowerCase();
  const databaseAllowPublicKeyRetrieval =
    allowPublicKeyRetrievalRaw === undefined || allowPublicKeyRetrievalRaw === ''
      ? !databaseSsl
      : allowPublicKeyRetrievalRaw === 'true';
  const databaseSslServername = process.env.DATABASE_SSL_SERVERNAME?.trim();
  const databaseSslCa = process.env.DATABASE_SSL_CA?.trim();

  console.log(`  STEP_DELAY_MS=${stepDelayMs}`);
  console.log(`  RUN_DELAY_MS=${runDelayMs}`);
  console.log(`  WORKER_ID=${workerId}`);
  console.log(`  NODE_ENV=${nodeEnv}`);
  console.log(`  DATABASE_SSL=${databaseSsl}`);
  console.log(
    `  DATABASE_SSL_REJECT_UNAUTHORIZED=${databaseSslRejectUnauthorized}`,
  );
  console.log(
    `  DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL=${databaseAllowPublicKeyRetrieval}`,
  );
  console.log(
    `  DATABASE_SSL_SERVERNAME=${databaseSslServername ?? '(not set)'}`,
  );
  console.log(`  DATABASE_SSL_CA=${databaseSslCa ? '(set)' : '(not set)'}`);

  return {
    baseUrl: values.BASE_URL.replace(/\/$/, ''),
    countyVerifiedCookie: values.COUNTY_VERIFIED_COOKIE,
    recipientId: values.RECIPIENT_ID,
    pageToken: values.PAGE_TOKEN,
    awardPublicId: values.AWARD_PUBLIC_ID,
    database: {
      host: values.DATABASE_HOST,
      port: databasePort,
      user: values.DATABASE_USER,
      password: values.DATABASE_PASSWORD,
      database: values.DATABASE_NAME,
    },
    databaseSsl,
    databaseSslRejectUnauthorized,
    databaseAllowPublicKeyRetrieval,
    databaseSslServername,
    databaseSslCa,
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
