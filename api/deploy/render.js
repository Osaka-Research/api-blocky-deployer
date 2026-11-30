// @ts-check
'use strict';

const DEFAULT_REPOSITORY = 'Osaka-Research/microcontrollers-canvas';
const REGIONS = new Set(['oregon', 'ohio', 'virginia', 'frankfurt', 'singapore']);

/**
 * Create a Render web service connected to a GitHub repository.
 * The API key is used for this request only and is never logged or saved.
 * @param {any} req
 * @param {any} res
 */
module.exports = async function deployRender(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: 'Use POST to start a deployment.' }));
  }

  const origin = req.headers?.origin;
  const requestHost = req.headers?.host;
  const allowedOrigins = new Set([
    process.env.CANVAS_ORIGIN,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
    requestHost ? `https://${requestHost}` : '',
    requestHost && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(requestHost) ? `http://${requestHost}` : ''
  ].filter(Boolean));
  if (origin && allowedOrigins.size && !allowedOrigins.has(origin)) {
    res.statusCode = 403;
    return res.end(JSON.stringify({ error: 'This page origin is not allowed to deploy.' }));
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const name = typeof body.projectName === 'string' ? body.projectName.trim().toLowerCase() : '';
  const repo = typeof body.repository === 'string' ? body.repository.trim() : DEFAULT_REPOSITORY;
  const branch = typeof body.branch === 'string' ? body.branch.trim() : 'main';
  const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
  const buildCommand = typeof body.buildCommand === 'string' ? body.buildCommand.trim() : 'npm install';
  const startCommand = typeof body.startCommand === 'string' ? body.startCommand.trim() : 'npm start';
  const region = typeof body.region === 'string' ? body.region.trim() : 'oregon';

  if (token.length < 20 || token.length > 500) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Enter a valid Render API key.' }));
  }
  if (!/^[a-z0-9](?:[a-z0-9-]{0,97}[a-z0-9])?$/.test(name) || name.includes('---')) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Service name must use lowercase letters, numbers, and single hyphens.' }));
  }
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Enter a GitHub repository as owner/repository.' }));
  }
  if (!/^[A-Za-z0-9._/-]{1,200}$/.test(branch)) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Branch name contains unsupported characters.' }));
  }
  if (buildCommand.length > 256 || !startCommand || startCommand.length > 256 || !REGIONS.has(region)) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Render build settings are invalid. Check the build command, start command, and region.' }));
  }

  const supplied = Array.isArray(body.environmentVariables) ? body.environmentVariables : [];
  if (supplied.length > 30) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Add no more than 30 service keys per deployment.' }));
  }
  const seen = new Set();
  const envVars = [];
  for (const entry of supplied) {
    const key = typeof entry?.key === 'string' ? entry.key.trim().toUpperCase() : '';
    const value = typeof entry?.value === 'string' ? entry.value : '';
    if (!/^[A-Z][A-Z0-9_]{0,63}$/.test(key) || !value || value.length > 5000 || seen.has(key)) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: 'A service key is invalid, empty, duplicated, or too long.' }));
    }
    if (/^(VERCEL_TOKEN|RENDER_API_KEY|SERVER_PROVIDER_TOKEN)$/i.test(key)) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: 'A hosting API key cannot be added as an app environment variable.' }));
    }
    seen.add(key);
    envVars.push({ key, value });
  }

  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  let ownerId = workspaceId;
  if (!ownerId) {
    let ownerResponse;
    try {
      ownerResponse = await fetch('https://api.render.com/v1/owners?limit=100', {
        headers,
        signal: AbortSignal.timeout(15_000)
      });
    } catch {
      res.statusCode = 502;
      return res.end(JSON.stringify({ error: 'Could not reach Render to find your workspace. Try again or add a workspace ID in World settings.' }));
    }
    let ownerResult = [];
    try { ownerResult = await ownerResponse.json(); } catch {}
    if (!ownerResponse.ok) {
      const message = ownerResponse.status === 401 || ownerResponse.status === 403
        ? 'Render rejected the API key. Check that the key can create services in your workspace.'
        : 'Could not find a Render workspace for this API key.';
      res.statusCode = ownerResponse.status >= 400 && ownerResponse.status < 500 ? ownerResponse.status : 502;
      return res.end(JSON.stringify({ error: message }));
    }
    const owners = Array.isArray(ownerResult) ? ownerResult.map(item => item?.owner || item).filter(item => item?.id) : [];
    if (owners.length === 1) ownerId = owners[0].id;
    else {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: owners.length ? 'This key can access multiple Render workspaces. Add the workspace ID in World settings.' : 'No Render workspace is available to this API key.' }));
    }
  }
  if (ownerId.length > 160) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Render workspace ID is invalid.' }));
  }

  let response;
  try {
    response = await fetch('https://api.render.com/v1/services', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'web_service',
        name,
        ownerId,
        repo: `https://github.com/${repo}`,
        branch,
        autoDeployTrigger: 'commit',
        envVars,
        serviceDetails: {
          runtime: 'node',
          plan: 'free',
          region,
          envSpecificDetails: { buildCommand, startCommand }
        }
      }),
      signal: AbortSignal.timeout(30_000)
    });
  } catch {
    res.statusCode = 502;
    return res.end(JSON.stringify({ error: 'Could not reach Render. Check the connection and try again.' }));
  }

  let result = {};
  try { result = await response.json(); } catch {}
  if (!response.ok) {
    const message = typeof result?.message === 'string' ? result.message : '';
    let error = 'Render could not create the service. Check the repo access and service settings.';
    if (response.status === 401 || response.status === 403) error = 'Render rejected the API key or it lacks permission to create services in this workspace.';
    else if (response.status === 402) error = 'Render requires a billing or workspace setup step before creating this service.';
    else if (response.status === 409) error = 'That service name is already in use in this Render workspace.';
    else if (response.status === 400 && message) error = `Render could not create the service: ${message.slice(0, 300)}`;
    res.statusCode = response.status >= 400 && response.status < 500 ? response.status : 502;
    return res.end(JSON.stringify({ error }));
  }

  const service = result?.service || result;
  const serviceUrl = service?.serviceDetails?.url || service?.url;
  const url = typeof serviceUrl === 'string' && /^https:\/\//.test(serviceUrl)
    ? serviceUrl
    : `https://${service?.name || name}.onrender.com`;
  res.statusCode = 200;
  return res.end(JSON.stringify({
    ok: true,
    projectName: service?.name || name,
    projectId: service?.id || null,
    url,
    deploymentState: result?.deployId ? 'QUEUED' : 'CREATING',
    dashboardUrl: service?.dashboardUrl || 'https://dashboard.render.com'
  }));
};
