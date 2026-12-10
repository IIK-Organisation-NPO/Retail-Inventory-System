import { useRef, useState } from "react";
import { useConfirmation } from "./ConfirmationContext";
import PasswordInput from "./PasswordInput";
import PasswordRequirements from "./PasswordRequirements";
import "../../Style/components/auth-account-recovery.css";

const OTP_LENGTH = 6;

const maskContact = (contact) => {
  if (contact.includes("@")) {
    const [name, domain] = contact.split("@");
    return `${name.slice(0, 1)}***@${domain}`;
  }
  return `${contact.slice(0, 2)}${"*".repeat(Math.max(0, contact.length - 4))}${contact.slice(-2)}`;
};

const meetsPasswordRequirements = (value) => value.length >= 8
  && /[A-Z]/.test(value)
  && /[a-z]/.test(value)
  && /\d/.test(value)
  && /[^A-Za-z0-9]/.test(value);

const VerifyAndResetModal = ({ contact, onClose, onComplete, onUseDifferentRecoveryCode }) => {
  const confirm = useConfirmation();
  const [code, setCode] = useState(Array(OTP_LENGTH).fill(""));
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const otpRefs = useRef([]);

  const handleCodeChange = (index, value) => {
    const digit = value.replace(/\D/g, "").slice(-1);
    const nextCode = [...code];
    nextCode[index] = digit;
    setCode(nextCode);
    setError("");
    if (digit && index < OTP_LENGTH - 1) otpRefs.current[index + 1].focus();
  };

  const handleCodeKeyDown = (index, event) => {
    if (event.key === "Backspace" && !code[index] && index > 0) {
      otpRefs.current[index - 1].focus();
    }
  };

  const handleCodePaste = (event) => {
    const digits = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!digits) return;
    event.preventDefault();
    const nextCode = Array(OTP_LENGTH).fill("");
    digits.split("").forEach((digit, index) => {
      nextCode[index] = digit;
    });
    setCode(nextCode);
    setError("");
    otpRefs.current[Math.min(digits.length, OTP_LENGTH - 1)].focus();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (code.join("").length !== OTP_LENGTH) {
      setError("Enter the 6-digit code.");
      return;
    }
    if (!meetsPasswordRequirements(password)) {
      setError("Password must meet all the requirements listed above.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    const confirmed = await confirm({
      variant: "primary",
      title: "Recover account?",
      question: "Are you sure you want to reset the password for this account?",
      confirmLabel: "Verify and reset password",
    });
    if (!confirmed) return;

    // TODO: verify the recovery code and contact OTP, then update the password through the API.
    onComplete();
  };

  return (
    <section
      className="auth-modal recovery-reset-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-reset-title"
    >
      <div className="auth-modal-header">
        <h2 id="recovery-reset-title">Verify and reset</h2>
        <button type="button" className="auth-modal-close" aria-label="Close" onClick={onClose}>×</button>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <p className="auth-modal-text">
          Enter the verification code sent to <strong>{maskContact(contact)}</strong>, then choose a new password.
        </p>

        <div className="otp-inputs" onPaste={handleCodePaste}>
          {code.map((digit, index) => (
            <input
              key={index}
              ref={(element) => { otpRefs.current[index] = element; }}
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              maxLength={1}
              className="otp-input"
              aria-label={`Verification digit ${index + 1}`}
              value={digit}
              onChange={(event) => handleCodeChange(index, event.target.value)}
              onKeyDown={(event) => handleCodeKeyDown(index, event)}
              autoFocus={index === 0}
            />
          ))}
        </div>

        <div className="input-group">
          <label htmlFor="recovery-new-password">New password</label>
          <PasswordInput
            id="recovery-new-password"
            className="form-input"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setError("");
            }}
            minLength={8}
            pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{8,}"
            title="Use at least 8 characters, including uppercase and lowercase letters, a number, and a special character."
            autoComplete="new-password"
          />
          <PasswordRequirements password={password} />
        </div>

        <div className="input-group">
          <label htmlFor="recovery-confirm-password">Confirm new password</label>
          <PasswordInput
            id="recovery-confirm-password"
            className="form-input"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setError("");
            }}
            minLength={8}
            pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{8,}"
            title="Use at least 8 characters, including uppercase and lowercase letters, a number, and a special character."
            autoComplete="new-password"
          />
        </div>

        <div className="auth-modal-note">This code expires in about 14 minute(s).</div>
        <p className="auth-recovery-demo-note">
          Recovery and password reset are demo-only until the account service is connected.
        </p>
        {error && <p className="field-error" role="alert">{error}</p>}

        <button type="submit" className="submit-btn">Verify and reset password</button>
        <button type="button" className="outline-btn" onClick={() => onUseDifferentRecoveryCode(contact)}>
          Use a different recovery code
        </button>
      </form>
    </section>
  );
};

export default VerifyAndResetModal;
