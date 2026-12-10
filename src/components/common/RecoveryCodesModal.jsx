import { useState } from "react";
import "../../Style/components/recovery-codes-modal.css";

const RecoveryCodesModal = ({ codes, onContinue }) => {
  const [copied, setCopied] = useState(false);
  const [hasSavedCodes, setHasSavedCodes] = useState(false);
  const [copyError, setCopyError] = useState("");

  const handleCopy = async () => {
    setCopyError("");
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable.");
      }

      await navigator.clipboard.writeText(codes.join("\n"));
      setCopied(true);
    } catch {
      setCopyError("Could not copy the codes. Select and copy them manually.");
    }
  };

  return (
    <div className="recovery-codes-overlay">
      <section
        className="recovery-codes-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="recovery-codes-title"
        aria-describedby="recovery-codes-description"
      >
        <h2 id="recovery-codes-title">Save your recovery codes</h2>
        <p id="recovery-codes-description" className="recovery-codes-description">
          Your email is verified. Save these codes somewhere safe. This demo displays them once; account
          recovery is not connected yet.
        </p>

        <ol className="recovery-codes-list" aria-label="Recovery codes">
          {codes.map((code, index) => (
            <li key={code}>
              <span className="recovery-code-number">{index + 1}.</span>
              <code>{code}</code>
            </li>
          ))}
        </ol>

        <p className="recovery-codes-warning">
          Do not share these codes. Anyone with a code could access your account if recovery is enabled.
        </p>

        <button type="button" className="recovery-codes-copy" onClick={handleCopy}>
          {copied ? "Copied" : "Copy codes"}
        </button>
        {copyError && <p className="recovery-codes-error" role="alert">{copyError}</p>}

        <label className="recovery-codes-confirm">
          <input
            type="checkbox"
            checked={hasSavedCodes}
            onChange={(event) => setHasSavedCodes(event.target.checked)}
          />
          <span>I have saved these recovery codes.</span>
        </label>

        <button
          type="button"
          className="recovery-codes-continue"
          disabled={!hasSavedCodes}
          onClick={onContinue}
        >
          Continue to sign in
        </button>
      </section>
    </div>
  );
};

export default RecoveryCodesModal;
