import Anthropic from '@anthropic-ai/sdk';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';

import { createApp } from './app.ts';

const page = { mediaType: 'image/png', data: 'AAAA' };
const json = { 'Content-Type': 'application/json' };

/** Starts the server with a stand-in for Claude, so that tests cost nothing. */
async function withServer(
  finalMessage: () => Promise<unknown>,
  run: (port: number, calls: any[]) => Promise<void>,
) {
  const calls: any[] = [];
  const client = {
    beta: {
      messages: {
        stream: (params: unknown) => {
          calls.push(params);
          return { finalMessage };
        },
      },
    },
  } as unknown as Anthropic;

  const server = createApp(client).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    await run((server.address() as AddressInfo).port, calls);
  } finally {
    server.close();
  }
}

/** fetch() doesn't allow a custom Host header, so this uses node:http. */
function post(port: number, body: string, headers: Record<string, string> = json) {
  return new Promise<{ status: number; body: any }>((resolve, reject) => {
    const options = { port, host: '127.0.0.1', path: '/api/read-sheet', method: 'POST', headers };
    request(options, async (response) => {
      let text = '';
      for await (const chunk of response) text += chunk;
      resolve({ status: response.statusCode!, body: JSON.parse(text) });
    })
      .on('error', reject)
      .end(body);
  });
}

const answer = (text: string, stop_reason = 'end_turn') => async () => ({
  stop_reason,
  model: 'test',
  usage: { input_tokens: 1, output_tokens: 1 },
  content: [
    { type: 'thinking', thinking: '' },
    { type: 'text', text },
  ],
});

test('sends the picture to Claude and returns its answer', () =>
  withServer(answer('{"measures":[]}'), async (port, calls) => {
    assert.deepEqual(await post(port, JSON.stringify(page)), {
      status: 200,
      body: { measures: [] },
    });
    assert.deepEqual(calls[0].messages[0].content[0], {
      type: 'image',
      source: { type: 'base64', media_type: 'image/png', data: 'AAAA' },
    });
  }));

test('sends a PDF as a document', () =>
  withServer(answer('{}'), async (port, calls) => {
    await post(port, JSON.stringify({ ...page, mediaType: 'application/pdf' }));
    assert.equal(calls[0].messages[0].content[0].type, 'document');
  }));

test('refuses requests that another website could send', () =>
  withServer(answer('{}'), async (port, calls) => {
    const plain = await post(port, JSON.stringify(page), { 'Content-Type': 'text/plain' });
    const posing = await post(port, JSON.stringify(page), { ...json, Host: 'evil.example' });
    assert.equal(plain.status, 415);
    assert.equal(posing.status, 403);
    assert.equal(calls.length, 0);
  }));

test('refuses anything but pictures and PDFs', () =>
  withServer(answer('{}'), async (port, calls) => {
    for (const body of ['nope', 'null', '{}', JSON.stringify({ ...page, mediaType: 'text/html' })]) {
      assert.equal((await post(port, body)).status, 400);
    }
    assert.equal(calls.length, 0);
  }));

test('explains problems in plain words', async () => {
  await withServer(answer('', 'max_tokens'), async (port) => {
    assert.match((await post(port, JSON.stringify(page))).body.error, /smaller parts/);
  });
  const noKey = () => Promise.reject(new Anthropic.AnthropicError('Could not resolve auth'));
  await withServer(noKey, async (port) => {
    assert.match((await post(port, JSON.stringify(page))).body.error, /no API key/);
  });
});
