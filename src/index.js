import { randomUUID } from 'node:crypto';
import {
  fetchCountyChallenge,
  fetchCredential,
  recordPageVisit,
  submitCountyVerification,
  submitVote,
} from './api.js';
import { browserHeaders } from './browser.js';
import { config } from './config.js';
import { randomCountyCode } from './county.js';
import {
  closeDb,
  extractFailedStep,
  initDb,
  recordRunAttempt,
} from './db.js';
import { detectHttp2Support } from './http.js';
import { logStep, logStepError } from './logger.js';
import { solveChallengePayload } from './solve.js';

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pause(between) {
  logStep('delay', `waiting ${config.stepDelayMs}ms before ${between}`);
  await delay(config.stepDelayMs);
}

async function runOnce() {
  const startedAt = new Date();
  const deviceId = randomUUID();
  const countyCode = randomCountyCode();

  try {
    const http2Supported = await detectHttp2Support();
    logStep('0.init', 'run context', {
      workerId: config.workerId,
      deviceId,
      countyCode,
      baseUrl: config.baseUrl,
      countyVerifiedCookieName: config.countyVerifiedCookie,
      recipientId: config.recipientId,
      pageToken: config.pageToken,
      awardPublicId: config.awardPublicId,
      stepDelayMs: config.stepDelayMs,
      transport: 'http2-wrapper (http2.request)',
      http2Supported,
      browserHeaders,
    });

    await recordPageVisit(deviceId);

    await pause('challenge');
    const challengeResponse = await fetchCountyChallenge(countyCode, deviceId);
    const challenge = challengeResponse.challenge ?? challengeResponse;

    await pause('solve');
    const altcha = await solveChallengePayload(challenge);

    await pause('county-verification');
    const { countyVerifiedCookie } = await submitCountyVerification(
      altcha,
      countyCode,
    );

    await pause('credential');
    const { credential } = await fetchCredential(deviceId, countyVerifiedCookie);

    await pause('vote');
    const voteResponse = await submitVote({
      countyCode,
      credential,
      countyVerifiedCookie,
    });

    logStep('done', 'final values', {
      deviceId,
      countyCode,
      countyVerifiedCookie,
      credential,
      voteResponse,
    });

    return {
      success: true,
      startedAt,
      countyCode,
      deviceId,
      failedStep: null,
      errorMessage: null,
    };
  } catch (err) {
    logStepError('worker', err);
    return {
      success: false,
      startedAt,
      countyCode,
      deviceId,
      failedStep: extractFailedStep(err),
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

async function persistRun(result) {
  const durationMs = Date.now() - result.startedAt.getTime();
  const runId = await recordRunAttempt({
    workerId: config.workerId,
    hostname: config.hostname,
    startedAt: result.startedAt,
    success: result.success,
    failedStep: result.failedStep,
    errorMessage: result.errorMessage,
    countyCode: result.countyCode,
    deviceId: result.deviceId,
    durationMs,
  });

  logStep('db', 'run recorded', {
    runId,
    success: result.success,
    failedStep: result.failedStep,
    durationMs,
    workerId: config.workerId,
  });
}

async function loop() {
  await initDb();
  logStep('loop', 'forever loop started', {
    workerId: config.workerId,
    runDelayMs: config.runDelayMs,
  });

  for (;;) {
    const result = await runOnce();

    try {
      await persistRun(result);
    } catch (err) {
      logStepError('db.persist', err);
    }

    logStep(
      'loop',
      `waiting ${config.runDelayMs}ms before next run`,
      { lastSuccess: result.success },
    );
    await delay(config.runDelayMs);
  }
}

async function shutdown(signal) {
  logStep('loop', `shutting down on ${signal}`);
  await closeDb().catch(() => {});
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

loop().catch(async (err) => {
  logStepError('loop', err);
  await closeDb().catch(() => {});
  process.exit(1);
});
