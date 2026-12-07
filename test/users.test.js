import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { config } from '../src/config/config.js';
import User from '../src/models/User.js';

const password = 'una-clave-segura';
const testRunId = `${process.pid}-${Date.now()}`;
const testUserIds = [];
const users = {};
let baseUrl;
let server;

before(async () => {
  await mongoose.connect(config.mongoUrl);
  const hashedPassword = await bcrypt.hash(password, 4);

  for (const [userKey, role] of [
    ['user', 'user'],
    ['organizer', 'organizer'],
    ['admin', 'admin'],
  ]) {
    const user = await User.create({
      first_name: userKey,
      last_name: 'Test',
      email: `pre5-users-${testRunId}-${userKey}@example.test`,
      password: hashedPassword,
      role,
    });
    users[userKey] = user;
    testUserIds.push(user._id);
  }

  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  const cleanupErrors = [];

  if (server?.listening) {
    try {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    } catch (error) {
      cleanupErrors.push(error);
    }
  }

  if (mongoose.connection.readyState === 1) {
    try {
      await User.deleteMany({ _id: { $in: testUserIds } });
    } catch (error) {
      cleanupErrors.push(error);
    }
  }

  if (mongoose.connection.readyState !== 0) {
    try {
      await mongoose.disconnect();
    } catch (error) {
      cleanupErrors.push(error);
    }
  }

  if (cleanupErrors.length) {
    throw new AggregateError(cleanupErrors, 'Failed to clean up user test data');
  }
});

async function loginAs(userKey) {
  const response = await fetch(`${baseUrl}/api/sessions/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: users[userKey].email, password }),
  });

  assert.equal(response.status, 200);
  const setCookie = response.headers.get('set-cookie');
  assert.ok(setCookie);
  return setCookie.split(';', 1)[0];
}

async function requestUsers(cookie) {
  const headers = cookie ? { cookie } : {};
  return fetch(`${baseUrl}/api/users`, { headers });
}

function assertAuthorizationError(body, message) {
  assert.deepEqual(body, { status: 'error', message });
}

test('rejects user listing without an authenticated session', async () => {
  const response = await requestUsers();

  assert.equal(response.status, 401);
  assertAuthorizationError(await response.json(), 'No autenticado');
});

for (const userKey of ['user', 'organizer']) {
  test(`rejects user listing for the ${userKey} role`, async () => {
    const cookie = await loginAs(userKey);
    const response = await requestUsers(cookie);

    assert.equal(response.status, 403);
    assertAuthorizationError(
      await response.json(),
      'No tenés permisos para realizar esta acción'
    );
  });
}

test('admin can list users without exposing passwords', async () => {
  const cookie = await loginAs('admin');
  const response = await requestUsers(cookie);
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.status, 'success');
  assert.ok(Array.isArray(result.payload));
  assert.ok(result.payload.length >= testUserIds.length);
  assert.ok(
    result.payload.every(
      (user) => !Object.prototype.hasOwnProperty.call(user, 'password')
    )
  );

  const returnedIds = new Set(result.payload.map((user) => String(user._id)));
  for (const user of Object.values(users)) {
    assert.ok(returnedIds.has(String(user._id)));
  }
});
