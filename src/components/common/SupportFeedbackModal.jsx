import { createPortal } from "react-dom";
import { useState } from "react";
import "../../Style/components/supportFeedback.css";

const SUPPORT_EMAIL = "info@iik.co.za";
const FACEBOOK_URL = "https://web.facebook.com/profile.php?id=61580379807189";

const SupportIcon = ({ name }) => {
  if (name === "facebook") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M13.5 8H16V5h-2.5C11.3 5 10 6.4 10 8.7V11H8v3h2v5h3v-5h2.5l.5-3h-3V8.8c0-.5.2-.8.5-.8Z" />
      </svg>
    );
  }

  const paths = {
    headset: "M4 13v-2a8 8 0 0 1 16 0v2m-16-1h3v6H6a2 2 0 0 1-2-2v-4Zm16 0h-3v6h1a2 2 0 0 0 2-2v-4ZM17 19a5 5 0 0 1-4 2h-1",
    email: "M4 6h16v12H4zM4 7l8 6 8-6",
    idea: "M9 18h6m-5 3h4m-2-20a7 7 0 0 0-4 12.7c.5.4 1 1.1 1 2.3h6c0-1.2.5-1.9 1-2.3A7 7 0 0 0 12 1Z",
  };

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={paths[name]} />
    </svg>
  );
};

