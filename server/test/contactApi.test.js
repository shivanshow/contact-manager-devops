import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';

function createMemoryRepository() {
  const contacts = new Map();
  let nextId = 1;

  return {
    async list(userId) {
      return [...contacts.values()]
        .filter((contact) => contact.userId === userId)
        .sort((first, second) => first.name.localeCompare(second.name))
        .map(({ userId: _userId, ...contact }) => contact);
    },

    async findById(id, userId) {
      const contact = contacts.get(id);
      if (!contact || contact.userId !== userId) return null;
      const { userId: _ownerId, ...visibleContact } = contact;
      return visibleContact;
    },

    async create(contact, userId) {
      const now = new Date().toISOString();
      const created = {
        id: nextId++,
        ...contact,
        createdAt: now,
        updatedAt: now,
        userId,
      };
      contacts.set(created.id, created);
      return this.findById(created.id, userId);
    },

    async update(id, contact, userId) {
      const existing = contacts.get(id);
      if (!existing || existing.userId !== userId) return null;
      contacts.set(id, {
        ...existing,
        ...contact,
        updatedAt: new Date().toISOString(),
      });
      return this.findById(id, userId);
    },

    async deleteById(id, userId) {
      const contact = contacts.get(id);
      if (!contact || contact.userId !== userId) return false;
      return contacts.delete(id);
    },
  };
}

function createMemoryAuthRepository() {
  const users = new Map();
  const sessions = new Map();
  let nextId = 1;

  return {
    async createUser({ name, email, passwordHash }) {
      if ([...users.values()].some((user) => user.email === email)) {
        const error = new Error('Duplicate email');
        error.code = 'ER_DUP_ENTRY';
        throw error;
      }
      const user = { id: nextId++, name, email, passwordHash };
      users.set(user.id, user);
      return { id: user.id, name, email };
    },

    async findUserByEmail(email) {
      return [...users.values()].find((user) => user.email === email) ?? null;
    },

    async createSession({ tokenHash, userId }) {
      sessions.set(tokenHash, { userId, expiresAt: new Date(Date.now() + 7 * 86400000) });
    },

    async findSession(tokenHash) {
      const session = sessions.get(tokenHash);
      if (!session || session.expiresAt <= new Date()) return null;
      const user = users.get(session.userId);
      return user ? { id: user.id, name: user.name, email: user.email } : null;
    },

    async deleteSession(tokenHash) {
      sessions.delete(tokenHash);
    },
  };
}

async function withServer(run, { contactRepository, authRepository } = {}) {
  const server = createApp({
    contactRepository: contactRepository ?? createMemoryRepository(),
    authRepository: authRepository ?? createMemoryAuthRepository(),
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();

  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

async function signUp(baseUrl, name = 'Ada Lovelace', email = 'ada@example.com') {
  const response = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, email, password: 'a good long password' }),
  });
  assert.equal(response.status, 201);
  return response.headers.get('set-cookie').split(';')[0];
}

test('supports signup, login, private contacts, and logout', async () => {
  await withServer(async (baseUrl) => {
    const cookie = await signUp(baseUrl);
    const session = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } });
    assert.equal(session.status, 200);
    assert.deepEqual((await session.json()).user, {
      id: 1,
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    });

    const createResponse = await fetch(`${baseUrl}/api/contacts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({
        name: 'Grace Hopper',
        email: 'grace@example.com',
        phone: '+1 555 0100',
        notes: 'Met at the conference',
      }),
    });
    assert.equal(createResponse.status, 201);
    const { contact: created } = await createResponse.json();
    assert.equal(created.name, 'Grace Hopper');
    assert.ok(created.id);

    const listResponse = await fetch(`${baseUrl}/api/contacts`, { headers: { cookie } });
    assert.equal(listResponse.status, 200);
    assert.deepEqual((await listResponse.json()).contacts, [created]);

    const updateResponse = await fetch(`${baseUrl}/api/contacts/${created.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ name: 'Grace Murray Hopper', email: 'grace@example.com' }),
    });
    assert.equal(updateResponse.status, 200);
    const { contact: updated } = await updateResponse.json();
    assert.equal(updated.name, 'Grace Murray Hopper');
    assert.equal(updated.phone, null);

    const secondCookie = await signUp(baseUrl, 'Katherine Johnson', 'katherine@example.com');
    const privateContact = await fetch(`${baseUrl}/api/contacts/${created.id}`, {
      headers: { cookie: secondCookie },
    });
    assert.equal(privateContact.status, 404);
    assert.deepEqual((await (await fetch(`${baseUrl}/api/contacts`, {
      headers: { cookie: secondCookie },
    })).json()).contacts, []);

    const deleteResponse = await fetch(`${baseUrl}/api/contacts/${created.id}`, {
      method: 'DELETE',
      headers: { cookie },
    });
    assert.equal(deleteResponse.status, 204);

    const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'ada@example.com', password: 'a good long password' }),
    });
    assert.equal(loginResponse.status, 200);
    const loginCookie = loginResponse.headers.get('set-cookie').split(';')[0];
    const logoutResponse = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { cookie: loginCookie },
    });
    assert.equal(logoutResponse.status, 204);
    const loggedOut = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { cookie: loginCookie },
    });
    assert.equal(loggedOut.status, 401);
  });
});

