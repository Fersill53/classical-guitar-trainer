import Anthropic from '@anthropic-ai/sdk';
import { createServer, type IncomingMessage, type Server } from 'node:http';

import { mediaTypes, ReadError, readSheet, type Page } from './read-sheet.ts';

const maxBody = 32 * 1024 * 1024; // the limit of the Claude API

/** An error the browser gets with a fitting status. */
class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function createApp(client: Anthropic): Server {
  return createServer(async (request, response) => {
    const abort = new AbortController();
    // Don't pay for an answer nobody is waiting for
    response.on('close', () => abort.abort());

    const send = (status: number, body: unknown) => {
      if (response.destroyed) return;
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(body));
    };

    try {
      checkRequest(request);
      const page = parsePage(await readBody(request));
      send(200, await readSheet(client, page, abort.signal));
    } catch (error) {
      if (abort.signal.aborted) return;
      const [status, message] = describe(error);
      if (status >= 500) console.error(error);
      send(status, { error: message });
    }
  });
}

/**
 * Every request costs money, so other websites must not be able to send one through the user's
 * browser. They can't send JSON without asking first, which this server never allows, and the
 * host check stops a website from posing as this computer.
 */
function checkRequest(request: IncomingMessage) {
  const host = (request.headers.host ?? '').replace(/:\d+$/, '');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) throw new HttpError(403, 'Forbidden');
  if (request.url !== '/api/read-sheet') throw new HttpError(404, 'Not found');
  if (request.method !== 'POST') throw new HttpError(405, 'Use POST');
  if (!request.headers['content-type']?.startsWith('application/json')) {
    throw new HttpError(415, 'Send JSON');
  }
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    // Keep reading without storing, so that the browser gets the answer
    if (size <= maxBody) chunks.push(chunk);
  }
  if (size > maxBody) throw new HttpError(413, 'This file is too big to read. The limit is 20 MB.');
  return Buffer.concat(chunks).toString('utf8');
}

function parsePage(body: string): Page {
  let page: Partial<Page> | null;
  try {
    page = JSON.parse(body);
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
  if (!page || typeof page.data !== 'string' || !mediaTypes.includes(page.mediaType!)) {
    throw new HttpError(400, 'Send a picture or a PDF');
  }
  return page as Page;
}

/** The status and the message for the user. */
function describe(error: unknown): [number, string] {
  if (error instanceof HttpError) return [error.status, error.message];
  if (error instanceof ReadError) return [422, error.message];
  if (error instanceof Anthropic.AuthenticationError) {
    return [502, 'Claude rejected the API key. Check ANTHROPIC_API_KEY in the .env file.'];
  }
  if (error instanceof Anthropic.RateLimitError) {
    return [503, 'Too many requests to Claude. Wait a minute and try again.'];
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return [502, "Couldn't reach Claude. Check your internet connection."];
  }
  if (error instanceof Anthropic.APIError) {
    // For example a file that can't be opened, or no credits left
    const details = error.error as { error?: { message?: string } } | undefined;
    return [502, `Claude reported a problem: ${details?.error?.message ?? error.message}`];
  }
  if (error instanceof Anthropic.AnthropicError) {
    return [502, 'There is no API key. Add ANTHROPIC_API_KEY to the .env file and restart.'];
  }
  return [500, 'Reading the picture failed.'];
}
