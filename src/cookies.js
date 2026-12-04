/**
 * Extracts a cookie value from Axios/Node Set-Cookie header(s).
 * @param {string|string[]|undefined} setCookieHeader
 * @param {string} cookieName
 * @returns {string|null}
 */
export function getCookieValue(setCookieHeader, cookieName) {
  if (!setCookieHeader) return null;

  const lines = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : [setCookieHeader];

  const prefix = `${cookieName}=`;

  for (const line of lines) {
    const firstSegment = String(line).split(';', 1)[0].trim();
    if (firstSegment.startsWith(prefix)) {
      return firstSegment.slice(prefix.length);
    }
  }

  return null;
}