test('allows local HTTP cookies to be configured in production mode', async () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalCookieSecure = process.env.COOKIE_SECURE;
  process.env.NODE_ENV = 'production';
  process.env.COOKIE_SECURE = 'false';

  try {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          password: 'a good long password',
        }),
      });
      assert.equal(response.status, 201);
      assert.doesNotMatch(response.headers.get('set-cookie'), /;\s*Secure(?:;|$)/);
    });
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalCookieSecure === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = originalCookieSecure;
  }
});

test('rejects invalid credentials and private contact requests', async () => {
  await withServer(async (baseUrl) => {
    const unauthenticated = await fetch(`${baseUrl}/api/contacts`);
    assert.equal(unauthenticated.status, 401);

    const weakPassword = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Ada',
        email: 'ada@example.com',
        password: 'short',
      }),
    });
    assert.equal(weakPassword.status, 400);

    await signUp(baseUrl);
    const duplicate = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Ada',
        email: 'ADA@example.com',
        password: 'a good long password',
      }),
    });
    assert.equal(duplicate.status, 409);

    const wrongPassword = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'ada@example.com', password: 'wrong password' }),
    });
    assert.equal(wrongPassword.status, 401);
    assert.deepEqual(await wrongPassword.json(), { error: 'Email or password is incorrect' });
  });
});

test('rejects invalid contact data and malformed JSON', async () => {
  await withServer(async (baseUrl) => {
    const cookie = await signUp(baseUrl);
    const missingName = await fetch(`${baseUrl}/api/contacts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ email: 'ada@example.com' }),
    });
    assert.equal(missingName.status, 400);
    assert.deepEqual(await missingName.json(), { error: 'Name is required' });

    const invalidEmail = await fetch(`${baseUrl}/api/contacts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ name: 'Ada', email: 'not-an-email' }),
    });
    assert.equal(invalidEmail.status, 400);
    assert.deepEqual(await invalidEmail.json(), {
      error: 'Email must be a valid email address',
    });

    const malformedJson = await fetch(`${baseUrl}/api/contacts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: '{invalid json',
    });
    assert.equal(malformedJson.status, 400);
    assert.deepEqual(await malformedJson.json(), {
      error: 'Request body must contain valid JSON',
    });
  });
});

test('returns 400 for invalid IDs and 404 for missing contacts', async () => {
  await withServer(async (baseUrl) => {
    const cookie = await signUp(baseUrl);
    const invalidId = await fetch(`${baseUrl}/api/contacts/0`, { headers: { cookie } });
    assert.equal(invalidId.status, 400);
    assert.deepEqual(await invalidId.json(), {
      error: 'Contact ID must be a positive integer',
    });

    const missingContact = await fetch(`${baseUrl}/api/contacts/999`, { headers: { cookie } });
    assert.equal(missingContact.status, 404);
    assert.deepEqual(await missingContact.json(), { error: 'Contact not found' });
  });
});

test('does not expose repository errors in API responses', async () => {
  const failingRepository = {
    async list() {
      throw new Error('database password should remain private');
    },
  };

  await withServer(async (baseUrl) => {
    const cookie = await signUp(baseUrl);
    const response = await fetch(`${baseUrl}/api/contacts`, { headers: { cookie } });
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: 'Internal server error' });
  }, { contactRepository: failingRepository });
});
