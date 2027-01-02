import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { Resource } from './models';
import { serve } from './test-server';

const SECRET = 'a test secret';
const inAnHour = Math.floor(Date.now() / 1000) + 3600;

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

// The shape that jose writes in admin_client/lib/auth.ts.
function token(claims: object, alg = 'HS256', secret = SECRET) {
  const body = `${encode({ alg })}.${encode({ sub: 'admin_user', iat: inAnHour - 3600, ...claims })}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}

void test('only a signed-in admin can change content or read drafts', async (t) => {
  process.env.JWT_SECRET = SECRET;
  t.mock.method(Resource, 'find', () => ({ sort: async () => [] }));
  const server = await serve(t);
  const status = async (method: string, path: string, cookie = '') => {
    const response = await fetch(server + path, {
      method,
      headers: { cookie },
      signal: AbortSignal.timeout(2000),
    });
    return response.status;
  };

  const routes: Array<[string, string]> = [
    ['POST', '/quiz'],
    ['PUT', '/quiz/1'],
    ['DELETE', '/quiz/1'],
    ['POST', '/resource'],
    ['POST', '/resource/upload'],
    ['PUT', '/resource/1'],
    ['DELETE', '/resource/1'],
    ['POST', '/resource/1/publish'],
    ['GET', '/resource'],
  ];
  for (const [method, path] of routes)
    assert.equal(await status(method, path), 401, `${method} ${path}`);

  const valid = token({ role: 'admin', exp: inAnHour });
  const cases: Array<[string, string, number]> = [
    ['valid', valid, 200],
    ['expired', token({ role: 'admin', exp: 1000 }), 401],
    ['another role', token({ role: 'editor', exp: inAnHour }), 401],
    ['another secret', token({ role: 'admin', exp: inAnHour }, 'HS256', 'guess'), 401],
    ['signed, but not as HS256', token({ role: 'admin', exp: inAnHour }, 'none'), 401],
    ['longer', `${valid}.${valid.split('.')[2]}`, 401],
    ['not a token', 'guess', 401],
    ['unsigned', token({ role: 'admin', exp: inAnHour }, 'none').replace(/[^.]+$/, ''), 401],
  ];
  for (const [name, value, want] of cases) {
    assert.equal(await status('GET', '/resource', `theme=x; auth_token=${value}`), want, name);
  }
  delete process.env.JWT_SECRET;
  assert.equal(await status('GET', '/resource', `auth_token=${valid}`), 401, 'no secret set');
});
