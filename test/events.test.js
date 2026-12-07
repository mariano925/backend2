import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { config } from '../src/config/config.js';
import Event from '../src/models/Event.js';
import User from '../src/models/User.js';

const password = 'una-clave-segura';
const testRunId = `${process.pid}-${Date.now()}`;
const testEventDescription = `Evento de prueba ${testRunId}`;
const testUserIds = [];
const testEventIds = new Set();
const users = {};
let baseUrl;
let server;

const eventData = {
  title: 'Evento de prueba',
  description: testEventDescription,
  date: new Date('2027-05-20T18:00:00.000Z'),
  location: 'Auditorio de pruebas',
};

before(async () => {
  await mongoose.connect(config.mongoUrl);
  const hashedPassword = await bcrypt.hash(password, 4);

  for (const [userKey, role] of [
    ['user', 'user'],
    ['organizer', 'organizer'],
    ['otherOrganizer', 'organizer'],
    ['admin', 'admin'],
  ]) {
    const user = await User.create({
      first_name: userKey,
      last_name: 'Test',
      email: `pre5-events-${testRunId}-${userKey}@example.test`,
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
      await Event.deleteMany({
        $or: [
          { _id: { $in: [...testEventIds] } },
          { description: testEventDescription },
        ],
      });
    } catch (error) {
      cleanupErrors.push(error);
    }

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
    throw new AggregateError(cleanupErrors, 'Failed to clean up event test data');
  }
});

async function loginAs(role) {
  const response = await fetch(`${baseUrl}/api/sessions/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: users[role].email, password }),
  });

  assert.equal(response.status, 200);
  const setCookie = response.headers.get('set-cookie');
  assert.ok(setCookie);
  return setCookie.split(';', 1)[0];
}

async function requestEvent(method, path, { cookie, body } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers['content-type'] = 'application/json';

  return fetch(`${baseUrl}/api/events${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function createStoredEvent(organizer = users.organizer._id) {
  const event = await Event.create({ ...eventData, organizer });
  testEventIds.add(String(event._id));
  return event;
}

async function insertLegacyEvent() {
  const _id = new mongoose.Types.ObjectId();
  testEventIds.add(String(_id));
  await Event.collection.insertOne({ _id, ...eventData });
  return _id;
}

function assertAuthorizationError(responseBody, message) {
  assert.deepEqual(responseBody, {
    status: 'error',
    message,
  });
}

test('GET /api/events remains public', async () => {
  const response = await requestEvent('GET', '/');

  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, 'success');
});

test('rejects event creation without a cookie', async () => {
  const response = await requestEvent('POST', '/', { body: eventData });

  assert.equal(response.status, 401);
  assertAuthorizationError(await response.json(), 'No autenticado');
});

test('rejects event creation for a user role', async () => {
  const cookie = await loginAs('user');
  const response = await requestEvent('POST', '/', {
    cookie,
    body: eventData,
  });

  assert.equal(response.status, 403);
  assertAuthorizationError(
    await response.json(),
    'No tenés permisos para realizar esta acción'
  );
});

test('organizer creates an event with their own ID, ignoring body organizer', async () => {
  const cookie = await loginAs('organizer');
  const response = await requestEvent('POST', '/', {
    cookie,
    body: { ...eventData, organizer: String(users.admin._id) },
  });
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.equal(result.status, 'success');
  assert.ok(result.payload.id);
  assert.equal(result.payload.title, eventData.title);
  assert.equal(result.payload.description, eventData.description);
  assert.equal(result.payload.location, eventData.location);
  assert.equal(result.payload.organizer, String(users.organizer._id));

  const storedEvent = await Event.findById(result.payload.id).lean();
  assert.ok(storedEvent);
  assert.equal(String(storedEvent.organizer), String(users.organizer._id));
  testEventIds.add(String(storedEvent._id));
});

test('admin can create an event', async () => {
  const cookie = await loginAs('admin');
  const response = await requestEvent('POST', '/', {
    cookie,
    body: eventData,
  });
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.equal(result.payload.organizer, String(users.admin._id));
  const storedEvent = await Event.findById(result.payload.id).lean();
  assert.ok(storedEvent);
  assert.equal(String(storedEvent.organizer), String(users.admin._id));
  testEventIds.add(String(storedEvent._id));
});

test('event owner can update editable fields but cannot change organizer', async () => {
  const event = await createStoredEvent(users.organizer._id);
  const cookie = await loginAs('organizer');
  const response = await requestEvent('PUT', `/${event._id}`, {
    cookie,
    body: {
      title: 'Título actualizado',
      organizer: String(users.admin._id),
      _id: String(users.admin._id),
      createdAt: new Date('2000-01-01T00:00:00.000Z'),
      updatedAt: new Date('2000-01-01T00:00:00.000Z'),
    },
  });
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.payload.title, 'Título actualizado');
  assert.equal(result.payload.organizer, String(users.organizer._id));

  const storedEvent = await Event.findById(event._id).lean();
  assert.equal(storedEvent.title, 'Título actualizado');
  assert.equal(String(storedEvent.organizer), String(users.organizer._id));
  assert.notEqual(storedEvent.createdAt.toISOString(), '2000-01-01T00:00:00.000Z');
});

test('rejects an organizer updating another organizer event', async () => {
  const event = await createStoredEvent(users.otherOrganizer._id);
  const cookie = await loginAs('organizer');
  const response = await requestEvent('PUT', `/${event._id}`, {
    cookie,
    body: { title: 'No autorizado' },
  });

  assert.equal(response.status, 403);
  assertAuthorizationError(
    await response.json(),
    'No tenés permisos para realizar esta acción'
  );
  const storedEvent = await Event.findById(event._id).lean();
  assert.equal(storedEvent.title, eventData.title);
});

test('admin can update another organizer event', async () => {
  const event = await createStoredEvent(users.organizer._id);
  const cookie = await loginAs('admin');
  const response = await requestEvent('PUT', `/${event._id}`, {
    cookie,
    body: { location: 'Ubicación actualizada' },
  });
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.payload.location, 'Ubicación actualizada');
  assert.equal(result.payload.organizer, String(users.organizer._id));
  const storedEvent = await Event.findById(event._id).lean();
  assert.equal(storedEvent.location, 'Ubicación actualizada');
});

test('rejects deletion by another organizer and keeps the event', async () => {
  const event = await createStoredEvent(users.otherOrganizer._id);
  const cookie = await loginAs('organizer');
  const response = await requestEvent('DELETE', `/${event._id}`, { cookie });

  assert.equal(response.status, 403);
  assertAuthorizationError(
    await response.json(),
    'No tenés permisos para realizar esta acción'
  );
  assert.ok(await Event.findById(event._id));
});

test('event owner can delete their own event', async () => {
  const event = await createStoredEvent(users.organizer._id);
  const cookie = await loginAs('organizer');
  const response = await requestEvent('DELETE', `/${event._id}`, { cookie });
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.status, 'success');
  assert.equal(await Event.findById(event._id), null);
});

