import axios from 'axios';
import http2 from 'http2-wrapper';
import { requestHeaders } from './browser.js';
import { config } from './config.js';

/**
 * Shared HTTP/2 agent so sessions stay warm across worker steps.
 */
const http2Agent = new http2.Agent({
  timeout: 60_000,
});

/**
 * Axios transport backed by http2-wrapper.
 * Uses http2.request (sync ClientRequest). http2.auto returns a Promise and
 * breaks axios' transport contract (req.on.bind fails).
 * Skips axios socket keep-alive hooks that are invalid on HTTP/2 streams.
 */
const http2Transport = {
  request(options, handleResponse) {
    options.agent = http2Agent;

    const req = http2.request(options, handleResponse);
    const originalOn = req.on.bind(req);

    req.on = (event, ...args) => {
      if (event === 'socket') {
        return req;
      }
      return originalOn(event, ...args);
    };

    return req;
  },
};

export const api = axios.create({
  baseURL: config.baseUrl,
  headers: requestHeaders(),
  transport: http2Transport,
  validateStatus: () => true,
  decompress: true,
  timeout: 120_000,
});

/** Best-effort ALPN probe so logs show whether the origin speaks h2. */
export async function detectHttp2Support() {
  try {
    const url = new URL(config.baseUrl);
    const result = await http2.auto.resolveProtocol({
      host: url.hostname,
      servername: url.hostname,
      port: Number(url.port || 443),
      ALPNProtocols: ['h2', 'http/1.1'],
    });
    return result.alpnProtocol === 'h2';
  } catch {
    return false;
  }
}

export { http2Agent };
