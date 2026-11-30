#!/usr/bin/env node
'use strict';

const http = require('node:http');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const deployVercel = require('./api/deploy/vercel.js');
const deployRender = require('./api/deploy/render.js');

const hostedOnRender = Boolean(process.env.RENDER || process.env.RENDER_EXTERNAL_URL);
const host = process.env.HOST || (hostedOnRender ? '0.0.0.0' : '127.0.0.1');
const port = Number(process.env.PORT || 4173);
const pagePath = path.join(__dirname, 'public', 'index.html');

function send(res, status, body, contentType = 'application/json; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    ...(contentType.startsWith('text/html') ? {
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
      'X-Frame-Options': 'DENY'
    } : {})
  });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function isLocalRequest(req) {
  const hostHeader = req.headers.host || '';
  if (hostedOnRender) {
    const origin = req.headers.origin;
    if (!origin) return true;
    try {
      const expectedOrigin = process.env.RENDER_EXTERNAL_URL || `https://${hostHeader}`;
      return new URL(origin).origin === expectedOrigin;
    } catch { return false; }
  }
  let hostUrl;
  try { hostUrl = new URL(`http://${hostHeader}`); } catch { return false; }
  if (!['127.0.0.1', 'localhost'].includes(hostUrl.hostname) || Number(hostUrl.port || 80) !== port) return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).origin === `http://${hostHeader}`; } catch { return false; }
}

async function readBody(req, limit = 256 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('Request body is too large.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new Error('Request body must be valid JSON.'); }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || `${host}:${port}`}`);
  if (!isLocalRequest(req)) return send(res, 403, { error: 'Local requests only.' });

  if (url.pathname === '/healthz' && req.method === 'GET') return send(res, 200, { ok: true });
  const deployHandler = {
    '/api/deploy/vercel': deployVercel,
    '/api/deploy/render': deployRender
  }[url.pathname];
  if (deployHandler) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return send(res, 405, { error: 'Use POST to deploy.' });
    }
    try { req.body = await readBody(req); }
    catch (error) { return send(res, 400, { error: error.message }); }
    try { return await deployHandler(req, res); }
    catch { return send(res, 500, { error: 'Deployment failed unexpectedly. Your token was not saved.' }); }
  }
  if ((url.pathname === '/' || url.pathname === '/index.html') && req.method === 'GET') {
    try { return send(res, 200, await readFile(pagePath, 'utf8'), 'text/html; charset=utf-8'); }
    catch { return send(res, 500, 'Could not load the app.', 'text/plain; charset=utf-8'); }
  }
  return send(res, 404, { error: 'Not found.' });
});

server.listen(port, host, () => {
  console.log(`API Blockcraft: http://${host}:${port}`);
  console.log(hostedOnRender ? 'Hosted Render service ready.' : 'The local server only accepts requests from this device.');
});