const buildMailto = (subject, body) =>
  `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

const CharacterCount = ({ value, maxLength }) => (
  <span className="support-feedback-character-count" aria-live="polite">
    {value.length}/{maxLength}
  </span>
);

const SupportFeedbackModal = ({ onClose }) => {
  const [view, setView] = useState("options");
  const [suggestion, setSuggestion] = useState("");
  const [improvement, setImprovement] = useState("");
  const [featureTitle, setFeatureTitle] = useState("");
  const [featureDescription, setFeatureDescription] = useState("");
  const [featureReason, setFeatureReason] = useState("");
  const [featureNotes, setFeatureNotes] = useState("");

  const closeOnEscape = (event) => {
    if (event.key === "Escape") onClose();
  };

  const sendSuggestion = (event) => {
    event.preventDefault();
    const body = [
      "Your suggestion:",
      suggestion.trim(),
      "",
      "Suggested improvement:",
      improvement.trim() || "Not provided",
    ].join("\n");
    window.location.href = buildMailto("Suggestions & improvements", body);
  };

  const prepareFeatureEmail = (event) => {
    event.preventDefault();
    const body = [
      `Feature title: ${featureTitle.trim()}`,
      "",
      "Feature description:",
      featureDescription.trim(),
      "",
      "Why would this improve the system?",
      featureReason.trim(),
      "",
      "Additional notes:",
      featureNotes.trim() || "Not provided",
    ].join("\n");
    window.location.href = buildMailto("Feature request", body);
  };

  const renderHeader = (title, subtitle) => (
    <div className="support-feedback-header">
      <span className="support-feedback-header-icon"><SupportIcon name="headset" /></span>
      <div>
        <h2 id="support-feedback-title">{title}</h2>
        <p>{subtitle}</p>
      </div>
      <button
        type="button"
        className="support-feedback-close"
        onClick={onClose}
        aria-label="Close support and feedback"
      >
        ×
      </button>
    </div>
  );

  const renderOptions = () => (
    <>
      {renderHeader("Support & feedback", "How can we help you?")}
      <div className="support-feedback-options">
        <button type="button" className="support-feedback-option" onClick={() => setView("suggestion")}>
          <span className="support-feedback-option-icon"><SupportIcon name="email" /></span>
          <span className="support-feedback-option-copy">
            <strong>Email support</strong>
            <small>{SUPPORT_EMAIL}</small>
          </span>
          <span className="support-feedback-option-arrow" aria-hidden="true">→</span>
        </button>
        <a
          className="support-feedback-option"
          href={FACEBOOK_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className="support-feedback-option-icon support-feedback-facebook-icon"><SupportIcon name="facebook" /></span>
          <span className="support-feedback-option-copy">
            <strong>Facebook</strong>
            <small>Visit IIK Organisation NPO</small>
          </span>
          <span className="support-feedback-option-arrow" aria-hidden="true">↗</span>
        </a>
        <button type="button" className="support-feedback-option" onClick={() => setView("feature")}>
          <span className="support-feedback-option-icon"><SupportIcon name="idea" /></span>
          <span className="support-feedback-option-copy">
            <strong>Request a feature</strong>
            <small>Suggest an improvement for the system</small>
          </span>
          <span className="support-feedback-option-arrow" aria-hidden="true">→</span>
        </button>
      </div>
    </>
  );

  const renderSuggestionForm = () => (
    <>
      {renderHeader("Suggestions & improvements", "Send platform feedback directly to IIK.")}
      <form className="support-feedback-form" onSubmit={sendSuggestion}>
        <div className="support-feedback-destination">
          <span>Email destination</span>
          <strong>{SUPPORT_EMAIL}</strong>
        </div>

        <label className="support-feedback-field">
          <span>Your suggestion</span>
          <textarea
            value={suggestion}
            onChange={(event) => setSuggestion(event.target.value)}
            placeholder="Tell us what you would like to see..."
            maxLength={1000}
            required
            autoFocus
          />
          <CharacterCount value={suggestion} maxLength={1000} />
        </label>

        <label className="support-feedback-field">
          <span>Suggested improvement <small>(optional)</small></span>
          <textarea
            value={improvement}
            onChange={(event) => setImprovement(event.target.value)}
            placeholder="How could this improve the system?"
            maxLength={1000}
          />
          <CharacterCount value={improvement} maxLength={1000} />
        </label>

        <div className="support-feedback-form-actions">
          <button type="submit" className="support-feedback-primary">Send by email</button>
          <a className="support-feedback-secondary" href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">
            Chat on Facebook
          </a>
        </div>
      </form>
    </>
  );

  const renderFeatureForm = () => (
    <>
      {renderHeader("Request a feature", "Share an idea to help us improve the platform.")}
      <button type="button" className="support-feedback-back" onClick={() => setView("options")}>
        ← Back to support options
      </button>
      <form className="support-feedback-form support-feedback-feature-form" onSubmit={prepareFeatureEmail}>
        <div className="support-feedback-destination">
          <span>Email subject</span>
          <strong>Feature request</strong>
        </div>

        <label className="support-feedback-field">
          <span>Feature title</span>
          <input
            value={featureTitle}
            onChange={(event) => setFeatureTitle(event.target.value)}
            placeholder="e.g. Export inventory to PDF"
            maxLength={80}
            required
            autoFocus
          />
          <CharacterCount value={featureTitle} maxLength={80} />
        </label>

        <label className="support-feedback-field">
          <span>Feature description</span>
          <textarea
            value={featureDescription}
            onChange={(event) => setFeatureDescription(event.target.value)}
            placeholder="Describe the feature and how it would work..."
            maxLength={1000}
            required
          />
          <CharacterCount value={featureDescription} maxLength={1000} />
        </label>

        <label className="support-feedback-field">
          <span>Why would this improve the system?</span>
          <textarea
            value={featureReason}
            onChange={(event) => setFeatureReason(event.target.value)}
            placeholder="Tell us how this would help you or others..."
            maxLength={500}
            required
          />
          <CharacterCount value={featureReason} maxLength={500} />
        </label>

        <label className="support-feedback-field">
          <span>Additional notes <small>(optional)</small></span>
          <textarea
            value={featureNotes}
            onChange={(event) => setFeatureNotes(event.target.value)}
            placeholder="Anything else we should know?"
            maxLength={500}
          />
          <CharacterCount value={featureNotes} maxLength={500} />
        </label>

        <button type="submit" className="support-feedback-primary">Prepare email</button>
      </form>
    </>
  );

  return createPortal(
    <div
      className="support-feedback-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={closeOnEscape}
    >
      <section
        className={`support-feedback-modal${view === "feature" ? " support-feedback-modal-feature" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="support-feedback-title"
      >
        {view === "options"
          ? renderOptions()
          : view === "suggestion"
            ? renderSuggestionForm()
            : renderFeatureForm()}
      </section>
    </div>,
    document.body
  );
};

export default SupportFeedbackModal;
