// src/pages/Store Owner/StoreOwner_Profile.jsx
// The signed-in store owner's personal details (opened from the avatar menu → Profile)
import { useCallback, useEffect, useState } from "react";
import "../../Style/Store Owner/StoreOwnerInventory.css";
import "../../Style/Store Owner/StoreOwner_Profile.css";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_ChangePassword_popup from "../../components/Store Owner/StoreOwner_ChangePassword_popup";
import { useConfirmation } from "../../components/common/ConfirmationContext";
import { STORES, readSavedStoreId, readStoreLogo, saveStoreLogo } from "../../data/stores";

// Mock data — replace with the signed-in user from the API
const OWNER = {
  name: "Sipho",
  surname: "Dlamini",
  email: "sipho@gmail.com",
  mobile: "0820000001",
  role: "Store Owner",
};

const TOAST_MS = 3000;
const MAX_LOGO_SIZE = 2 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ["image/png", "image/jpeg", "image/svg+xml"];

const digitsOnly = (value) => value.replace(/\D/g, "");

// "0820000001" -> "082 000 0001"
const formatMobile = (digits) => `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`.trim();

// "Sipho", "Dlamini" -> "SD"
const getInitials = (name, surname) => `${name.trim()[0] ?? ""}${surname.trim()[0] ?? ""}`.toUpperCase();

// Saved details -> what the form fields show
const toForm = (owner) => ({
  name: owner.name,
  surname: owner.surname,
  email: owner.email,
  mobile: formatMobile(owner.mobile),
});

