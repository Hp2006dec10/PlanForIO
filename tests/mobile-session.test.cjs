/* eslint-disable @typescript-eslint/no-require-imports -- Isolate the Next.js request boundary while verifying real signed sessions. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);

process.env.SESSION_SECRET = 'mobile-session-test-secret';
let authorization = null;
let native = false;
let cookie;
let writtenCookie;
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (parent?.filename.endsWith('session.ts')) {
    if (request === 'server-only') return {};
    if (request === 'next/headers') return {
      headers: async () => new Headers({ ...(authorization ? { authorization } : {}), ...(native ? { 'x-planforio-client': 'native' } : {}) }),
      cookies: async () => ({ get: () => cookie ? { value: cookie } : undefined,
        set: (...args) => { writtenCookie = args; }, delete: () => { cookie = undefined; } }),
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { createSession, encrypt, getRequestSession } = require('../lib/session.ts');
Module._load = originalLoad;

test('native and browser requests verify the same signed session and reject invalid credentials', async () => {
  const token = await createSession('owner');
  assert.equal(writtenCookie[0], 'session');
  assert.equal(writtenCookie[1], token);
  assert.equal(writtenCookie[2].httpOnly, true);
  cookie = token;
  assert.equal((await getRequestSession()).userId, 'owner');
  cookie = undefined;
  authorization = 'Bearer ' + token;
  assert.equal((await getRequestSession()).userId, 'owner');
  authorization = 'bEaReR ' + token;
  assert.equal((await getRequestSession()).userId, 'owner');
  cookie = token;
  for (const invalid of ['Bearer invalid', 'Basic ' + token, 'Bearer ' + token + ' extra', 'Bearer ' + token.slice(0, -8) + 'tampered']) {
    authorization = invalid;
    assert.equal(await getRequestSession(), null, 'invalid explicit credentials must not fall back to a cookie');
  }
  const { SignJWT } = require('jose');
  authorization = 'Bearer ' + await new SignJWT({ userId: 'owner' }).setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('1 second ago').sign(new TextEncoder().encode(process.env.SESSION_SECRET));
  assert.equal(await getRequestSession(), null);
  authorization = null; cookie = undefined;
  assert.equal(await getRequestSession(), null);
  assert.equal(typeof await encrypt({ userId: 'owner', expiresAt: new Date() }), 'string');
});


test('native credentials have no automatic expiry while browser sessions still expire', async () => {
  const { decodeJwt } = require('jose');
  native = true;
  const token = await createSession('owner');
  assert.equal(decodeJwt(token).exp, undefined);
  assert.equal(typeof decodeJwt(writtenCookie[1]).exp, 'number');
  authorization = 'Bearer ' + token;
  assert.equal((await getRequestSession()).userId, 'owner');
  native = false; authorization = null;
});