test('admin can delete another organizer event', async () => {
  const event = await createStoredEvent(users.organizer._id);
  const cookie = await loginAs('admin');
  const response = await requestEvent('DELETE', `/${event._id}`, { cookie });

  assert.equal(response.status, 200);
  assert.equal(await Event.findById(event._id), null);
});

test('requires authentication on all private event routes', async () => {
  const event = await createStoredEvent();
  const requests = [
    requestEvent('POST', '/', { body: eventData }),
    requestEvent('PUT', `/${event._id}`, { body: { title: 'No auth' } }),
    requestEvent('DELETE', `/${event._id}`),
  ];

  for (const response of await Promise.all(requests)) {
    assert.equal(response.status, 401);
    assertAuthorizationError(await response.json(), 'No autenticado');
  }
});

test('rejects an invalid event ObjectId before querying', async () => {
  const cookie = await loginAs('organizer');
  const response = await requestEvent('PUT', '/not-an-object-id', {
    cookie,
    body: { title: 'Invalid ID' },
  });

  assert.equal(response.status, 400);
  assertAuthorizationError(await response.json(), 'ID de evento inválido');
});

test('returns 404 for a valid but nonexistent event ID', async () => {
  const cookie = await loginAs('organizer');
  const missingId = new mongoose.Types.ObjectId();
  const response = await requestEvent('PUT', `/${missingId}`, {
    cookie,
    body: { title: 'Missing event' },
  });

  assert.equal(response.status, 404);
  assertAuthorizationError(await response.json(), 'Evento no encontrado');
});

test('admins can manage legacy events without organizer but organizers cannot', async () => {
  const eventId = await insertLegacyEvent();
  const organizerCookie = await loginAs('organizer');

  const organizerUpdate = await requestEvent('PUT', `/${eventId}`, {
    cookie: organizerCookie,
    body: { title: 'Organizer must not claim legacy event' },
  });
  assert.equal(organizerUpdate.status, 403);
  assertAuthorizationError(
    await organizerUpdate.json(),
    'No tenés permisos para realizar esta acción'
  );

  const organizerDelete = await requestEvent('DELETE', `/${eventId}`, {
    cookie: organizerCookie,
  });
  assert.equal(organizerDelete.status, 403);
  assertAuthorizationError(
    await organizerDelete.json(),
    'No tenés permisos para realizar esta acción'
  );

  const adminCookie = await loginAs('admin');
  const adminUpdate = await requestEvent('PUT', `/${eventId}`, {
    cookie: adminCookie,
    body: { title: 'Legacy event updated by admin' },
  });
  assert.equal(adminUpdate.status, 200);
  assert.equal((await Event.findById(eventId).lean()).organizer, undefined);

  const adminDelete = await requestEvent('DELETE', `/${eventId}`, {
    cookie: adminCookie,
  });
  assert.equal(adminDelete.status, 200);
  assert.equal(await Event.findById(eventId), null);
});
