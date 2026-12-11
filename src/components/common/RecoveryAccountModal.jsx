import { useState } from "react";
import "../../Style/components/auth-account-recovery.css";

const RecoveryAccountModal = ({ initialContact = "", onBackToEmail, onClose, onSendVerificationCode }) => {
  const [recoveryCode, setRecoveryCode] = useState("");
  const [contact, setContact] = useState(initialContact);
  const [error, setError] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    const normalizedCode = recoveryCode.trim().toUpperCase();
    const recipient = contact.trim();
    const hasValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient);
    const digitCount = recipient.replace(/\D/g, "").length;
    const hasValidPhone = /^\+?[\d\s()-]+$/.test(recipient)
      && digitCount >= 7
      && digitCount <= 15;

    if (!/^[A-F0-9]{4}(?:-[A-F0-9]{4}){3}$/.test(normalizedCode)) {
      setError("Enter a valid recovery code.");
      return;
    }
    if (!hasValidEmail && !hasValidPhone) {
      setError("Enter a valid email address or mobile number.");
      return;
    }

    onSendVerificationCode({ recoveryCode: normalizedCode, contact: recipient });
  };

  return (
    <section
      className="auth-modal recovery-account-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-account-title"
    >
      <div className="auth-modal-header">
        <h2 id="recovery-account-title">Recover your account</h2>
        <button type="button" className="auth-modal-close" aria-label="Close" onClick={onClose}>×</button>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <p className="auth-modal-text">
          Use one saved recovery code and a new email address or mobile number. We will verify the new
          contact before changing your account.
        </p>

        <div className="input-group">
          <label htmlFor="recovery-code">Recovery code</label>
          <input
            id="recovery-code"
            type="text"
            className="form-input"
            value={recoveryCode}
            onChange={(event) => {
              setRecoveryCode(event.target.value);
              setError("");
            }}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="XXXX-XXXX-XXXX-XXXX"
            autoFocus
          />
        </div>

        <div className="input-group">
          <label htmlFor="recovery-contact">New email or mobile number</label>
          <input
            id="recovery-contact"
            type="text"
            className="form-input"
            value={contact}
            onChange={(event) => {
              setContact(event.target.value);
              setError("");
            }}
            autoComplete="off"
          />
        </div>

        <p className="auth-recovery-demo-note">
          Recovery-code validation and contact verification are demo-only until the account service is connected.
        </p>
        {error && <p className="field-error" role="alert">{error}</p>}

        <button type="submit" className="submit-btn">Send verification code</button>
        <button type="button" className="outline-btn" onClick={onBackToEmail}>
          Back to email reset
        </button>
      </form>
    </section>
  );
};

export default RecoveryAccountModal;
