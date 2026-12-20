function ContactList({ contacts, onDelete, onEdit }) {
  if (contacts.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon" aria-hidden="true">♡</div>
        <h3>No contacts yet</h3>
        <p>Add someone to keep their details close at hand.</p>
      </div>
    );
  }

  return (
    <ul className="contact-list" aria-label="Contacts">
      {contacts.map((contact) => (
        <li className="contact-card" key={contact.id}>
          <div className="contact-avatar" aria-hidden="true">
            {contact.name.trim().charAt(0).toUpperCase()}
          </div>
          <div className="contact-details">
            <h3>{contact.name}</h3>
            <p>{contact.email || 'No email provided'}</p>
            {contact.phone && <p>{contact.phone}</p>}
            {contact.notes && <p className="contact-notes">{contact.notes}</p>}
          </div>
          <div className="contact-actions">
            <button
              className="button button-secondary button-small"
              onClick={() => onEdit(contact)}
              type="button"
              aria-label={`Edit ${contact.name}`}
            >
              Edit
            </button>
            <button
              className="button button-danger button-small"
              onClick={() => onDelete(contact)}
              type="button"
              aria-label={`Delete ${contact.name}`}
            >
              Delete
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default ContactList;