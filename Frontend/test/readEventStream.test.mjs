import assert from 'node:assert/strict';
import test from 'node:test';
import { readEventStream } from '../src/utils/readEventStream.js';

function stream(chunks) {
  return new ReadableStream({ start(controller) { for (const chunk of chunks) controller.enqueue(chunk); controller.close(); } });
}
test('reassembles upload progress and completion across arbitrary UTF-8 transport boundaries', async () => {
  const events = [{ type: 'progress', percent: 45 }, { type: 'done', filename: 'données.pdf', chunks_added: 12 }];
  const bytes = new TextEncoder().encode(events.map(e => `data: ${JSON.stringify(e)}\r\n\r\n`).join(''));
  const chunks = Array.from(bytes, byte => new Uint8Array([byte]));
  const actual = [];
  for await (const event of readEventStream(stream(chunks))) actual.push(event);
  assert.deepEqual(actual, events);
});
test('ignores heartbeat comments and dispatches a final event without a trailing newline', async () => {
  const bytes = new TextEncoder().encode(': heartbeat\n\ndata: {"type":"done"}');
  const actual = [];
  for await (const event of readEventStream(stream([bytes]))) actual.push(event);
  assert.deepEqual(actual, [{ type: 'done' }]);
});
test('surfaces invalid event data instead of silently losing upload completion', async () => {
  await assert.rejects(async () => {
    for await (const event of readEventStream(stream([new TextEncoder().encode('data: {invalid}\n\n')]))) void event;
  }, SyntaxError);
});
