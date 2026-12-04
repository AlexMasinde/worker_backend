import { randomUUID } from 'node:crypto';
import { config } from './config.js';

/** Chrome-like defaults for scripted requests. */
export const browserHeaders = {
  'User-Agent':
    process.env.USER_AGENT?.trim() ||
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': process.env.ACCEPT_LANGUAGE?.trim() || 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'sec-ch-ua':
    '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"macOS"',
  'sec-fetch-site': 'same-origin',
  'sec-fetch-mode': 'cors',
  'sec-fetch-dest': 'empty',
};

/**
 * Builds headers for an API call, merging browser fingerprint + Origin/Referer.
 * Generates a fresh Idempotency-Key per call.
 * @param {{ referer?: string, cookie?: string, contentType?: boolean, extra?: Record<string, string> }} [options]
 */
export function requestHeaders(options = {}) {
  const {
    referer = `${config.baseUrl}/`,
    cookie,
    contentType = false,
    extra = {},
  } = options;

  const headers = {
    ...browserHeaders,
    Origin: config.baseUrl,
    Referer: referer,
    'Idempotency-Key': randomUUID(),
    ...extra,
  };

  if (contentType) {
    headers['Content-Type'] = 'application/json';
  }
  if (cookie) {
    headers.Cookie = cookie;
  }

  return headers;
}
