// src/pages/Store Owner/StoreOwner_Profile.jsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../../Style/Store Owner/StoreOwnerInventory.css";
import "../../Style/Store Owner/StoreOwner_Profile.css";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_ChangePassword_popup from "../../components/Store Owner/StoreOwner_ChangePassword_popup";
import VerifyEmailModal from "../../components/common/VerifyEmailModal";
import { useConfirmation } from "../../components/common/ConfirmationContext";

const API = "http://localhost:5000/api";
const API_URL = `${API}/owner`;
const LOGIN_ROUTE = "/login/store-owner-staff";
const TOAST_MS = 3000;
const MAX_LOGO_SIZE = 2 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ["image/png", "image/jpeg", "image/svg+xml"];

const FIELD_ERROR_STYLE = { color: "#c62828", fontSize: "0.85rem", marginTop: 4 };

const digitsOnly = (value = "") => String(value).replace(/\D/g, "");

const normaliseMobile = (value = "") => {
  let digits = digitsOnly(value);
  if (digits.length === 11 && digits.startsWith("27")) digits = `0${digits.slice(2)}`;
  return digits;
};

const formatMobile = (value) => {
  const clean = normaliseMobile(value);
  if (!clean) return "";
  return `${clean.slice(0, 3)} ${clean.slice(3, 6)} ${clean.slice(6)}`.trim();
};

const toForm = (owner) => ({
  email: owner.email,
  mobile: formatMobile(owner.mobile),
});

const getInitials = (name = "", surname = "") =>
  `${name.trim()[0] || ""}${surname.trim()[0] || ""}`.toUpperCase();

const getStoreInitials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

// Builds a cache-busting logo URL from the store id.
const buildLogoUrl = (storeId) =>
  storeId ? `${API}/stores/${storeId}/logo?t=${Date.now()}` : "";

