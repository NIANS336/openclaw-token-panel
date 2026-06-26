const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { exec } = require('child_process');
const url = require('url');

const PORT = Number(process.env.PORT || 3188);
const HOST = process.env.HOST || '0.0.0.0';
const API_KEY = process.env.API_KEY || '';
const MAX_BODY_SIZE = 1024;
const OPENCLAW_HOME = path.join(os.homedir(), '.openclaw');
const SESSIONS_DIR = path.join(OPENCLAW_HOME, 'agents', 'main', 'sessions');
const PUBLIC_DIR = path.join(__dirname, 'public');
const LOG_DIR = '/tmp/openclaw';
const DEFAULT_SESSION_KEY = 'agent:main:main';

function sendJson(res, code, data) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data, null, 2));
}

function sendText(res, code, text, type = 'text/plain; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type });
  res.end(text);
}

function run(command) {
  return new Promise((resolve) => {
    exec(command, { maxBuffer: 1024 * 1024 * 8, shell: '/bin/zsh' }, (error, stdout, stderr) => {
      resolve({
        ok: !error,
        code: error && typeof error.code === 'number' ? error.code : 0,
        stdout: stdout || '',
        stderr: stderr || '',
        error: error ? String(error.message || error) : null
      });
    });
  });
}

function readJsonSafe(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function parseJsonLines(file) {
  try {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
    return lines.map((line) => {
      try { return JSON.parse(line); } catch { return null; }
    }).filter(Boolean);
  } catch {
    return [];
  }
}

function getNetworkAddresses() {
  const nets = os.networkInterfaces();
  const list = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        list.push({ name, address: net.address });
      }
    }
  }
  return list;
}

function startOfToday(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function startOfWeek(d = new Date()) {
  const copy = new Date(d);
  const day = copy.getDay();
  const diff = day === 0 ? 6 : day - 1;
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - diff);
  return copy.getTime();
}

function startOfMonth(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

function emptyBucket() {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0, cost: 0, count: 0 };
}

function normalizeCost(cost) {
  if (typeof cost === 'number') return cost;
  if (!cost || typeof cost !== 'object') return 0;
  if (typeof cost.total === 'number') return cost.total;
  return ['input', 'output', 'cacheRead', 'cacheWrite'].reduce((sum, key) => {
    return sum + (typeof cost[key] === 'number' ? cost[key] : 0);
  }, 0);
}

function addUsage(bucket, usage) {
  bucket.input += usage.input || 0;
  bucket.output += usage.output || 0;
  bucket.cacheRead += usage.cacheRead || 0;
  bucket.cacheWrite += usage.cacheWrite || 0;
  bucket.total += usage.totalTokens || usage.total || 0;
  bucket.cost += normalizeCost(usage.cost);
  bucket.count += 1;
}

function collectUsage() {
  const result = {
    today: emptyBucket(),
    week: emptyBucket(),
    month: emptyBucket(),
    total: emptyBucket(),
    trend: [],
    models: {},
    recent: []
  };

  const today = startOfToday();
  const week = startOfWeek();
  const month = startOfMonth();
  const trendMap = new Map();

  let files = [];
  try {
    files = fs.readdirSync(SESSIONS_DIR).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(SESSIONS_DIR, f));
  } catch {
    return result;
  }

  for (const file of files) {
    const rows = parseJsonLines(file);
    for (const row of rows) {
      if (row.type !== 'message') continue;
      const msg = row.message || {};
      const usage = msg.usage;
      if (!usage) continue;
      const ts = new Date(row.timestamp || msg.timestamp || 0).getTime();
      if (!ts) continue;

      addUsage(result.total, usage);
      if (ts >= today) addUsage(result.today, usage);
      if (ts >= week) addUsage(result.week, usage);
      if (ts >= month) addUsage(result.month, usage);

      const dayKey = new Date(ts).toISOString().slice(0, 10);
      if (!trendMap.has(dayKey)) trendMap.set(dayKey, emptyBucket());
      addUsage(trendMap.get(dayKey), usage);

      const model = msg.model || row.modelId || 'unknown';
      if (!result.models[model]) result.models[model] = emptyBucket();
      addUsage(result.models[model], usage);

      result.recent.push({
        timestamp: row.timestamp || null,
        role: msg.role || null,
        model,
        totalTokens: usage.totalTokens || 0,
        input: usage.input || 0,
        output: usage.output || 0,
        cost: usage.cost?.total || 0
      });
    }
  }

  result.trend = Array.from(trendMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-14)
    .map(([date, bucket]) => ({ date, ...bucket }));

  result.recent = result.recent.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp))).slice(0, 20);
  return result;
}

function getSessionsMeta() {
  const file = path.join(SESSIONS_DIR, 'sessions.json');
  const json = readJsonSafe(file) || {};
  return json;
}

function getSessionFileForKey(sessionKey) {
  const sessions = getSessionsMeta();
  return sessions?.[sessionKey]?.sessionFile || null;
}

function detectCurrentModel() {
  const sessionFile = getSessionFileForKey(DEFAULT_SESSION_KEY);
  if (!sessionFile) return null;
  const rows = parseJsonLines(sessionFile);
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (row.type === 'message' && row.message?.model) return row.message.model;
    if (row.type === 'model_change' && row.modelId) return row.modelId;
    if (row.type === 'custom' && row.customType === 'model-snapshot' && row.data?.modelId) return row.data.modelId;
  }
  return null;
}

