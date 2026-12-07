import assert from 'node:assert/strict';
import test from 'node:test';
import { authorizeRoles } from '../src/middlewares/authorize.middleware.js';

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('requires an authenticated user before checking roles', () => {
  const response = createResponse();
  let nextCalled = false;

  authorizeRoles('admin')({}, response, () => {
    nextCalled = true;
  });

  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.body, {
    status: 'error',
    message: 'No autenticado',
  });
  assert.equal(nextCalled, false);
});

test('rejects a user without an allowed role', () => {
  const response = createResponse();
  let nextCalled = false;

  authorizeRoles('admin')({ user: { role: 'user' } }, response, () => {
    nextCalled = true;
  });

  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, {
    status: 'error',
    message: 'No tenés permisos para realizar esta acción',
  });
  assert.equal(nextCalled, false);
});

test('allows an authenticated user with an allowed role', () => {
  const response = createResponse();
  let nextCalled = false;

  authorizeRoles('admin', 'organizer')(
    { user: { role: 'organizer' } },
    response,
    () => {
      nextCalled = true;
    }
  );

  assert.equal(nextCalled, true);
  assert.equal(response.statusCode, null);
});
