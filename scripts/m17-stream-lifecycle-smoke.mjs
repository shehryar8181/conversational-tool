/**
 * Live smoke: start transcription without premature assistance configure errors.
 * Sanitized diagnostics only (no transcript content).
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = process.env.M17_API_URL ?? 'http://127.0.0.1:3001';
const ORIGIN = process.env.M17_ORIGIN ?? 'http://localhost:5173';

function loadEnvFile() {
  try {
    const text = readFileSync(path.join(root, '.env'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      if (!line || line.startsWith('#') || !line.includes('=')) continue;
      const idx = line.indexOf('=');
      const key = line.slice(0, idx).trim();
      let value = line.slice(idx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    // optional
  }
}

function cookieHeader(setCookie) {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return values.map((entry) => entry.split(';')[0]).join('; ');
}

loadEnvFile();
const email = `m17-life-${randomUUID().slice(0, 8)}@example.com`;
const password = 'FAKE_PASSWORD_ok12';
const summary = {
  ok: false,
  stage: 'init',
  prematureConfigureCode: null,
  readyReceived: false,
  configureAfterReadyOk: false,
  types: [],
};

const signUp = await fetch(`${API}/api/v1/auth/sign-up/email`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: ORIGIN },
  body: JSON.stringify({ email, password, name: 'M17 Lifecycle' }),
});
if (!signUp.ok) {
  console.log(JSON.stringify({ ok: false, stage: 'signup', status: signUp.status }));
  process.exit(1);
}
const cookie = cookieHeader(signUp.headers.getSetCookie?.() ?? signUp.headers.get('set-cookie'));
const socket = new WebSocket(`${API.replace('http', 'ws')}/api/v1/realtime`, {
  headers: { Origin: ORIGIN, Cookie: cookie },
});
const inbox = [];
socket.on('message', (data) => {
  try {
    const msg = JSON.parse(String(data));
    inbox.push(msg);
    summary.types.push(msg.type);
  } catch {
    // ignore
  }
});

await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('open timeout')), 15_000);
  socket.once('open', () => {
    clearTimeout(timer);
    resolve();
  });
  socket.once('error', reject);
});

const send = (type, payload) => {
  socket.send(
    JSON.stringify({
      protocolVersion: 1,
      messageId: randomUUID(),
      type,
      timestamp: new Date().toISOString(),
      payload,
    }),
  );
};
const waitType = (type, timeoutMs = 30_000) =>
  new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      const idx = inbox.findIndex((m) => m.type === type);
      if (idx >= 0) {
        const [msg] = inbox.splice(idx, 1);
        resolve(msg);
        return;
      }
      if (Date.now() - started > timeoutMs) {
        reject(new Error(`timeout ${type}`));
        return;
      }
      setTimeout(tick, 25);
    };
    tick();
  });

await waitType('connection.ready');
summary.stage = 'connected';

// Premature configure (desktop bug path) — server correctly rejects.
const prematureStreamId = randomUUID();
send('assistance.configure', {
  streamId: prematureStreamId,
  automaticEnabled: false,
  conversationMode: 'general',
  responseStyle: 'concise',
  outputLanguage: 'en',
  disclosureAcknowledged: false,
});
const prematureError = await waitType('assistance.error', 10_000);
summary.prematureConfigureCode = prematureError.payload?.code ?? null;

// Valid start listening path — must succeed after rejection above.
const streamId = randomUUID();
send('transcription.start', {
  streamId,
  audioFormat: { encoding: 'pcm16', sampleRateHz: 24_000, channelCount: 1 },
});
await waitType('transcription.ready', 45_000);
summary.readyReceived = true;
summary.stage = 'transcription_ready';

send('assistance.configure', {
  streamId,
  automaticEnabled: false,
  conversationMode: 'general',
  responseStyle: 'concise',
  outputLanguage: 'en',
  disclosureAcknowledged: false,
});
const status = await waitType('assistance.status', 10_000);
summary.configureAfterReadyOk = status.payload?.phase === 'idle';

send('transcription.stop', { streamId, requestId: randomUUID() });
await waitType('transcription.stopped', 20_000).catch(() => undefined);

summary.ok =
  summary.prematureConfigureCode === 'ASSISTANCE_STREAM_NOT_FOUND' &&
  summary.readyReceived &&
  summary.configureAfterReadyOk;
summary.stage = summary.ok ? 'passed' : 'failed_assertions';
socket.close();
console.log(JSON.stringify(summary, null, 2));
if (!summary.ok) process.exitCode = 1;
