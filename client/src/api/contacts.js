const contactsPath = '/api/contacts';

async function request(path = '', options) {
  let response;

  try {
    response = await fetch(`${contactsPath}${path}`, options);
  } catch {
    throw new Error('Unable to reach the server. Please try again.');
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error(body?.error || 'The request could not be completed.');
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

function jsonOptions(method, contact) {
  return {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(contact),
  };
}

export async function listContacts() {
  const { contacts } = await request();
  return contacts;
}

export async function getContact(id) {
  const { contact } = await request(`/${id}`);
  return contact;
}

export async function createContact(contact) {
  const { contact: created } = await request('', jsonOptions('POST', contact));
  return created;
}

export async function updateContact(id, contact) {
  const { contact: updated } = await request(
    `/${id}`,
    jsonOptions('PUT', contact),
  );
  return updated;
}

export function deleteContact(id) {
  return request(`/${id}`, { method: 'DELETE' });
}