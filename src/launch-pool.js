import 'dotenv/config';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');
const workerEntry = path.join(__dirname, 'index.js');

const workerCount = Number(process.env.WORKER_COUNT?.trim() || 50);
if (!Number.isInteger(workerCount) || workerCount < 1) {
  console.error('WORKER_COUNT must be a positive integer');
  process.exit(1);
}

const staggerMs = Number(process.env.WORKER_STAGGER_MS?.trim() || 200);
if (!Number.isFinite(staggerMs) || staggerMs < 0) {
  console.error('WORKER_STAGGER_MS must be a non-negative number');
  process.exit(1);
}

const metricsDir = path.resolve(
  process.env.METRICS_DIR?.trim() || path.join(rootDir, 'metrics'),
);
fs.mkdirSync(metricsDir, { recursive: true });

const summaryFile = path.join(metricsDir, 'summary.json');
const children = new Map();
let shuttingDown = false;

function readSummary() {
  if (!fs.existsSync(summaryFile)) {
    return { success: 0, failure: 0, total: 0 };
  }
  try {
    const data = JSON.parse(fs.readFileSync(summaryFile, 'utf8'));
    return {
      success: Number(data.success || 0),
      failure: Number(data.failure || 0),
      total: Number(data.success || 0) + Number(data.failure || 0),
      updatedAt: data.updatedAt ?? null,
    };
  } catch {
    return { success: 0, failure: 0, total: 0 };
  }
}

function printPoolStatus(extra = '') {
  const summary = readSummary();
  const alive = [...children.values()].filter((c) => c.exitCode === null).length;
  console.log(
    `[pool] alive=${alive}/${workerCount} success=${summary.success} failure=${summary.failure} total=${summary.total}${extra ? ` ${extra}` : ''}`,
  );
}

function spawnWorker(index) {
  const workerId = `local-${String(index).padStart(2, '0')}`;
  const child = spawn(process.execPath, [workerEntry], {
    cwd: rootDir,
    env: {
      ...process.env,
      METRICS_DIR: metricsDir,
      WORKER_ID: workerId,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const prefix = `[${workerId}]`;

  child.stdout.on('data', (buf) => {
    const text = buf.toString();
    for (const line of text.split(/\r?\n/)) {
      if (line.trim()) console.log(`${prefix} ${line}`);
    }
  });

  child.stderr.on('data', (buf) => {
    const text = buf.toString();
    for (const line of text.split(/\r?\n/)) {
      if (line.trim()) console.error(`${prefix} ${line}`);
    }
  });

  child.on('exit', (code, signal) => {
    console.log(
      `${prefix} exited code=${code ?? 'null'} signal=${signal ?? 'null'}`,
    );
    if (!shuttingDown) printPoolStatus('(worker exited)');
  });

  children.set(workerId, child);
  console.log(`[pool] started ${workerId} pid=${child.pid}`);
}

async function startAll() {
  console.log(
    `[pool] launching ${workerCount} workers (stagger=${staggerMs}ms) metrics=${metricsDir}`,
  );

  for (let i = 1; i <= workerCount; i++) {
    if (shuttingDown) break;
    spawnWorker(i);
    if (i < workerCount && staggerMs > 0) {
      await new Promise((r) => setTimeout(r, staggerMs));
    }
  }

  printPoolStatus('(all launched)');
}

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[pool] shutting down on ${signal}`);

  for (const child of children.values()) {
    if (child.exitCode === null) {
      child.kill('SIGTERM');
    }
  }

  const forceTimer = setTimeout(() => {
    for (const child of children.values()) {
      if (child.exitCode === null) child.kill('SIGKILL');
    }
  }, 10_000);
  forceTimer.unref();

  const wait = [...children.values()].map(
    (child) =>
      new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once('exit', resolve);
      }),
  );

  Promise.all(wait).then(() => {
    printPoolStatus('(stopped)');
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

const statusTimer = setInterval(() => {
  if (!shuttingDown) printPoolStatus();
}, 15_000);
statusTimer.unref();

startAll().catch((err) => {
  console.error('[pool] failed to start:', err);
  process.exit(1);
});
