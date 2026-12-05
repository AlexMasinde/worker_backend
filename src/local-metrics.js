import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

function ensureMetricsDir() {
  fs.mkdirSync(config.metricsDir, { recursive: true });
}

function summaryPath() {
  return path.join(config.metricsDir, 'summary.json');
}

function runsPath() {
  return path.join(config.metricsDir, 'runs.jsonl');
}

function readSummary() {
  const file = summaryPath();
  if (!fs.existsSync(file)) {
    return { success: 0, failure: 0, updatedAt: null };
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return { success: 0, failure: 0, updatedAt: null };
  }
}

function writeSummaryAtomic(summary) {
  const file = summaryPath();
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(summary, null, 2));
  fs.renameSync(tmp, file);
}

/**
 * Records one run locally:
 * - appends a JSON line to metrics/runs.jsonl (safe for many processes)
 * - updates metrics/summary.json with a short retry loop
 */
export async function recordLocalRun(result) {
  ensureMetricsDir();

  const durationMs = Date.now() - result.startedAt.getTime();
  const entry = {
    ts: new Date().toISOString(),
    workerId: config.workerId,
    pid: process.pid,
    success: result.success,
    failedStep: result.failedStep,
    errorMessage: result.errorMessage,
    countyCode: result.countyCode,
    deviceId: result.deviceId,
    durationMs,
  };

  fs.appendFileSync(runsPath(), `${JSON.stringify(entry)}\n`);

  // Best-effort shared counter for concurrent local processes.
  let summary = readSummary();
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      summary = readSummary();
      if (result.success) summary.success += 1;
      else summary.failure += 1;
      summary.updatedAt = new Date().toISOString();
      writeSummaryAtomic(summary);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 15 + attempt * 10));
    }
  }

  console.log(
    `[metrics] worker=${config.workerId} success=${summary.success} failure=${summary.failure} total=${summary.success + summary.failure}`,
  );

  return summary;
}
