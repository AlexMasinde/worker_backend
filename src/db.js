import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { config } from './config.js';
import { logStep, logStepError } from './logger.js';

/** @type {mysql.Pool | null} */
let pool = null;

export function getPool() {
  if (!pool) {
    const sslConfig =
      config.databaseSsl === false
        ? false
        : {
            rejectUnauthorized: config.databaseSslRejectUnauthorized,
            ...(config.databaseSslServername
              ? { servername: config.databaseSslServername }
              : {}),
            ...(config.databaseSslCa ? { ca: config.databaseSslCa } : {}),
          };

    pool = mysql.createPool({
      host: config.database.host,
      port: config.database.port,
      user: config.database.user,
      password: config.database.password,
      database: config.database.database,
      allowPublicKeyRetrieval: config.databaseAllowPublicKeyRetrieval,
      connectionLimit: 2,
      waitForConnections: true,
      // Explicit SSL mode:
      // - false: plain TCP (local/dev)
      // - object: TLS settings (online/DO managed MySQL)
      ssl: sslConfig,
      multipleStatements: true,
      timezone: 'Z',
    });
  }
  return pool;
}

/** Applies sql/schema.sql (idempotent CREATE IF NOT EXISTS). */
export async function initDb() {
  const schemaPath = path.join(process.cwd(), 'sql', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  const connection = await getPool().getConnection();
  try {
    await connection.query(sql);
    logStep('db', 'schema ready (mysql)', {
      host: config.database.host,
      port: config.database.port,
      database: config.database.database,
      user: config.database.user,
      workerId: config.workerId,
      ssl: config.databaseSsl !== false,
    });
  } finally {
    connection.release();
  }
}

/**
 * Upserts worker heartbeat and records one run attempt.
 * Counters on `workers` are updated atomically for live success/failure rates.
 */
export async function recordRunAttempt({
  workerId,
  hostname,
  startedAt,
  success,
  failedStep = null,
  errorMessage = null,
  countyCode = null,
  deviceId = null,
  durationMs,
}) {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();

    await connection.execute(
      `INSERT INTO workers (worker_id, hostname, last_seen_at, success_count, failure_count)
       VALUES (?, ?, UTC_TIMESTAMP(), 0, 0)
       ON DUPLICATE KEY UPDATE
         hostname = VALUES(hostname),
         last_seen_at = UTC_TIMESTAMP()`,
      [workerId, hostname],
    );

    if (success) {
      await connection.execute(
        `UPDATE workers
         SET success_count = success_count + 1,
             last_seen_at = UTC_TIMESTAMP()
         WHERE worker_id = ?`,
        [workerId],
      );
    } else {
      await connection.execute(
        `UPDATE workers
         SET failure_count = failure_count + 1,
             last_seen_at = UTC_TIMESTAMP()
         WHERE worker_id = ?`,
        [workerId],
      );
    }

    const [result] = await connection.execute(
      `INSERT INTO runs (
         worker_id, started_at, finished_at, success,
         failed_step, error_message, county_code, device_id, duration_ms
       ) VALUES (?, ?, UTC_TIMESTAMP(), ?, ?, ?, ?, ?, ?)`,
      [
        workerId,
        toMysqlDateTime(startedAt),
        success ? 1 : 0,
        failedStep,
        errorMessage,
        countyCode,
        deviceId,
        durationMs,
      ],
    );

    await connection.commit();
    return result.insertId;
  } catch (err) {
    await connection.rollback();
    logStepError('db', err, { workerId, success });
    throw err;
  } finally {
    connection.release();
  }
}

export async function fetchWorkerStats() {
  const [rows] = await getPool().query(
    `SELECT * FROM worker_success_rates ORDER BY last_seen_at DESC`,
  );
  return rows;
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

function toMysqlDateTime(date) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

/** Pulls step tag like "1.visit" from error messages when present. */
export function extractFailedStep(err) {
  const message = err instanceof Error ? err.message : String(err);
  const match = message.match(/\[(\d+[a-z]?\.[a-z0-9\-]+)\]/i);
  return match?.[1] ?? 'unknown';
}
