import { useState } from 'react';

const emptyContact = {
  name: '',
  email: '',
  phone: '',
  notes: '',
};

function ContactForm({ contact, error, isSaving, onCancel, onSubmit }) {
  const [fields, setFields] = useState({
    ...emptyContact,
    ...(contact
      ? {
          name: contact.name,
          email: contact.email ?? '',
          phone: contact.phone ?? '',
          notes: contact.notes ?? '',
        }
      : {}),
  });
  const [validationError, setValidationError] = useState('');

  function updateField(event) {
    const { name, value } = event.target;
    setFields((current) => ({ ...current, [name]: value }));
    setValidationError('');
  }

  function handleSubmit(event) {
    event.preventDefault();
    const name = fields.name.trim();
    const email = fields.email.trim();

    if (!name) {
      setValidationError('Name is required');
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setValidationError('Enter a valid email address');
      return;
    }

    onSubmit({
      name,
      email: email || null,
      phone: fields.phone.trim() || null,
      notes: fields.notes.trim() || null,
    });
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit} noValidate>
      <div className="form-heading">
        <div>
          <p className="eyebrow">Contact details</p>
          <h2>{contact ? 'Edit contact' : 'Add a contact'}</h2>
        </div>
        <p className="form-hint">Fields marked required must be filled in.</p>
      </div>

      <div className="form-grid">
        <label className="form-field" htmlFor="contact-name">
          Name <span className="required-label">Required</span>
          <input
            autoFocus
            id="contact-name"
            name="name"
            autoComplete="name"
            maxLength="255"
            onChange={updateField}
            required
            value={fields.name}
          />
        </label>

        <label className="form-field" htmlFor="contact-email">
          Email
          <input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength="254"
            onChange={updateField}
            value={fields.email}
          />
        </label>

        <label className="form-field" htmlFor="contact-phone">
          Phone
          <input
            id="contact-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            maxLength="50"
            onChange={updateField}
            value={fields.phone}
          />
        </label>

        <label className="form-field form-field-wide" htmlFor="contact-notes">
          Notes
          <textarea
            id="contact-notes"
            name="notes"
            maxLength="10000"
            onChange={updateField}
            rows="4"
            value={fields.notes}
          />
        </label>
      </div>

      {(validationError || error) && (
        <p className="form-error" role="alert">
          {validationError || error}
        </p>
      )}

      <div className="form-actions">
        <button
          className="button button-secondary"
          disabled={isSaving}
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
        <button className="button button-primary" disabled={isSaving} type="submit">
          {isSaving ? 'Saving…' : contact ? 'Save changes' : 'Create contact'}
        </button>
      </div>
    </form>
  );
}

export default ContactForm;