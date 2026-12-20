import assert from 'node:assert/strict';
import test from 'node:test';
import { createContactRepository } from '../src/contacts/contactRepository.js';

test('binds contact data as parameters in MySQL statements', async () => {
  const calls = [];
  const savedContact = {
    id: 7,
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: null,
    notes: null,
    createdAt: '2026-01-01 00:00:00',
    updatedAt: '2026-01-01 00:00:00',
  };
  const fakePool = {
    async execute(statement, values) {
      calls.push({ statement, values });
      if (statement.startsWith('INSERT')) {
        return [{ insertId: savedContact.id }, []];
      }
      if (statement.startsWith('SELECT')) {
        return [[savedContact], []];
      }
      return [{ affectedRows: 1 }, []];
    },
  };
  const repository = createContactRepository(fakePool);
  const input = {
    name: savedContact.name,
    email: savedContact.email,
    phone: savedContact.phone,
    notes: savedContact.notes,
  };

  assert.deepEqual(await repository.create(input, 3), savedContact);
  assert.match(calls[0].statement, /VALUES \(\?, \?, \?, \?, \?\)/);
  assert.deepEqual(calls[0].values, [3, input.name, input.email, input.phone, input.notes]);
  assert.deepEqual(calls[1].values, [savedContact.id, 3]);

  assert.deepEqual(await repository.update(savedContact.id, input, 3), savedContact);
  assert.match(calls[2].statement, /WHERE id = \? AND user_id = \?$/);
  assert.deepEqual(calls[2].values, [input.name, input.email, input.phone, input.notes, savedContact.id, 3]);

  assert.equal(await repository.deleteById(savedContact.id, 3), true);
  assert.match(calls[4].statement, /WHERE id = \? AND user_id = \?$/);
  assert.deepEqual(calls[4].values, [savedContact.id, 3]);
});