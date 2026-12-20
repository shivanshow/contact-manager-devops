import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';
import { HttpError } from '../httpError.js';

const scrypt = promisify(scryptCallback);
const cookieName = 'contact_session';
const sessionLifetimeSeconds = 60 * 60 * 24 * 7;

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const derivedKey = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, passwordHash) {
  const [, saltHex, keyHex] = passwordHash.split('$');
  const expectedKey = Buffer.from(keyHex, 'hex');
  const actualKey = await scrypt(password, Buffer.from(saltHex, 'hex'), expectedKey.length);
  return timingSafeEqual(expectedKey, actualKey);
}

function validateCredentials(payload, isSignup) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new HttpError(400, 'Request body must be an object');
  }

  const { email, password, name } = payload;
  if (typeof email !== 'string' || typeof password !== 'string') {
    throw new HttpError(400, 'Email and password are required');
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new HttpError(400, 'Enter a valid email address');
  }
  if (password.length < 10 || password.length > 128) {
    throw new HttpError(400, 'Password must be between 10 and 128 characters');
  }

  if (isSignup && (typeof name !== 'string' || !name.trim() || name.trim().length > 100)) {
    throw new HttpError(400, 'Name is required and must be 100 characters or fewer');
  }

  return { name: name?.trim(), email: normalizedEmail, password };
}

function readCookie(request) {
  const cookie = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`));
  return cookie?.slice(cookieName.length + 1) || null;
}

function cookieSecurityAttribute() {
  if (process.env.COOKIE_SECURE === 'false') return '';
  if (process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production') {
    return '; Secure';
  }
  return '';
}

function setSessionCookie(response, token) {
  const secure = cookieSecurityAttribute();
  response.setHeader(
    'Set-Cookie',
    `${cookieName}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionLifetimeSeconds}${secure}`,
  );
}

function clearSessionCookie(response) {
  const secure = cookieSecurityAttribute();
  response.setHeader(
    'Set-Cookie',
    `${cookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`,
  );
}

export function createAuthRouter(authRepository) {
  const router = Router();

  router.post('/signup', async (request, response) => {
    const credentials = validateCredentials(request.body, true);
    const passwordHash = await hashPassword(credentials.password);
    let user;

    try {
      user = await authRepository.createUser({
        name: credentials.name,
        email: credentials.email,
        passwordHash,
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new HttpError(409, 'An account with this email already exists');
      }
      throw error;
    }

    const token = randomBytes(32).toString('hex');
    await authRepository.createSession({ tokenHash: hashToken(token), userId: user.id });
    setSessionCookie(response, token);
    response.status(201).json({ user });
  });

  router.post('/login', async (request, response) => {
    const credentials = validateCredentials(request.body, false);
    const user = await authRepository.findUserByEmail(credentials.email);
    const valid = user
      ? await verifyPassword(credentials.password, user.passwordHash)
      : false;

    if (!valid) {
      throw new HttpError(401, 'Email or password is incorrect');
    }

    const token = randomBytes(32).toString('hex');
    await authRepository.createSession({ tokenHash: hashToken(token), userId: user.id });
    setSessionCookie(response, token);
    response.json({ user: { id: user.id, name: user.name, email: user.email } });
  });

  router.get('/me', async (request, response) => {
    const token = readCookie(request);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
      throw new HttpError(401, 'Sign in to continue');
    }
    const user = await authRepository.findSession(hashToken(token));
    if (!user) {
      throw new HttpError(401, 'Sign in to continue');
    }
    response.json({ user });
  });

  router.post('/logout', async (request, response) => {
    const token = readCookie(request);
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      await authRepository.deleteSession(hashToken(token));
    }
    clearSessionCookie(response);
    response.status(204).end();
  });

  return router;
}

export function createRequireUser(authRepository) {
  return async (request, _response, next) => {
    const token = readCookie(request);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
      throw new HttpError(401, 'Sign in to continue');
    }
    const user = await authRepository.findSession(hashToken(token));
    if (!user) {
      throw new HttpError(401, 'Sign in to continue');
    }
    request.user = user;
    next();
  };
}