const StoreOwner_Profile = () => {
  // CHANGED: adopt the confirmation hook from origin/kgotso.
  const confirm = useConfirmation();
  const navigate = useNavigate();

  const [owner, setOwner] = useState({
    name: "", surname: "", email: "", mobile: "", emailVerified: true, role: "Store Owner",
  });
  const [form, setForm] = useState({ email: "", mobile: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [showPasswordPopup, setShowPasswordPopup] = useState(false);
  const [showVerifyPopup, setShowVerifyPopup] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState("");
  const [toast, setToast] = useState("");

  const storeId = useMemo(() => localStorage.getItem("activeStoreId") || "", []);
  const [storeName, setStoreName] = useState(
    () => localStorage.getItem("activeStoreName") || ""
  );

  const [logoPreview, setLogoPreview] = useState(() => buildLogoUrl(storeId));
  const [logoDirty, setLogoDirty] = useState(false);
  const [logoFile, setLogoFile] = useState(null);
  const [logoBase64, setLogoBase64] = useState("");
  const [logoError, setLogoError] = useState("");
  const [logoBroken, setLogoBroken] = useState(false);

  const forceLogin = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("userName");
    localStorage.removeItem("userSurname");
    navigate(LOGIN_ROUTE);
  }, [navigate]);

  // --- 1. FETCH PROFILE ---
  useEffect(() => {
    const token = localStorage.getItem("token");
    let cancelled = false;

    if (!token) {
      Promise.resolve().then(() => {
        if (!cancelled) setIsLoading(false);
      });
      return () => { cancelled = true; };
    }

    const fetchProfile = async () => {
      try {
        const response = await fetch(`${API_URL}/profile`, {
          method: "GET",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        });

        if (cancelled) return;
        if (response.status === 401 || response.status === 403) {
          forceLogin();
          return;
        }

        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) throw new Error(data.message || "Failed to load profile");

        const fetchedOwner = {
          name: data.Name || "",
          surname: data.Surname || "",
          email: data.Email || "",
          mobile: normaliseMobile(data.MobileNumber),
          emailVerified: data.IsEmailVerified !== false,
          role: "Store Owner",
        };

        if (data.StoreName) setStoreName(data.StoreName);

        setOwner(fetchedOwner);
        setForm(toForm(fetchedOwner));
        localStorage.setItem("userName", fetchedOwner.name);
        localStorage.setItem("userSurname", fetchedOwner.surname);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchProfile();

    return () => { cancelled = true; };
  }, [forceLogin]);

  // Hide toast after a few seconds
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const closePasswordPopup = useCallback(() => setShowPasswordPopup(false), []);
  const closeVerifyPopup = useCallback(() => setShowVerifyPopup(false), []);

  // --- 2. LOGO PICKER (tracks a local draft, does NOT save yet) ---
  const handleLogoChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
      setLogoError("Choose a PNG, JPG, or SVG image.");
      return;
    }
    if (file.size === 0 || file.size > MAX_LOGO_SIZE) {
      setLogoError("Choose a non-empty image that is 2 MB or smaller.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setLogoError("Unable to read the selected logo.");
        return;
      }
      setLogoFile(file);
      setLogoBase64(reader.result);
      setLogoPreview(reader.result);
      setLogoDirty(true);
      setLogoBroken(false);
      setLogoError("");
    };
    reader.onerror = () => setLogoError("Unable to read the selected logo.");
    reader.readAsDataURL(file);
  };

  // --- 3. LOGO REMOVE (also just a local draft; saving is separate) ---
  // CHANGED: confirm before removing (from origin/kgotso).
  const handleRemoveLogo = async () => {
    const confirmed = await confirm({
      variant: "danger",
      title: "Remove store logo?",
      question: `Are you sure you want to remove the ${storeName || "store"} logo?`,
      confirmLabel: "Remove logo",
    });
    if (!confirmed) return;

    setLogoFile(null);
    setLogoBase64("");
    setLogoPreview("");
    setLogoDirty(true);
    setLogoBroken(false);
    setLogoError("");
  };

  // --- 4. SAVE LOGO TO DATABASE ---
  const saveLogoToDatabase = async () => {
    if (!logoDirty || !storeId) return true;

    const token = localStorage.getItem("token");
    try {
      const response = await fetch(`${API}/stores/${storeId}/logo`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          logoBase64: logoBase64 || null,
          logoName: logoFile?.name || null,
          logoType: logoFile?.type || null,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Failed to save logo");

      setLogoPreview(data.hasLogo ? buildLogoUrl(storeId) : "");
      setLogoDirty(false);
      setLogoFile(null);
      setLogoBase64("");
      setLogoBroken(false);
      return true;
    } catch (err) {
      setLogoError(err.message);
      return false;
    }
  };

  // --- 5. VALIDATION + FORM SAVE ---
  const update = (field) => (e) => {
    setForm((current) => ({ ...current, [field]: e.target.value }));
    setFieldErrors((current) => ({ ...current, [field]: "" }));
    setError("");
  };

  const validate = () => {
    const problems = {};
    if (!form.email.trim()) problems.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) problems.email = "Enter a valid email address.";
    if (!form.mobile.trim()) problems.mobile = "Enter your mobile number.";
    else if (!/^0\d{9}$/.test(digitsOnly(form.mobile))) problems.mobile = "Enter a valid 10-digit mobile number, e.g. 082 000 0000.";
    return problems;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const problems = validate();
    if (Object.keys(problems).length > 0) {
      setFieldErrors(problems);
      return;
    }

    // CHANGED: confirm before saving (from origin/kgotso). Placed after
    // validation so the user isn't asked to confirm an invalid form.
    const confirmed = await confirm({
      variant: "primary",
      title: "Save profile changes?",
      question: "Are you sure you want to save your profile and store logo changes?",
      confirmLabel: "Save changes",
    });
    if (!confirmed) return;

    setError("");
    setFieldErrors({});
    setLogoError("");
    setIsSaving(true);
    const token = localStorage.getItem("token");

    try {
      // 1. Save the logo to the DB FIRST (if it changed)
      const logoOk = await saveLogoToDatabase();
      if (!logoOk) {
        setIsSaving(false);
        return;
      }

      // 2. Save the email / mobile (if they changed)
      const profileChanged =
        form.email.trim() !== owner.email || digitsOnly(form.mobile) !== owner.mobile;

      let emailChanged = false;
      let emailSent = true;

      if (profileChanged) {
        const response = await fetch(`${API_URL}/profile`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            email: form.email.trim(),
            mobile: digitsOnly(form.mobile),
          }),
        });

        if (response.status === 401 || response.status === 403) {
          forceLogin();
          return;
        }

        const data = await response.json();
        if (!response.ok) {
          const err = new Error(data.message || "Failed to update profile");
          err.field = data.field;
          throw err;
        }

        emailChanged = Boolean(data.emailChanged);
        emailSent = Boolean(data.emailSent);

        const saved = {
          ...owner,
          email: form.email.trim(),
          mobile: digitsOnly(form.mobile),
          emailVerified: emailChanged ? false : owner.emailVerified,
        };
        setOwner(saved);
        setForm(toForm(saved));
      }

      // 3. Notify the user
      if (emailChanged) {
        setVerifyNotice(
          emailSent ? "" : "Your details were saved, but we couldn't send the code. Click \"Resend code\" to try again."
        );
        setShowVerifyPopup(true);
      } else {
        setToast("Your profile was updated successfully.");
      }
    } catch (err) {
      if (err.field === "email" || err.field === "mobile") {
        setFieldErrors({ [err.field]: err.message });
      } else {
        setError(err.message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const isDirty =
    logoDirty ||
    form.email.trim() !== owner.email ||
    digitsOnly(form.mobile) !== owner.mobile;

  const handleCancel = async () => {
    if (isDirty) {
      const confirmed = await confirm({
        variant: "danger",
        title: "Discard profile changes?",
        question: "Are you sure you want to discard your unsaved profile and store logo changes?",
        confirmLabel: "Discard changes",
      });
      if (!confirmed) return;
    }

    setForm(toForm(owner));
    setLogoDirty(false);
    setLogoFile(null);
    setLogoBase64("");
    setLogoPreview(buildLogoUrl(storeId));
    setLogoBroken(false);
    setFieldErrors({});
    setError("");
    setLogoError("");
  };

  // --- 6. EMAIL VERIFICATION ---
  const requestNewCode = useCallback(async () => {
    const token = localStorage.getItem("token");
    const response = await fetch(`${API_URL}/resend-email-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    });
    if (response.status === 401 || response.status === 403) {
      forceLogin();
      throw new Error("Your session has expired. Please sign in again.");
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Could not send the code");
  }, [forceLogin]);

  const handleVerifyNow = async () => {
    setError("");
    try {
      await requestNewCode();
      setVerifyNotice("");
      setShowVerifyPopup(true);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleEmailVerified = useCallback(() => {
    setOwner((current) => ({ ...current, emailVerified: true }));
    setToast("Your email address was verified successfully.");
  }, []);

  const handlePasswordChanged = useCallback(() => {
    setToast("Your password was changed successfully.");
  }, []);

  if (isLoading) {
    return (
      <div className="so-layout">
        <StoreOwnerSidebar />
        <main className="so-main" style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh" }}>
          <p>Loading your profile...</p>
        </main>
      </div>
    );
  }

  const fullName = `${owner.name} ${owner.surname}`.trim();
  const logoUrl = logoPreview;

  return (
    <div className="so-layout">
      <StoreOwnerSidebar />

      <main className="so-main">
        <header className="so-header">
          <h1 className="so-page-title">Profile</h1>
          <div className="so-header-actions">
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu name={fullName} role={owner.role} />
          </div>
        </header>

        <section className="pf-card" aria-labelledby="pf-name">
          <div className="pf-identity">
            <span className="so-avatar pf-avatar" aria-hidden="true">
              {getInitials(owner.name, owner.surname)}
            </span>
            <div>
              <h2 id="pf-name" className="pf-name">{fullName || "Store Owner"}</h2>
              <p className="pf-role">{owner.role}</p>
            </div>
          </div>

          {!owner.emailVerified && (
            <div className="pf-verify-banner" role="status">
              <span>Your email address is not verified.</span>
              <button type="button" className="so-link-btn" onClick={handleVerifyNow}>Verify now</button>
            </div>
          )}

          {storeId && (
            <div className="pf-store-logo">
              <div className="pf-store-logo-preview">
                {logoUrl && !logoBroken ? (
                  <img
                    key={logoUrl}
                    src={logoUrl}
                    alt="Store logo"
                    onError={() => setLogoBroken(true)}
                  />
                ) : (
                  <span role="img" aria-label="Store logo placeholder">
                    {getStoreInitials(storeName) || "ST"}
                  </span>
                )}
              </div>
              <div className="pf-store-logo-details">
                <strong>Store logo</strong>
                {storeName && <span>{storeName}</span>}
                <div className="pf-store-logo-actions">
                  <label className="pf-logo-button">
                    Change logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/svg+xml"
                      onChange={handleLogoChange}
                      aria-label="Change store logo"
                    />
                  </label>
                  {(logoPreview || logoFile) && (
                    <button type="button" className="so-link-btn" onClick={handleRemoveLogo}>
                      Remove
                    </button>
                  )}
                </div>
                <small>PNG, JPG or SVG · Maximum 2 MB</small>
                {logoError && (
                  <p className="pf-error" style={FIELD_ERROR_STYLE} role="alert">{logoError}</p>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="pf-grid">
              <div className="pf-field">
                <label htmlFor="pf-first-name">Name</label>
                <input id="pf-first-name" type="text" className="pf-input" value={owner.name} readOnly disabled />
              </div>

              <div className="pf-field">
                <label htmlFor="pf-surname">Surname</label>
                <input id="pf-surname" type="text" className="pf-input" value={owner.surname} readOnly disabled />
              </div>

              <div className="pf-field">
                <label htmlFor="pf-email">Email address</label>
                <input
                  id="pf-email"
                  type="email"
                  className="pf-input"
                  maxLength={50}
                  value={form.email}
                  onChange={update("email")}
                  autoComplete="email"
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? "pf-email-error" : undefined}
                />
                {fieldErrors.email && (
                  <p id="pf-email-error" className="pf-error" style={FIELD_ERROR_STYLE} role="alert">{fieldErrors.email}</p>
                )}
              </div>

              <div className="pf-field">
                <label htmlFor="pf-mobile">Mobile number</label>
                <input
                  id="pf-mobile"
                  type="tel"
                  inputMode="tel"
                  className="pf-input"
                  placeholder="082 000 0000"
                  value={form.mobile}
                  onChange={update("mobile")}
                  autoComplete="tel"
                  aria-invalid={Boolean(fieldErrors.mobile)}
                  aria-describedby={fieldErrors.mobile ? "pf-mobile-error" : undefined}
                />
                {fieldErrors.mobile && (
                  <p id="pf-mobile-error" className="pf-error" style={FIELD_ERROR_STYLE} role="alert">{fieldErrors.mobile}</p>
                )}
              </div>
            </div>

            <p className="pf-hint">
              Your name and surname cannot be changed here. If you change your email address,
              you will need to verify the new address.
            </p>

            <div className="pf-password-row">
              <button type="button" className="so-link-btn" onClick={() => setShowPasswordPopup(true)}>
                Change password
              </button>
            </div>

            {error && (
              <p className="pf-error" style={FIELD_ERROR_STYLE} role="alert">{error}</p>
            )}

            <div className="pf-actions">
              <button type="submit" className="pf-btn pf-btn-primary" disabled={!isDirty || isSaving}>
                {isSaving ? "Saving..." : "Save"}
              </button>
              <button type="button" className="pf-btn pf-btn-outline" onClick={handleCancel} disabled={!isDirty || isSaving}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      </main>

      {showPasswordPopup && (
        <StoreOwner_ChangePassword_popup onSave={handlePasswordChanged} onClose={closePasswordPopup} />
      )}

      {showVerifyPopup && (
        <VerifyEmailModal
          email={owner.email}
          role="OWNER"
          notice={verifyNotice}
          closeLabel="Verify later"
          onVerified={handleEmailVerified}
          onResend={requestNewCode}
          onClose={closeVerifyPopup}
        />
      )}

      {toast && (
        <div className="pf-toast" role="status" aria-live="polite">{toast}</div>
      )}
    </div>
  );
};

export default StoreOwner_Profile;