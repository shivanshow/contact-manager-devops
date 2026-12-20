import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.jsx';
import { getCurrentUser, logIn, logOut, signUp } from './api/auth.js';
import {
  createContact,
  deleteContact,
  listContacts,
  updateContact,
} from './api/contacts.js';

vi.mock('./api/auth.js', () => ({
  getCurrentUser: vi.fn(),
  logIn: vi.fn(),
  logOut: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock('./api/contacts.js', () => ({
  createContact: vi.fn(),
  deleteContact: vi.fn(),
  listContacts: vi.fn(),
  updateContact: vi.fn(),
}));

const ada = {
  id: 1,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  phone: '+1 555 0100',
  notes: 'Met at a conference',
  createdAt: '2026-01-01 00:00:00',
  updatedAt: '2026-01-01 00:00:00',
};
const user = { id: 1, name: 'Ada Lovelace', email: 'ada@example.com' };

describe('kept application flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/');
    getCurrentUser.mockResolvedValue(null);
    signUp.mockResolvedValue(user);
    logIn.mockResolvedValue(user);
    logOut.mockResolvedValue(null);
    listContacts.mockResolvedValue([ada]);
    createContact.mockImplementation(async (contact) => ({
      id: 2,
      ...contact,
      createdAt: '2026-01-02 00:00:00',
      updatedAt: '2026-01-02 00:00:00',
    }));
    updateContact.mockImplementation(async (id, contact) => ({
      ...ada,
      ...contact,
      id,
      updatedAt: '2026-01-03 00:00:00',
    }));
    deleteContact.mockResolvedValue(null);
  });

  afterEach(() => cleanup());

  it('takes a new user from the landing page through signup and logout', async () => {
    const userAction = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Remember the little things.' })).toBeInTheDocument();
    await userAction.click(screen.getByRole('link', { name: 'Make your address book' }));
    expect(await screen.findByRole('heading', { name: 'Start your address book.' })).toBeInTheDocument();

    await userAction.type(screen.getByLabelText('Your name'), 'Ada Lovelace');
    await userAction.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await userAction.type(screen.getByLabelText(/^Password/), 'a good long password');
    await userAction.click(screen.getByRole('button', { name: 'Create your account' }));

    expect(await screen.findByRole('heading', { name: 'Your people.' })).toBeInTheDocument();
    expect(signUp).toHaveBeenCalledWith({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'a good long password',
    });

    await userAction.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Remember the little things.' })).toBeInTheDocument();
    expect(logOut).toHaveBeenCalledOnce();
  });

  it('creates, edits, and deletes a contact through separate pages', async () => {
    window.history.replaceState({}, '', '/contacts');
    getCurrentUser.mockResolvedValue(user);
    const userAction = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    await userAction.click(screen.getByRole('button', { name: /Add someone/ }));
    expect(await screen.findByRole('heading', { name: 'Add a contact' })).toBeInTheDocument();
    await userAction.type(screen.getByLabelText(/^Name/), 'Grace Hopper');
    await userAction.type(screen.getByLabelText('Email'), 'grace@example.com');
    await userAction.click(screen.getByRole('button', { name: 'Create contact' }));

    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(createContact).toHaveBeenCalledWith({
      name: 'Grace Hopper',
      email: 'grace@example.com',
      phone: null,
      notes: null,
    });
    expect(screen.getByRole('status')).toHaveTextContent('Contact added.');

    await userAction.click(screen.getByRole('button', { name: 'Edit Ada Lovelace' }));
    const nameInput = await screen.findByLabelText(/^Name/);
    await userAction.clear(nameInput);
    await userAction.type(nameInput, 'Ada Byron');
    await userAction.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Ada Byron')).toBeInTheDocument();
    expect(updateContact).toHaveBeenCalledWith(1, {
      name: 'Ada Byron',
      email: 'ada@example.com',
      phone: '+1 555 0100',
      notes: 'Met at a conference',
    });

    await userAction.click(screen.getByRole('button', { name: 'Delete Grace Hopper' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(deleteContact).not.toHaveBeenCalled();
    await userAction.click(screen.getByRole('button', { name: 'Remove person' }));
    await waitFor(() => expect(deleteContact).toHaveBeenCalledWith(2));
    expect(screen.queryByText('Grace Hopper')).not.toBeInTheDocument();
  });

  it('shows auth and contacts errors without losing a way forward', async () => {
    window.history.replaceState({}, '', '/login');
    getCurrentUser.mockResolvedValue(null);
    logIn.mockRejectedValueOnce(new Error('Email or password is incorrect'));
    const userAction = userEvent.setup();
    render(<App />);

    await userAction.type(await screen.findByLabelText('Email address'), 'ada@example.com');
    await userAction.type(screen.getByLabelText(/^Password/), 'incorrect password');
    await userAction.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect');

    await userAction.click(screen.getByRole('link', { name: 'Create an account' }));
    expect(await screen.findByRole('heading', { name: 'Start your address book.' })).toBeInTheDocument();
  });

  it('signs an existing user in and opens their address book', async () => {
    window.history.replaceState({}, '', '/login');
    const userAction = userEvent.setup();
    render(<App />);

    await userAction.type(await screen.findByLabelText('Email address'), 'ada@example.com');
    await userAction.type(screen.getByLabelText(/^Password/), 'a good long password');
    await userAction.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Your people.' })).toBeInTheDocument();
    expect(logIn).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'a good long password',
    });
  });
});
