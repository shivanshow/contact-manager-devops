import { Router } from 'express';
import { HttpError } from '../httpError.js';
import { validateContactPayload } from './contactValidation.js';

function parseContactId(value) {
  if (!/^[1-9]\d*$/.test(value)) {
    throw new HttpError(400, 'Contact ID must be a positive integer');
  }

  const id = Number(value);
  if (!Number.isSafeInteger(id)) {
    throw new HttpError(400, 'Contact ID must be a positive integer');
  }

  return id;
}

export function createContactRouter(contactRepository) {
  const router = Router();

  router.get('/', async (request, response) => {
    const contacts = await contactRepository.list(request.user.id);
    response.json({ contacts });
  });

  router.post('/', async (request, response) => {
    const contact = await contactRepository.create(
      validateContactPayload(request.body),
      request.user.id,
    );
    response.status(201).json({ contact });
  });

  router.get('/:id', async (request, response) => {
    const contact = await contactRepository.findById(
      parseContactId(request.params.id),
      request.user.id,
    );

    if (!contact) {
      throw new HttpError(404, 'Contact not found');
    }

    response.json({ contact });
  });

  router.put('/:id', async (request, response) => {
    const id = parseContactId(request.params.id);
    const contact = await contactRepository.update(
      id,
      validateContactPayload(request.body),
      request.user.id,
    );

    if (!contact) {
      throw new HttpError(404, 'Contact not found');
    }

    response.json({ contact });
  });

  router.delete('/:id', async (request, response) => {
    const deleted = await contactRepository.deleteById(
      parseContactId(request.params.id),
      request.user.id,
    );

    if (!deleted) {
      throw new HttpError(404, 'Contact not found');
    }

    response.status(204).end();
  });

  return router;
}