function countActiveSessions() {
  const sessions = getSessionsMeta();
  return Object.keys(sessions).length;
}

async function getOpenClawStatus() {
  const [statusRes, gatewayRes] = await Promise.all([
    run('openclaw status'),
    run('openclaw gateway status')
  ]);

  const statusText = statusRes.stdout || statusRes.stderr || '';
  const gatewayText = gatewayRes.stdout || gatewayRes.stderr || '';
  const dashboardMatch = statusText.match(/Dashboard\s+│\s+(http[^\s]+)/);
  const defaultModelMatch = statusText.match(/Sessions\s+│\s+\d+ active · default ([^\s]+) /);
  const gatewayStateMatch = gatewayText.match(/Runtime:\s+([^\n]+)/);
  const listeningMatch = gatewayText.match(/Listening:\s+([^\n]+)/);
  const logPathMatch = gatewayText.match(/File logs:\s+([^\n]+)/);

  return {
    ok: statusRes.ok,
    dashboard: dashboardMatch ? dashboardMatch[1] : null,
    defaultModel: defaultModelMatch ? defaultModelMatch[1] : null,
    currentModel: detectCurrentModel(),
    gatewayRuntime: gatewayStateMatch ? gatewayStateMatch[1].trim() : null,
    listening: listeningMatch ? listeningMatch[1].trim() : null,
    logPath: logPathMatch ? logPathMatch[1].trim() : null,
    rawStatus: statusText,
    rawGateway: gatewayText,
    activeSessions: countActiveSessions()
  };
}

function readRecentLogs(limit = 120) {
  try {
    const files = fs.readdirSync(LOG_DIR)
      .filter((f) => f.endsWith('.log'))
      .map((f) => path.join(LOG_DIR, f))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    const file = files[0];
    if (!file) return { file: null, lines: [] };
    const text = fs.readFileSync(file, 'utf8');
    const lines = text.split(/\r?\n/).filter(Boolean).slice(-limit);
    return { file, lines };
  } catch {
    return { file: null, lines: [] };
  }
}

async function buildDashboardData() {
  const [status, usage] = await Promise.all([getOpenClawStatus(), Promise.resolve(collectUsage())]);
  return {
    generatedAt: new Date().toISOString(),
    host: os.hostname(),
    platform: `${os.platform()} ${os.release()} (${os.arch()})`,
    nodeVersion: process.version,
    workingDirectory: process.cwd(),
    network: getNetworkAddresses(),
    status,
    usage,
    logs: readRecentLogs(80)
  };
}

function checkAuth(req) {
  if (!API_KEY) return true;
  const auth = req.headers['authorization'] || '';
  return auth === `Bearer ${API_KEY}`;
}

async function handleAction(action) {
  const map = {
    start: 'openclaw gateway start',
    stop: 'openclaw gateway stop',
    restart: 'openclaw gateway restart',
    refresh: 'openclaw gateway status'
  };
  if (typeof action !== 'string' || !map[action]) return { ok: false, error: 'Unknown action' };
  const result = await run(map[action]);
  const status = await getOpenClawStatus();
  return { ok: result.ok, action, command: map[action], result, status };
}

function serveStatic(req, res, pathname) {
  const target = pathname === '/' ? '/index.html' : pathname;
  const file = path.resolve(PUBLIC_DIR, target.replace(/^\/+/, ''));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return sendText(res, 403, 'Forbidden');
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return false;
  const ext = path.extname(file).toLowerCase();
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml'
  };
  sendText(res, 200, fs.readFileSync(file), types[ext] || 'application/octet-stream');
  return true;
}

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname || '/';

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (pathname === '/api/status' && req.method === 'GET') {
    return sendJson(res, 200, await buildDashboardData());
  }

  if (pathname === '/api/action' && req.method === 'POST') {
    if (!checkAuth(req)) {
      return sendJson(res, 401, { ok: false, error: 'Unauthorized: valid API_KEY required' });
    }
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > MAX_BODY_SIZE) {
        sendJson(res, 413, { ok: false, error: 'Payload too large' });
        req.destroy();
      }
    });
    req.on('end', async () => {
      if (res.writableEnded) return;
      try {
        const json = body ? JSON.parse(body) : {};
        const action = json.action;
        const result = await handleAction(action);
        sendJson(res, result.ok ? 200 : 400, result);
      } catch (err) {
        sendJson(res, 500, { ok: false, error: String(err.message || err) });
      }
    });
    return;
  }

  if (pathname === '/api/logs' && req.method === 'GET') {
    return sendJson(res, 200, readRecentLogs(200));
  }

  if (serveStatic(req, res, pathname)) return;
  sendText(res, 404, 'Not Found');
});

server.listen(PORT, HOST, () => {
  const nets = getNetworkAddresses();
  console.log(`OpenClaw Control UI running on http://127.0.0.1:${PORT}`);
  for (const item of nets) {
    console.log(`LAN: http://${item.address}:${PORT}`);
  }
  if (API_KEY) {
    console.log('API key authentication enabled for action endpoints.');
  } else {
    console.log('Warning: No API_KEY set. Action endpoints are unprotected.');
    console.log('Set the API_KEY environment variable to require authentication.');
  }
});
