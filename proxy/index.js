import http from 'node:http';

const PORT = Number(process.env.PORT || 8080);
const GAS_EXEC_URL = (process.env.GAS_EXEC_URL || '').trim();

const DEFAULT_ALLOWED_ORIGINS = [
  'https://karyatechmy.github.io',
  'https://karyatech.my',
  'http://localhost:5173',
];

function parseAllowedOrigins(raw) {
  if (!raw || !raw.trim()) return new Set(DEFAULT_ALLOWED_ORIGINS);
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );
}

const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);

function buildCorsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Credentials': 'false',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders,
  });
  res.end(body);
}

function readRequestBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function createProxyServer({ gasUrl = GAS_EXEC_URL, allowedOrigins = ALLOWED_ORIGINS } = {}) {
  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (reqUrl.pathname === '/healthz') {
      return sendJson(res, 200, { ok: true, service: 'rsvp-cors-proxy' });
    }

    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const isOriginAllowed = originHeader ? allowedOrigins.has(originHeader) : false;

    if (originHeader && !isOriginAllowed) {
      return sendJson(res, 403, { ok: false, error: 'CORS origin not allowed' }, { Vary: 'Origin' });
    }

    const corsHeaders = isOriginAllowed ? buildCorsHeaders(originHeader) : {};

    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }

    if (req.method !== 'GET' && req.method !== 'POST') {
      return sendJson(res, 405, { ok: false, error: 'Method not allowed' }, corsHeaders);
    }

    if (!gasUrl) {
      return sendJson(
        res,
        500,
        { ok: false, error: 'GAS_EXEC_URL environment variable is not configured' },
        corsHeaders
      );
    }

    try {
      const targetUrl = new URL(gasUrl);
      reqUrl.searchParams.forEach((value, key) => {
        targetUrl.searchParams.set(key, value);
      });

      const fetchOptions = {
        method: req.method,
        redirect: 'follow',
      };

      if (req.method === 'POST') {
        const rawBody = await readRequestBody(req);
        fetchOptions.headers = {
          'Content-Type': 'text/plain;charset=utf-8',
        };
        fetchOptions.body = rawBody;
      }

      const upstream = await fetch(targetUrl.toString(), fetchOptions);
      const responseText = await upstream.text();

      res.writeHead(upstream.status, {
        'Content-Type': 'application/json; charset=utf-8',
        ...corsHeaders,
      });
      res.end(responseText);
    } catch (err) {
      sendJson(
        res,
        502,
        { ok: false, error: err?.message || 'Upstream proxy error' },
        corsHeaders
      );
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createProxyServer();
  server.listen(PORT, () => {
    console.log(`RSVP CORS proxy listening on port ${PORT}`);
  });
}
