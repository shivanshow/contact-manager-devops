import express from 'express';
import { createContactRepository } from './contacts/contactRepository.js';
import { createContactRouter } from './contacts/contactRoutes.js';
import { createAuthRepository } from './auth/authRepository.js';
import { createAuthRouter, createRequireUser } from './auth/authRoutes.js';
import { pool } from './db/pool.js';

export function createApp({
  contactRepository = createContactRepository(pool),
  authRepository = createAuthRepository(pool),
} = {}) {
  const app = express();

  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(authRepository));
  app.use(
    '/api/contacts',
    createRequireUser(authRepository),
    createContactRouter(contactRepository),
  );

  app.use((_request, response) => {
    response.status(404).json({ error: 'Route not found' });
  });

  app.use((error, _request, response, next) => {
    if (response.headersSent) {
      return next(error);
    }

    const isMalformedJson = error.type === 'entity.parse.failed';
    const isPayloadTooLarge = error.type === 'entity.too.large';
    const status = isMalformedJson
      ? 400
      : isPayloadTooLarge
        ? 413
        : error.status >= 400 && error.status < 500
          ? error.status
          : 500;
    const message = isMalformedJson
      ? 'Request body must contain valid JSON'
      : isPayloadTooLarge
        ? 'Request body is too large'
        : status === 500
          ? 'Internal server error'
          : error.message;

    response.status(status).json({ error: message });
  });

  return app;
}