const StoreOwner_Profile = () => {
  const confirm = useConfirmation();
  const [owner, setOwner] = useState(OWNER);
  const [form, setForm] = useState(() => toForm(OWNER));
  const [error, setError] = useState("");
  const [showPasswordPopup, setShowPasswordPopup] = useState(false);
  const [toast, setToast] = useState("");
  const [storeContext, setStoreContext] = useState(() => {
    const storeId = readSavedStoreId(STORES);
    return { storeId, logo: readStoreLogo(storeId) };
  });
  const [logoDrafts, setLogoDrafts] = useState({});
  const [logoError, setLogoError] = useState("");
  const selectedStore = STORES.find((store) => String(store.id) === storeContext.storeId) ?? STORES[0];
  const logoDraft = logoDrafts[storeContext.storeId] ?? storeContext.logo;

  // Only allow Save / Cancel once something has changed
  const isDirty =
    form.name.trim() !== owner.name ||
    form.surname.trim() !== owner.surname ||
    form.email.trim() !== owner.email ||
    digitsOnly(form.mobile) !== owner.mobile ||
    logoDraft !== storeContext.logo ||
    Object.keys(logoDrafts).length > 0;

  // Hide the success message after a few seconds
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const closePasswordPopup = useCallback(() => setShowPasswordPopup(false), []);

  const handleStoreChange = (store) => {
    const storeId = String(store.id);
    setStoreContext({ storeId, logo: readStoreLogo(storeId) });
    setLogoError("");
  };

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

    const uploadStoreId = storeContext.storeId;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setLogoError("Unable to read the selected logo.");
        return;
      }

      setLogoDrafts((current) => ({ ...current, [uploadStoreId]: reader.result }));
      setLogoError("");
    };
    reader.onerror = () => setLogoError("Unable to read the selected logo.");
    reader.onabort = () => setLogoError("Logo upload was cancelled.");
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = async () => {
    const confirmed = await confirm({
      variant: "danger",
      title: "Remove store logo?",
      question: `Are you sure you want to remove the ${selectedStore.name} logo?`,
      confirmLabel: "Remove logo",
    });
    if (!confirmed) return;

    setLogoDrafts((current) => ({ ...current, [storeContext.storeId]: "" }));
    setLogoError("");
  };

  const update = (field) => (e) => {
    setForm((current) => ({ ...current, [field]: e.target.value }));
    setError("");
  };

  const validate = () => {
    if (!form.name.trim()) return "Enter your name.";
    if (!form.surname.trim()) return "Enter your surname.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return "Enter a valid email address.";
    if (!/^0\d{9}$/.test(digitsOnly(form.mobile))) return "Enter a valid 10-digit mobile number, e.g. 082 000 0000.";
    return "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }

    const confirmed = await confirm({
      variant: "primary",
      title: "Save profile changes?",
      question: "Are you sure you want to save your profile and store logo changes?",
      confirmLabel: "Save changes",
    });
    if (!confirmed) return;

    try {
      Object.entries(logoDrafts).forEach(([storeId, logo]) => saveStoreLogo(storeId, logo));
    } catch (saveError) {
      console.error("Store logo save failed:", saveError);
      setLogoError("Unable to save the logo. Try a smaller image.");
      return;
    }

    const saved = {
      ...owner,
      name: form.name.trim(),
      surname: form.surname.trim(),
      email: form.email.trim(),
      mobile: digitsOnly(form.mobile),
    };
    // TODO: save the owner's details with the API
    setOwner(saved);
    setForm(toForm(saved));
    setStoreContext((current) => ({
      ...current,
      logo: logoDrafts[current.storeId] ?? current.logo,
    }));
    setLogoDrafts({});
    setLogoError("");
    setToast("Your profile was updated.");
  };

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
    setLogoDrafts({});
    setError("");
    setLogoError("");
  };

  const fullName = `${owner.name} ${owner.surname}`;

  return (
    <div className="so-layout">
      {/* =========================================
          SIDEBAR
          ========================================= */}
      <StoreOwnerSidebar />

      {/* =========================================
          MAIN CONTENT
          ========================================= */}
      <main className="so-main">
        {/* Page header: title, store selector, user menu */}
        <header className="so-header">
          <h1 className="so-page-title">Profile</h1>

          <div className="so-header-actions">
            <StoreOwner_StoreSwitcher onChange={handleStoreChange} />
            <StoreOwner_UserMenu name={fullName} role={owner.role} />
          </div>
        </header>

        {/* Profile details card */}
        <section className="pf-card" aria-labelledby="pf-name">
          {/* Who is signed in */}
          <div className="pf-identity">
            <span className="so-avatar pf-avatar" aria-hidden="true">
              {getInitials(owner.name, owner.surname)}
            </span>
            <div>
              <h2 id="pf-name" className="pf-name">{fullName}</h2>
              <p className="pf-role">{owner.role}</p>
            </div>
          </div>

          <div className="pf-store-logo">
            <div className="pf-store-logo-preview">
              {logoDraft ? (
                <img src={logoDraft} alt={`${selectedStore.name} logo`} />
              ) : (
                <span aria-label={`${selectedStore.name} logo placeholder`} role="img">
                  {selectedStore.name.split(/\s+/).map((word) => word[0]).join("").slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="pf-store-logo-details">
              <strong>Store logo</strong>
              <span>{selectedStore.name}</span>
              <div className="pf-store-logo-actions">
                <label className="pf-logo-button">
                  Change logo
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml"
                    onChange={handleLogoChange}
                    aria-label={`Change ${selectedStore.name} logo`}
                  />
                </label>
                {logoDraft && (
                  <button type="button" className="so-link-btn" onClick={handleRemoveLogo}>
                    Remove
                  </button>
                )}
              </div>
              <small>PNG, JPG or SVG · Maximum 2 MB</small>
            </div>
          </div>
          {logoError && <p className="pf-error" role="alert">{logoError}</p>}

          <form onSubmit={handleSubmit} noValidate>
            <div className="pf-grid">
              <div className="pf-field">
                <label htmlFor="pf-first-name">Name</label>
                <input
                  id="pf-first-name"
                  type="text"
                  className="pf-input"
                  value={form.name}
                  onChange={update("name")}
                  autoComplete="given-name"
                />
              </div>

              <div className="pf-field">
                <label htmlFor="pf-surname">Surname</label>
                <input
                  id="pf-surname"
                  type="text"
                  className="pf-input"
                  value={form.surname}
                  onChange={update("surname")}
                  autoComplete="family-name"
                />
              </div>

              <div className="pf-field">
                <label htmlFor="pf-email">Email address</label>
                <input
                  id="pf-email"
                  type="email"
                  className="pf-input"
                  value={form.email}
                  onChange={update("email")}
                  autoComplete="email"
                />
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
                />
              </div>
            </div>

            {/* Change password */}
            <div className="pf-password-row">
              <button type="button" className="so-link-btn" onClick={() => setShowPasswordPopup(true)}>
                Change password
              </button>
            </div>

            {error && <p className="pf-error" role="alert">{error}</p>}

            <div className="pf-actions">
              <button type="submit" className="pf-btn pf-btn-primary" disabled={!isDirty}>
                Save
              </button>
              <button type="button" className="pf-btn pf-btn-outline" onClick={handleCancel} disabled={!isDirty}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      </main>

      {/* =========================================
          CHANGE PASSWORD POPUP
          ========================================= */}
      {showPasswordPopup && (
        <StoreOwner_ChangePassword_popup
          onSave={() => setToast("Your password was changed.")}
          onClose={closePasswordPopup}
        />
      )}

      {/* Success message */}
      {toast && (
        <div className="pf-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
};

export default StoreOwner_Profile;
