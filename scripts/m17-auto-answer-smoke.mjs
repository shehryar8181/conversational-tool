/**
 * Live smoke: finalized TTS transcript → automatic assistance.suggestion
 * without assistance.request. Sanitized diagnostics only (no transcript/answer text).
 */
import { randomUUID, createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import WebSocket from 'ws';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = process.env.M17_API_URL ?? process.env.M15_API_URL ?? 'http://127.0.0.1:3001';
const ORIGIN = process.env.M17_ORIGIN ?? process.env.M15_ORIGIN ?? 'http://localhost:5173';
const AUTH_BASE = '/api/v1/auth';
const QUESTION = 'What is JavaScript?';
const STATEMENT = 'The weather is nice today.';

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

function synthesizeWavPcm16(phrase, outWav) {
  const ps = `
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.Rate = -1
$synth.SetOutputToWaveFile(${JSON.stringify(outWav)})
$synth.Speak(${JSON.stringify(phrase)})
$synth.Dispose()
`;
  const result = spawnSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`TTS failed: ${result.stderr || result.stdout || result.status}`);
  }
}

function wavToPcm24kChunks(wavPath, chunkBytes = 4800) {
  const buf = readFileSync(wavPath);
  let offset = 12;
  let channels = 1;
  let sampleRate = 16_000;
  let bitsPerSample = 16;
  let dataOffset = 0;
  let dataSize = 0;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(start + 2);
      sampleRate = buf.readUInt32LE(start + 4);
      bitsPerSample = buf.readUInt16LE(start + 14);
    } else if (id === 'data') {
      dataOffset = start;
      dataSize = size;
      break;
    }
    offset = start + size + (size % 2);
  }
  if (!dataOffset || bitsPerSample !== 16) throw new Error('unsupported wav');
  const samples = [];
  for (let i = 0; i + 1 < dataSize; i += 2 * channels) {
    let sum = 0;
    for (let c = 0; c < channels; c += 1) sum += buf.readInt16LE(dataOffset + i + c * 2);
    samples.push(sum / channels);
  }
  const outRate = 24_000;
  const ratio = sampleRate / outRate;
  const out = [];
  for (let i = 0; i < Math.floor(samples.length / ratio); i += 1) {
    const src = i * ratio;
    const i0 = Math.floor(src);
    const i1 = Math.min(samples.length - 1, i0 + 1);
    const frac = src - i0;
    const sample = samples[i0] * (1 - frac) + samples[i1] * frac;
    const clipped = Math.max(-32768, Math.min(32767, Math.round(sample)));
    out.push(clipped & 0xff, (clipped >> 8) & 0xff);
  }
  const pcm = Buffer.from(out);
  const chunks = [];
  for (let i = 0; i < pcm.length; i += chunkBytes) {
    chunks.push(pcm.subarray(i, Math.min(pcm.length, i + chunkBytes)));
  }
  return chunks;
}

