import { requestHeaders } from './browser.js';
import { config } from './config.js';
import { getCookieValue } from './cookies.js';
import { api } from './http.js';
import { logStep, logStepError, logStepOk } from './logger.js';

function formatBody(data) {
  if (data == null) return '';
  return typeof data === 'string' ? data : JSON.stringify(data);
}

function assertOk(response, step) {
  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `HTTP ${response.status} ${response.statusText}: ${formatBody(response.data)}`,
    );
  }
  return response.data ?? null;
}

function countyCookieHeader(countyVerifiedCookie) {
  return `${config.countyVerifiedCookie}=${countyVerifiedCookie}`;
}

function voteReferer(countyCode) {
  const referer = new URL(
    `/vote/public/${config.awardPublicId}`,
    `${config.baseUrl}/`,
  );
  referer.searchParams.set('view', 'nominees');
  referer.searchParams.set('pageToken', config.pageToken);
  referer.searchParams.set('countyCode', countyCode);
  return referer.toString();
}

/** Step 1 — record page visit */
export async function recordPageVisit(deviceId) {
  const step = '1.visit';
  const path = '/api/awards/pages/public/eop-psara2026/visit';
  const body = { deviceId };
  const headers = requestHeaders({ contentType: true });
  const vars = {
    method: 'POST',
    url: `${config.baseUrl}${path}`,
    body,
    headers,
  };

  logStep(step, 'starting', vars);

  try {
    const response = await api.post(path, body, { headers });
    const data = assertOk(response, step);
    logStepOk(step, { status: response.status, data });
    return data;
  } catch (err) {
    logStepError(step, err, vars);
    throw err;
  }
}

/** Step 2 — fetch county-verification challenge */
export async function fetchCountyChallenge(countyCode, deviceId) {
  const step = '2.challenge';
  const path = '/api/awards/public/county-verification/challenge';
  const params = { countyCode };
  const headers = requestHeaders({
    extra: deviceId ? { 'X-Request-Id': deviceId } : {},
  });

  const vars = {
    method: 'GET',
    url: `${config.baseUrl}${path}`,
    params,
    headers,
    countyCode,
    deviceId,
  };

  logStep(step, 'starting', vars);

  try {
    const response = await api.get(path, { params, headers });
    const data = assertOk(response, step);
    logStepOk(step, { status: response.status, data });
    return data;
  } catch (err) {
    logStepError(step, err, vars);
    throw err;
  }
}

/** Step 3 — submit solved challenge and capture county cookie */
export async function submitCountyVerification(altcha, countyCode) {
  const step = '3.county-verification';
  const path = '/api/awards/public/county-verification';
  const body = { altcha, countyCode };
  const headers = requestHeaders({ contentType: true });
  const vars = {
    method: 'POST',
    url: `${config.baseUrl}${path}`,
    body,
    altchaLength: altcha?.length,
    headers,
    cookieName: config.countyVerifiedCookie,
  };

  logStep(step, 'starting', vars);

  try {
    const response = await api.post(path, body, { headers });
    const data = assertOk(response, step);
    const setCookie = response.headers['set-cookie'];
    const countyVerifiedCookie = getCookieValue(
      setCookie,
      config.countyVerifiedCookie,
    );

    if (!countyVerifiedCookie) {
      throw new Error(
        `missing Set-Cookie for "${config.countyVerifiedCookie}"; got: ${JSON.stringify(setCookie ?? null)}`,
      );
    }

    logStepOk(step, {
      status: response.status,
      data,
      setCookie,
      countyVerifiedCookie,
    });
    return { data, countyVerifiedCookie };
  } catch (err) {
    logStepError(step, err, vars);
    throw err;
  }
}

/** Step 4 — request credential using county cookie */
export async function fetchCredential(deviceId, countyVerifiedCookie) {
  const step = '4.credential';
  const path = `/api/awards/public/${config.awardPublicId}/credential`;
  const body = { deviceId };
  const cookie = countyCookieHeader(countyVerifiedCookie);
  const headers = requestHeaders({ contentType: true, cookie });
  const vars = {
    method: 'POST',
    url: `${config.baseUrl}${path}`,
    body,
    headers,
    awardPublicId: config.awardPublicId,
    deviceId,
    countyVerifiedCookie,
    cookieName: config.countyVerifiedCookie,
  };

  logStep(step, 'starting', vars);

  try {
    const response = await api.post(path, body, { headers });
    const data = assertOk(response, step);

    if (!data?.credential || typeof data.credential !== 'string') {
      throw new Error(
        `response missing credential field; body: ${formatBody(data)}`,
      );
    }

    logStepOk(step, { status: response.status, data });
    return data;
  } catch (err) {
    logStepError(step, err, vars);
    throw err;
  }
}

/** Step 5 — cast vote (deviceId body field = credential) */
export async function submitVote({
  countyCode,
  credential,
  countyVerifiedCookie,
}) {
  const step = '5.vote';
  const path = `/api/awards/public/${config.awardPublicId}/vote`;
  const referer = voteReferer(countyCode);
  const cookie = countyCookieHeader(countyVerifiedCookie);
  const body = {
    countyCode,
    deviceId: credential,
    recipientId: config.recipientId,
  };
  const headers = requestHeaders({
    contentType: true,
    cookie,
    referer,
  });
  const vars = {
    method: 'POST',
    url: `${config.baseUrl}${path}`,
    body,
    headers,
    awardPublicId: config.awardPublicId,
    pageToken: config.pageToken,
    recipientId: config.recipientId,
    countyCode,
    credential,
    countyVerifiedCookie,
    cookieName: config.countyVerifiedCookie,
  };

  logStep(step, 'starting', vars);

  try {
    const response = await api.post(path, body, { headers });
    const data = assertOk(response, step);
    console.log('[5.vote] response body:', data);
    logStepOk(step, { status: response.status, data });
    return data;
  } catch (err) {
    logStepError(step, err, vars);
    throw err;
  }
}
