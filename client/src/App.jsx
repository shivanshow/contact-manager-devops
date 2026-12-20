import { useCallback, useEffect, useState } from 'react';
import ContactForm from './ContactForm.jsx';
import ContactList from './ContactList.jsx';
import { getCurrentUser, logIn, logOut, signUp } from './api/auth.js';
import {
  createContact,
  deleteContact,
  listContacts,
  updateContact,
} from './api/contacts.js';

function routePath() {
  return window.location.pathname.replace(/\/+$/, '') || '/';
}

function App() {
  const [path, setPath] = useState(routePath);
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [contactsReady, setContactsReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [contactToDelete, setContactToDelete] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [authError, setAuthError] = useState('');
  const [sessionError, setSessionError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const navigate = useCallback((nextPath, replace = false) => {
    if (replace) {
      window.history.replaceState({}, '', nextPath);
    } else {
      window.history.pushState({}, '', nextPath);
    }
    setPath(routePath());
    setAuthError('');
    setFormError('');
    setFeedback('');
  }, []);

  useEffect(() => {
    const handlePopState = () => setPath(routePath());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .catch((error) => {
        if (active) setSessionError(error.message);
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadContacts = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      setContacts(await listContacts());
    } catch (error) {
      if (error.status === 401) {
        setUser(null);
        navigate('/login', true);
      } else {
        setLoadError(error.message);
      }
    } finally {
      setIsLoading(false);
      setContactsReady(true);
    }
  }, []);

  useEffect(() => {
    if (user) loadContacts();
  }, [user, loadContacts]);

  useEffect(() => {
    if (!authReady) return;
    const isPrivatePage = path === '/contacts' || path.startsWith('/contacts/');
    if (isPrivatePage && !user) navigate('/login', true);
    else if ((path === '/login' || path === '/signup') && user) navigate('/contacts', true);
  }, [authReady, navigate, path, user]);

  async function submitAuth(event, mode) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const credentials = Object.fromEntries(formData.entries());
    setAuthBusy(true);
    setAuthError('');
    try {
      const signedInUser = mode === 'signup'
        ? await signUp(credentials)
        : await logIn(credentials);
      setUser(signedInUser);
      setSessionError('');
      navigate('/contacts', true);
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    setAuthBusy(true);
    try {
      await logOut();
      setUser(null);
      setContacts([]);
      navigate('/', true);
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  const editId = path.match(/^\/contacts\/(\d+)\/edit$/)?.[1];
  const editingContact = editId ? contacts.find(({ id }) => String(id) === editId) : null;
  const isContactForm = path === '/contacts/new' || Boolean(editId);
  const formIsLoading = Boolean(editId) && !contactsReady;

  async function saveContact(contactData) {
    setIsSaving(true);
    setFormError('');
    try {
      const savedContact = editingContact
        ? await updateContact(editingContact.id, contactData)
        : await createContact(contactData);
      setContacts((currentContacts) =>
        [...currentContacts.filter(({ id }) => id !== savedContact.id), savedContact]
          .sort((first, second) => first.name.localeCompare(second.name)),
      );
      navigate('/contacts');
      setFeedback(editingContact ? 'Contact updated.' : 'Contact added.');
    } catch (error) {
      if (error.status === 401) {
        setUser(null);
        navigate('/login', true);
      } else {
        setFormError(error.message);
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function confirmDelete() {
    if (!contactToDelete) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deleteContact(contactToDelete.id);
      setContacts((current) => current.filter(({ id }) => id !== contactToDelete.id));
      setFeedback('Contact removed.');
      setContactToDelete(null);
    } catch (error) {
      if (error.status === 401) {
        setUser(null);
        navigate('/login', true);
      } else {
        setDeleteError(error.message);
      }
    } finally {
      setIsDeleting(false);
    }
  }

  const link = (href, text, className = '') => (
    <a className={className} href={href} onClick={(event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(href);
    }}>{text}</a>
  );

  if (!authReady) {
    return <main className="boot-screen"><span className="brand-mark">c</span></main>;
  }

  if (path === '/login' || path === '/signup') {
    const isSignup = path === '/signup';
    return (
      <main className="auth-page">
        <div className="auth-topline">
          {link('/', <><span className="brand-mark">c</span><span className="brand-name">kept</span></>, 'brand-lockup')}
          {link(isSignup ? '/login' : '/signup', isSignup ? 'Already have an account? Sign in' : 'New here? Make an account', 'quiet-link')}
        </div>
        <section className="auth-card">
          <p className="eyebrow">{isSignup ? 'A little place for your people' : 'Good to have you back'}</p>
          <h1>{isSignup ? 'Start your address book.' : 'Pick up where you left off.'}</h1>
          <p className="auth-intro">
            {isSignup
              ? 'Keep names, numbers, and the small details that make a connection matter.'
              : 'Your people are right where you left them.'}
          </p>
          {sessionError && <p className="form-error" role="alert">{sessionError}</p>}
          <form className="auth-form" onSubmit={(event) => submitAuth(event, isSignup ? 'signup' : 'login')}>
            {isSignup && (
              <label className="form-field" htmlFor="account-name">
                Your name
                <input id="account-name" name="name" autoComplete="name" maxLength="100" required />
              </label>
            )}
            <label className="form-field" htmlFor="account-email">
              Email address
              <input id="account-email" name="email" type="email" autoComplete="email" maxLength="254" required />
            </label>
            <label className="form-field" htmlFor="account-password">
              Password
              <input id="account-password" name="password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} minLength="10" maxLength="128" required />
              {isSignup && <span className="field-note">At least 10 characters</span>}
            </label>
            {authError && <p className="form-error" role="alert">{authError}</p>}
            <button className="button button-primary auth-submit" disabled={authBusy} type="submit">
              {authBusy ? 'One moment…' : isSignup ? 'Create your account' : 'Sign in'}
            </button>
          </form>
          <p className="auth-switch">
            {isSignup ? 'Already keeping a book here?' : 'New to kept?'}{' '}
            {link(isSignup ? '/login' : '/signup', isSignup ? 'Sign in' : 'Create an account')}
          </p>
        </section>
        <p className="auth-footnote">Private by nature. Your contacts belong to you.</p>
      </main>
    );
  }

  if (path === '/') {
    return (
      <main className="landing-page">
        <header className="site-header">
          {link('/', <><span className="brand-mark">c</span><span className="brand-name">kept</span></>, 'brand-lockup')}
          <nav aria-label="Main navigation">
            {link('/login', 'Sign in', 'quiet-link')}
            {link('/signup', 'Make your address book', 'button button-primary')}
          </nav>
        </header>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">A home for your people</p>
            <h1>Remember the little things.</h1>
            <p className="hero-lede">A calm, considered place for the names, numbers, and notes you want to keep close.</p>
            {sessionError && <p className="form-error" role="alert">{sessionError}</p>}
            {link('/signup', <>Make a little room <span aria-hidden="true">↗</span></>, 'button button-primary hero-button')}
            <p className="hero-note">Just you and your address book. No noise.</p>
          </div>
          <div className="hero-art" aria-label="An illustrated page from a personal address book">
            <div className="paper-card">
              <div className="paper-top"><span>THE PEOPLE BOOK</span><span>NO. 01</span></div>
              <div className="paper-rule" />
              <div className="paper-entry">
                <div className="paper-avatar avatar-peach">M</div>
                <div><strong>Margot Bell</strong><span>Sunday market, always early</span></div>
                <span className="paper-star">✳</span>
              </div>
              <div className="paper-entry">
                <div className="paper-avatar avatar-sage">J</div>
                <div><strong>Jonah Reid</strong><span>+1 (415) 555 0184</span></div>
                <span className="paper-star">✳</span>
              </div>
              <div className="paper-entry">
                <div className="paper-avatar avatar-lilac">A</div>
                <div><strong>Ada Lovelace</strong><span>ada@example.com</span></div>
                <span className="paper-star">✳</span>
              </div>
              <div className="paper-footer"><span>GOOD PEOPLE, KEPT CLOSE</span><span>♡</span></div>
            </div>
            <div className="art-note">a note to remember <span>↙</span></div>
          </div>
        </section>
        <footer className="landing-footer">
          <span>Made for the people who make a place feel like home.</span>
          <span>kept with care <span aria-hidden="true">✳</span></span>
        </footer>
      </main>
    );
  }

  if (!user) {
    return <main className="boot-screen"><span className="brand-mark">c</span></main>;
  }

  return (
    <main className="workspace">
      <header className="workspace-header">
        {link('/contacts', <><span className="brand-mark">c</span><span className="brand-name">kept</span></>, 'brand-lockup')}
        <nav className="workspace-nav" aria-label="Account navigation">
          <span className="welcome-note">A good day to say hello, {user.name.split(' ')[0]}.</span>
          <button className="text-button" onClick={handleLogout} disabled={authBusy} type="button">Sign out</button>
        </nav>
      </header>
      <section className="workspace-content">
        {authError && <p className="form-error" role="alert">{authError}</p>}
        {feedback && <p className="feedback-message" role="status">{feedback}</p>}
        {isContactForm ? (
          <div className="edit-page">
            {link('/contacts', '← Back to your people', 'back-link')}
            {formIsLoading ? (
              <p className="state-message">Finding that person…</p>
            ) : editId && !editingContact ? (
              <div className="error-state" role="alert">
                <p>{loadError || 'That person could not be found in your book.'}</p>
                <button className="button button-secondary" onClick={() => navigate('/contacts')} type="button">Back to contacts</button>
              </div>
            ) : (
              <section className="content-panel form-panel">
                <ContactForm
                  key={editingContact?.id ?? 'new-contact'}
                  contact={editingContact}
                  error={formError}
                  isSaving={isSaving}
                  onCancel={() => navigate('/contacts')}
                  onSubmit={saveContact}
                />
              </section>
            )}
          </div>
        ) : (
          <>
            <div className="workspace-title">
              <div>
                <p className="eyebrow">Your own little address book</p>
                <h1>Your people.</h1>
                <p className="page-intro">The good ones, all in one place.</p>
              </div>
              <button className="button button-primary" onClick={() => navigate('/contacts/new')} type="button">
                <span aria-hidden="true">＋</span> Add someone
              </button>
            </div>
            <section className="content-panel" aria-labelledby="contacts-heading">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">Kept close</p>
                  <h2 id="contacts-heading">Your address book</h2>
                </div>
                {!isLoading && !loadError && (
                  <span className="contact-count">{contacts.length} {contacts.length === 1 ? 'person' : 'people'}</span>
                )}
              </div>
              {isLoading ? (
                <p className="state-message" role="status">Gathering your people…</p>
              ) : loadError ? (
                <div className="error-state" role="alert">
                  <p>Couldn’t open your address book. {loadError}</p>
                  <button className="button button-secondary" onClick={loadContacts} type="button">Try again</button>
                </div>
              ) : contacts.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon" aria-hidden="true">♡</div>
                  <h3>A good book starts with one.</h3>
                  <p>Add someone whose details you’d like to keep close.</p>
                  <button className="button button-secondary" onClick={() => navigate('/contacts/new')} type="button">Add your first person</button>
                </div>
              ) : (
                <ContactList
                  contacts={contacts}
                  onDelete={(contact) => {
                    setDeleteError('');
                    setContactToDelete(contact);
                  }}
                  onEdit={(contact) => navigate(`/contacts/${contact.id}/edit`)}
                />
              )}
            </section>
          </>
        )}
      </section>
      {contactToDelete && (
        <div className="dialog-backdrop">
          <section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-dialog-title">
            <p className="eyebrow">A moment before you go</p>
            <h2 id="delete-dialog-title">Remove {contactToDelete.name}?</h2>
            <p>Their details will be removed from your address book.</p>
            {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
            <div className="form-actions">
              <button className="button button-secondary" disabled={isDeleting} onClick={() => setContactToDelete(null)} type="button">Keep them</button>
              <button className="button button-danger" disabled={isDeleting} onClick={confirmDelete} type="button">
                {isDeleting ? 'Removing…' : 'Remove person'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default App;
