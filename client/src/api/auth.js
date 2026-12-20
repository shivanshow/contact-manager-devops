async function request(path, options) {
  let response;
  try {
    response = await fetch(`/api/auth${path}`, {
      credentials: 'same-origin',
      ...options,
    });
  } catch {
    throw new Error('Unable to reach the server. Please try again.');
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error(body?.error || 'The request could not be completed.');
    error.status = response.status;
    throw error;
  }

  return response.status === 204 ? null : response.json();
}

function jsonOptions(body) {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export async function getCurrentUser() {
  try {
    const { user } = await request('/me');
    return user;
  } catch (error) {
    if (error.status === 401) return null;
    throw error;
  }
}

export async function signUp(credentials) {
  const { user } = await request('/signup', jsonOptions(credentials));
  return user;
}

export async function logIn(credentials) {
  const { user } = await request('/login', jsonOptions(credentials));
  return user;
}

export function logOut() {
  return request('/logout', { method: 'POST' });
}
