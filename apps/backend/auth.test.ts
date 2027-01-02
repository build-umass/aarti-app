import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { mock, test } from 'node:test';
import { createApp } from './app';
import { Resource } from './models/Resource';

const SECRET = 'a test secret';
const inAnHour = Math.floor(Date.now() / 1000) + 3600;

// The shape that jose writes in admin_client/lib/auth.ts.
function token(claims: object, alg = 'HS256', secret = SECRET) {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const body = `${encode({ alg })}.${encode({ sub: 'admin_user', iat: inAnHour - 3600, ...claims })}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}

test('only a signed-in admin can change content or read drafts', async (t) => {
  process.env.JWT_SECRET = SECRET;
  mock.method(Resource, 'find', () => ({ sort: async () => [] }));
  const server = createApp().listen(0, '127.0.0.1');
  // Also after a failure, when an admitted request still waits for a database.
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');
  const status = async (method: string, path: string, cookie = '') => {
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`;
    return (await fetch(url, { method, headers: { cookie }, signal: AbortSignal.timeout(2000) })).status;
  };

  const routes = [
    ['POST', '/quiz'], ['PUT', '/quiz/1'], ['DELETE', '/quiz/1'],
    ['POST', '/resource'], ['POST', '/resource/upload'], ['PUT', '/resource/1'],
    ['DELETE', '/resource/1'], ['POST', '/resource/1/publish'], ['GET', '/resource'],
  ];
  for (const [method, path] of routes) assert.equal(await status(method, path), 401, `${method} ${path}`);

  const cases: Array<[string, string, number]> = [
    ['valid', token({ role: 'admin', exp: inAnHour }), 200],
    ['expired', token({ role: 'admin', exp: 1000 }), 401],
    ['another role', token({ role: 'editor', exp: inAnHour }), 401],
    ['another secret', token({ role: 'admin', exp: inAnHour }, 'HS256', 'guess'), 401],
    ['unsigned', token({ role: 'admin', exp: inAnHour }, 'none').replace(/[^.]+$/, ''), 401],
  ];
  for (const [name, value, want] of cases) {
    assert.equal(await status('GET', '/resource', `theme=x; auth_token=${value}`), want, name);
  }
  delete process.env.JWT_SECRET;
  assert.equal(await status('GET', '/resource', `auth_token=${cases[0][1]}`), 401, 'no secret set');
});
