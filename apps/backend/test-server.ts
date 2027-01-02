import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { TestContext } from 'node:test';
import { createApp } from './app';

/** Serves the app on a free port until the test ends, and gives its address. */
export async function serve(t: TestContext) {
  const server = createApp().listen(0, '127.0.0.1');
  // Also after a failure, when an admitted request still waits for a database.
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');
  const address = server.address();
  assert(typeof address === 'object' && address);
  return `http://127.0.0.1:${address.port}`;
}
