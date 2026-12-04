import { deriveKey } from './lib/pbkdf2.js';
import { solveChallenge } from './lib/pow.js';
import { logStep, logStepError, logStepOk } from './logger.js';

/**
 * Solves a PoW challenge and returns the base64 altcha payload.
 * @param {object} challenge signed challenge object from the API
 * @returns {Promise<string>} base64-encoded `{ challenge, solution }`
 */
export async function solveChallengePayload(challenge) {
  const step = '2b.solve';
  // Keep logs small; don't dump challenge parameters (salt/nonce/key prefixes).
  logStep(step, 'starting');

  try {
    const solution = await solveChallenge({
      challenge,
      deriveKey,
      timeout: 90_000,
    });

    if (!solution) {
      throw new Error('timeout or abort before a solution was found');
    }

    const altcha = Buffer.from(
      JSON.stringify({ challenge, solution }),
    ).toString('base64');

    logStepOk(step, { counter: solution.counter, timeMs: solution.time });

    return altcha;
  } catch (err) {
    logStepError(step, err);
    throw err;
  }
}