function waitForOpen(socket) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('ws open timeout')), 15_000);
    socket.once('open', () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function main() {
  loadEnvFile();
  const dir = mkdtempSync(path.join(tmpdir(), 'm17-auto-tts-'));
  const email = `m17-auto-${randomUUID().slice(0, 8)}@example.com`;
  const password = 'FAKE_PASSWORD_ok12';
  const summary = {
    ok: false,
    stage: 'init',
    finalCount: 0,
    autoSuggestionCount: 0,
    autoSuggestionLength: 0,
    statementSuggestionCount: 0,
    skippedCount: 0,
    errorCodes: [],
    questionHash: createHash('sha256').update(QUESTION).digest('hex').slice(0, 12),
  };

  try {
    const questionWav = path.join(dir, 'question.wav');
    const statementWav = path.join(dir, 'statement.wav');
    synthesizeWavPcm16(QUESTION, questionWav);
    synthesizeWavPcm16(STATEMENT, statementWav);
    const questionChunks = wavToPcm24kChunks(questionWav);
    const statementChunks = wavToPcm24kChunks(statementWav);

    const signUp = await fetch(`${API}${AUTH_BASE}/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ email, password, name: 'M17 Auto Live' }),
    });
    if (!signUp.ok) throw new Error(`sign-up failed status=${signUp.status}`);
    const cookie = cookieHeader(
      signUp.headers.getSetCookie?.() ?? signUp.headers.get('set-cookie'),
    );

    const socket = new WebSocket(`${API.replace('http', 'ws')}/api/v1/realtime`, {
      headers: { Origin: ORIGIN, Cookie: cookie },
    });
    const inbox = [];
    socket.on('message', (data) => {
      try {
        inbox.push(JSON.parse(String(data)));
      } catch {
        // ignore
      }
    });
    await waitForOpen(socket);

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
    const waitType = (type, timeoutMs = 45_000) =>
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

    const consumeInbox = (handler) => {
      const remaining = [];
      for (const msg of inbox) {
        const keep = handler(msg);
        if (keep) remaining.push(msg);
      }
      inbox.length = 0;
      inbox.push(...remaining);
    };

    const sendAudio = async (streamId, chunks, sequenceStart = 0) => {
      let sequence = sequenceStart;
      for (const chunk of chunks) {
        send('audio.chunk', {
          streamId,
          sequence: sequence++,
          encoding: 'pcm16',
          sampleRateHz: 24_000,
          channelCount: 1,
          audioBase64: chunk.toString('base64'),
        });
        await new Promise((r) => setTimeout(r, 40));
      }
      return sequence;
    };

    await waitType('connection.ready');
    summary.stage = 'connected';

    const streamId = randomUUID();
    send('transcription.start', {
      streamId,
      audioFormat: { encoding: 'pcm16', sampleRateHz: 24_000, channelCount: 1 },
    });
    await waitType('transcription.ready');
    summary.stage = 'transcription_ready';

    // Enable automatic suggestions on the active stream before speech arrives.
    send('assistance.configure', {
      streamId,
      automaticEnabled: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      disclosureAcknowledged: true,
    });
    await waitType('assistance.status', 10_000);
    summary.stage = 'auto_configured';

    await sendAudio(streamId, questionChunks, 0);
    summary.stage = 'question_audio_sent';

    const autoSuggestion = await waitType('assistance.suggestion', 90_000);
    summary.autoSuggestionCount += 1;
    summary.autoSuggestionLength = String(autoSuggestion.payload?.suggestedReply ?? '').length;
    if (autoSuggestion.payload?.automatic !== true) {
      throw new Error('expected automatic suggestion payload');
    }
    consumeInbox((msg) => {
      if (msg.type === 'transcript.final') summary.finalCount += 1;
      if (msg.type === 'assistance.skipped') summary.skippedCount += 1;
      if (msg.type === 'assistance.error') {
        summary.errorCodes.push(msg.payload?.code ?? 'unknown');
      }
      return false;
    });
    summary.stage = 'auto_suggestion_received';

    // Ordinary statement on a fresh stream should not auto-suggest.
    send('transcription.stop', { streamId, requestId: randomUUID() });
    await waitType('transcription.stopped', 20_000).catch(() => undefined);

    const statementStreamId = randomUUID();
    send('transcription.start', {
      streamId: statementStreamId,
      audioFormat: { encoding: 'pcm16', sampleRateHz: 24_000, channelCount: 1 },
    });
    await waitType('transcription.ready');
    send('assistance.configure', {
      streamId: statementStreamId,
      automaticEnabled: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      disclosureAcknowledged: true,
    });
    await waitType('assistance.status', 10_000);
    await sendAudio(statementStreamId, statementChunks, 0);

    const statementWindowEnds = Date.now() + 15_000;
    while (Date.now() < statementWindowEnds) {
      consumeInbox((msg) => {
        if (msg.type === 'assistance.suggestion') {
          summary.statementSuggestionCount += 1;
          return false;
        }
        if (msg.type === 'assistance.skipped') {
          summary.skippedCount += 1;
          return false;
        }
        if (msg.type === 'transcript.final') {
          summary.finalCount += 1;
          return false;
        }
        return true;
      });
      await new Promise((r) => setTimeout(r, 50));
    }

    // Disable automatic suggestions on the statement stream.
    send('assistance.configure', {
      streamId: statementStreamId,
      automaticEnabled: false,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      disclosureAcknowledged: true,
    });
    await waitType('assistance.status', 10_000);

    summary.ok =
      summary.autoSuggestionLength > 0 &&
      summary.autoSuggestionCount === 1 &&
      summary.statementSuggestionCount === 0 &&
      summary.errorCodes.length === 0;

    summary.stage = summary.ok ? 'passed' : 'failed_assertions';
    socket.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  console.log(JSON.stringify(summary, null, 2));
  if (!summary.ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      ok: false,
      category: 'smoke_failed',
      name: error?.name ?? 'Error',
      message: String(error?.message ?? error).slice(0, 200),
    }),
  );
  process.exitCode = 1;
});
