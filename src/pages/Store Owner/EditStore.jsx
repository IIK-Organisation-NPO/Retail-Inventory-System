// src/pages/Store Owner/EditStore.jsx
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

// Shared Components
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import OperatingHoursField from "../../components/Store Owner/OperatingHoursField";
import { useConfirmation } from "../../components/common/ConfirmationContext";

// Styles
import "../../Style/Store Owner/EditStore.css";

const API = "http://localhost:5000/api";

const SOUTH_AFRICAN_PROVINCES = [
  "Eastern Cape",
  "Free State",
  "Gauteng",
  "KwaZulu-Natal",
  "Limpopo",
  "Mpumalanga",
  "Northern Cape",
  "North West",
  "Western Cape",
];

const MAX_LOGO_SIZE = 2 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ["image/png", "image/jpeg", "image/svg+xml"];

// Parses "Mon-Fri 08:00-17:00" back into { fromDay, toDay, openTime, closeTime }
const parseOperatingHours = (raw = "") => {
  const dayMap = {
    Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday",
    Fri: "Friday", Sat: "Saturday", Sun: "Sunday",
  };
  const empty = { fromDay: "", toDay: "", openTime: "", closeTime: "" };
  if (!raw || typeof raw !== "string") return empty;

  const match = raw.match(/([A-Za-z]+)\s*-\s*([A-Za-z]+)[,\s]+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
  if (!match) return empty;

  const resolve = (name) => {
    const lower = name.toLowerCase();
    const full = Object.values(dayMap).find((d) => d.toLowerCase() === lower);
    if (full) return full;
    const title = name[0].toUpperCase() + name.slice(1, 3).toLowerCase();
    return dayMap[title] || "";
  };

  return {
    fromDay: resolve(match[1]),
    toDay: resolve(match[2]),
    openTime: match[3],
    closeTime: match[4],
  };
};

const EditStore = () => {
  const confirm = useConfirmation();
  const navigate = useNavigate();
  const { storeId } = useParams();
  const token = localStorage.getItem("token");

  // --- Remote data / loading ---
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [storeStatus, setStoreStatus] = useState("");
  const [companyType, setCompanyType] = useState("");

  // --- Form state (all inputs come from here) ---
  const [formData, setFormData] = useState({
    storeName: "",
    storeCategory: "Grocery & essentials",
    storeDescription: "",
    contactPerson: "",
    contactNumber: "",
    email: "",
    website: "",
    address: "",
    postalAddress: "",
    storeLocation: "",
    province: "",
    municipality: "",
    gpsCoordinates: "",
  });

  const [operatingHours, setOperatingHours] = useState({
    fromDay: "", toDay: "", openTime: "", closeTime: "",
  });
  const [operatingHoursError, setOperatingHoursError] = useState("");

  // --- Logo state ---
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [logoBase64, setLogoBase64] = useState("");
  const [logoError, setLogoError] = useState("");
  const [imageError, setImageError] = useState(false);
  const logoPreviewUrl = useRef("");

  // --- Save confirmation / success ---
  const [showSaveConfirmation, setShowSaveConfirmation] = useState(false);
  const [showSaveSuccess, setShowSaveSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  // --- Validation ---
  const [validationErrors, setValidationErrors] = useState({});

  // --- 1. FETCH THE REAL STORE FROM THE BACKEND ---
  useEffect(() => {
    let cancelled = false;

    // No token / no storeId → nothing to fetch. Defer the setState a microtask
    // so it is not synchronous with the effect body.
    if (!token || !storeId) {
      Promise.resolve().then(() => {
        if (!cancelled) setIsLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }

    const fetchStore = async () => {
      try {
        const response = await fetch(`${API}/stores/${storeId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) throw new Error(data.message || "Failed to load store");

        // Populate the form with the real values from the database
        setFormData({
          storeName: data.StoreName || "",
          storeCategory: data.Category || "Grocery & essentials",
          storeDescription: data.Description || "",
          contactPerson: data.ContactPerson || "",
          contactNumber: data.ContactNumber || "",
          email: data.Email || "",
          website: data.Website || "",
          address: data.Address || "",
          postalAddress: data.PostalAddress || "",
          storeLocation: data.Municipality || "",
          province: data.Province || "",
          municipality: data.Municipality || "",
          gpsCoordinates: data.GPSCoordinates || "",
        });

        setOperatingHours(parseOperatingHours(data.OperatingHours || ""));
        setRegistrationNumber(data.RegistrationNumber || "");
        setStoreStatus(data.Status || "");
        setCompanyType(data.companyType || "");

        // Show the store's current logo if it has one
        if (data.LogoFileName) {
          setLogoPreview(`${API}/stores/${storeId}/logo?t=${Date.now()}`);
        }
      } catch (err) {
        if (!cancelled) setLoadError(err.message);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchStore();

    return () => {
      cancelled = true;
    };
  }, [storeId, token]);

  // Cleanup the object URL we may have created for the logo preview
  useEffect(
    () => () => {
      if (logoPreviewUrl.current) URL.revokeObjectURL(logoPreviewUrl.current);
    },
    []
  );

  // --- Helpers ---
  const updateField = (field) => (event) => {
    setFormData((prev) => ({ ...prev, [field]: event.target.value }));
    if (validationErrors[field]) {
      setValidationErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const handleLogoChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
      setLogoError("Choose a PNG, JPG, or SVG image.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_LOGO_SIZE) {
      setLogoError("The image must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }

    if (logoPreviewUrl.current) URL.revokeObjectURL(logoPreviewUrl.current);
    const previewUrl = URL.createObjectURL(file);
    logoPreviewUrl.current = previewUrl;
    setLogoPreview(previewUrl);
    setLogoFile(file);
    setImageError(false);

    const reader = new FileReader();
    reader.onloadend = () => setLogoBase64(reader.result);
    reader.readAsDataURL(file);

    setLogoError("");
  };

  const handleRemoveLogo = async () => {
    const confirmed = await confirm({
      variant: "danger",
      title: "Remove store logo?",
      question: "Are you sure you want to remove the selected store logo?",
      confirmLabel: "Remove logo",
    });
    if (!confirmed) return;

    if (logoPreviewUrl.current) URL.revokeObjectURL(logoPreviewUrl.current);
    logoPreviewUrl.current = "";
    setLogoPreview("");
    setLogoFile(null);
    setLogoBase64("");
    setImageError(false);
    setLogoError("");
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.storeName.trim()) errors.storeName = "Enter the store name";
    if (!formData.storeDescription.trim()) errors.storeDescription = "Please enter a description";
    if (!formData.contactPerson.trim()) errors.contactPerson = "Please enter contact name";

    if (!formData.contactNumber.trim()) {
      errors.contactNumber = "Please enter contact number";
    } else {
      const mobileRegex = /^(?:\+27|0)[6-8][0-9]{8}$/;
      if (!mobileRegex.test(formData.contactNumber.replace(/\s/g, ""))) {
        errors.contactNumber =
          "Please enter a valid South African phone number (e.g., 0821234567 or +27821234567)";
      }
    }

    if (!formData.email.trim()) errors.email = "Enter a required email address";
    if (!formData.address.trim()) errors.address = "Enter a required physical address";
    if (!formData.postalAddress.trim()) errors.postalAddress = "Enter a required postal address";
    if (!formData.storeLocation.trim()) errors.storeLocation = "Enter a required store location";
    if (!formData.province.trim()) errors.province = "Select a province";

    return errors;
  };

  // --- 2. SAVE CHANGES TO THE BACKEND (PUT /api/stores/:storeId) ---
  const handleSaveChanges = (event) => {
    event.preventDefault();
    setSaveError("");

    let hasError = false;

    if (!operatingHours.fromDay || !operatingHours.toDay) {
      setOperatingHoursError("Choose both the first and last open day.");
      hasError = true;
    } else if (operatingHours.fromDay === operatingHours.toDay) {
      setOperatingHoursError("Can not approve same days");
      hasError = true;
    } else {
      setOperatingHoursError("");
    }

    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      hasError = true;
    } else {
      setValidationErrors({});
    }

    if (hasError) return;

    setShowSaveConfirmation(true);
  };

  const confirmSaveChanges = async () => {
    setShowSaveConfirmation(false);
    setIsSaving(true);
    setSaveError("");

    const payload = {
      storeName: formData.storeName.trim(),
      contactNumber: formData.contactNumber.trim(),
      email: formData.email.trim(),
      province: formData.province,
      municipality: formData.storeLocation.trim(),
      address: formData.address.trim(),
      operatingHours: `${operatingHours.fromDay.slice(0, 3)}-${operatingHours.toDay.slice(0, 3)} ${operatingHours.openTime}-${operatingHours.closeTime}`,
    };

    if (logoBase64) {
      payload.logoBase64 = logoBase64;
      payload.logoName = logoFile?.name || null;
      payload.logoType = logoFile?.type || null;
    }

    try {
      const response = await fetch(`${API}/stores/${storeId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || "Failed to save changes");
      }

      setShowSaveSuccess(true);
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const closeSaveSuccess = () => {
    setShowSaveSuccess(false);
    navigate("/store-owner/stores");
  };

  // CHANGED: confirm before discarding changes (from origin/kgotso).
  // Used by the Back button so navigating away doesn't silently lose edits.
  const handleCancel = async () => {
    const confirmed = await confirm({
      variant: "danger",
      title: "Discard store changes?",
      question: "Are you sure you want to leave without saving your store changes?",
      confirmLabel: "Discard changes",
    });
    if (confirmed) navigate("/store-owner/stores");
  };

  // --- Loading / error screens (kept from HEAD) ---
  if (isLoading) {
    return (
      <div className="app-layout">
        <StoreOwnerSidebar />
        <main
          className="main-content"
          style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh" }}
        >
          <p>Loading store details…</p>
        </main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="app-layout">
        <StoreOwnerSidebar />
        <main className="main-content" style={{ padding: "40px" }}>
          <div style={{ color: "red", backgroundColor: "#ffebee", padding: "15px", borderRadius: "5px" }} role="alert">
            {loadError}
          </div>
          <button type="button" className="btn-outline" onClick={() => navigate("/store-owner/stores")} style={{ marginTop: "20px" }}>
            Back to stores
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="app-layout">
      <StoreOwnerSidebar />

      <main className="main-content">
        {/* Page Header */}
        <header className="page-header">
          <div>
            <h1 className="page-title">Edit store</h1>
            <p className="page-subtitle">Update your store profile, contact details and logo.</p>
          </div>
          <div className="header-actions">
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu />
          </div>
        </header>

        <div className="store-profile-grid">
          {/* LEFT COLUMN (Form) */}
          <div className="profile-form-column">
            {/* Store Logo Card */}
            <div className="card logo-upload-card">
              <h2 className="form-title">Store logo</h2>
              <div className="logo-upload-row">
                {logoPreview && !imageError ? (
                  <img
                    src={logoPreview}
                    alt="Store logo preview"
                    className="avatar-large-initials logo-preview"
                    onError={() => setImageError(true)}
                  />
                ) : (
                  <div className="avatar-large-initials">
                    {(formData.storeName || "ST")
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join("")
                      .toUpperCase()}
                  </div>
                )}

                <div className="upload-actions">
                  <label className="btn-outline choose-logo-btn">
                    Upload logo
                    <input
                      type="file"
                      className="logo-file-input"
                      accept="image/png,image/jpeg,image/svg+xml"
                      onChange={handleLogoChange}
                      aria-label="Upload store logo"
                    />
                  </label>
                  <span className="upload-hint">PNG, JPG or SVG • Maximum 2 MB</span>
                  {logoFile && (
                    <div className="logo-file-details">
                      <span className="upload-hint">{logoFile.name}</span>
                      <button type="button" className="logo-remove-btn" onClick={handleRemoveLogo}>
                        Remove logo
                      </button>
                    </div>
                  )}
                  {logoError && <span className="upload-error" role="alert">{logoError}</span>}
                </div>
              </div>
            </div>

            {/* Store Details Card */}
            <div className="card store-details-card">
              <h2 className="form-title">Store details</h2>
              <p className="form-desc-small">Fields marked * are required.</p>

              <form id="edit-store-form" className="store-details-form" onSubmit={handleSaveChanges} noValidate>
                {/* Row 1 */}
                <div className="form-row">
                  <div className="input-group">
                    <label>Store / trading name *</label>
                    <input
                      type="text"
                      name="storeName"
                      className="form-input"
                      value={formData.storeName}
                      onChange={updateField("storeName")}
                    />
                    {validationErrors.storeName && (
                      <span className="field-error" style={{ color: "red", fontSize: "12px", marginTop: "5px", display: "block" }}>
                        {validationErrors.storeName}
                      </span>
                    )}
                  </div>
                  <div className="input-group">
                    <label>Store category *</label>
                    <select
                      name="storeCategory"
                      className="form-input select-input"
                      value={formData.storeCategory}
                      onChange={updateField("storeCategory")}
                    >
                      <option>Grocery & essentials</option>
                      <option>General dealer</option>
                      <option>Spaza shop</option>
                    </select>
                  </div>
                </div>

                {/* Store Description */}
                <div className="input-group">
                  <label>Store description *</label>
                  <textarea
                    name="storeDescription"
                    className="form-input"
                    rows="2"
                    value={formData.storeDescription}
                    onChange={updateField("storeDescription")}
                  />
                  {validationErrors.storeDescription && (
                    <span className="field-error" style={{ color: "red", fontSize: "12px", marginTop: "5px", display: "block" }}>
                      {validationErrors.storeDescription}
                    </span>
                  )}
                </div>

                {/* Row 2 */}
                <div className="form-row">
                  <div className="input-group">
                    <label>Contact person *</label>
                    <input
                      type="text"
                      name="contactPerson"
                      className="form-input"
                      value={formData.contactPerson}
                      onChange={updateField("contactPerson")}
                    />
                    {validationErrors.contactPerson && (
                      <span className="field-error" style={{ color: "red", fontSize: "12px", marginTop: "5px", display: "block" }}>
                        {validationErrors.contactPerson}
                      </span>
                    )}
                  </div>
                  <div className="input-group">
                    <label>Store contact number *</label>
                    <input
                      type="tel"
                      name="contactNumber"
                      className="form-input"
                      value={formData.contactNumber}
                      onChange={updateField("contactNumber")}
                    />
                    {validationErrors.contactNumber && (
                      <span className="field-error" style={{ color: "red", fontSize: "12px", marginTop: "5px", display: "block" }}>
                        {validationErrors.contactNumber}
                      </span>
                    )}
                  </div>
                </div>

                {/* Row 3 */}
                <div className="form-row">
                  <div className="input-group">
                    <label>Store email address *</label>
                    <input
                      type="email"
                      name="email"
                      className="form-input"
                      value={formData.email}
                      onChange={updateField("email")}
                    />
                    {validationErrors.email && (
                      <span className="field-error" style={{ color: "red", fontSize: "12px", marginTop: "5px", display: "block" }}>
                        {validationErrors.email}
                      </span>
                    )}
                  </div>
                  <div className="input-group">
                    <label>Website (optional)</label>
                    <input
                      type="text"
                      name="website"
                      className="form-input"
                      value={formData.website}
                      onChange={updateField("website")}
                    />
                  </div>
                </div>

                {/* Address Section */}
                <h3 className="section-subtitle">Store address</h3>

                <div className="input-group">
                  <label>Physical store address *</label>
                  <input
                    type="text"
                    name="address"
                    className="form-input"
                    value={formData.address}
                    onChange={updateField("address")}
                  />
                  {validationErrors.address && (
                    <span className="field-error" style={{ color: "red", fontSize: "12px", marginTop: "5px", display: "block" }}>
                      {validationErrors.address}
                    </span>
                  )}
                </div>

                {/* Row 4 */}
                <div className="form-row">
                  <div className="input-group">
                    <label>Postal address *</label>
                    <input
                      type="text"
                      name="postalAddress"
                      className="form-input"
                      value={formData.postalAddress}
                      onChange={updateField("postalAddress")}
                    />
                    {validationErrors.postalAddress && (
                      <span className="field-error" style={{ color: "red", fontSize: "12px", marginTop: "5px", display: "block" }}>
                        {validationErrors.postalAddress}
                      </span>
                    )}
                  </div>
                  <div className="input-group">
                    <label>Store location / area *</label>
                    <input
                      type="text"
                      name="storeLocation"
                      className="form-input"
                      value={formData.storeLocation}
                      onChange={updateField("storeLocation")}
                    />
                    {validationErrors.storeLocation && (
                      <span className="field-error" style={{ color: "red", fontSize: "12px", marginTop: "5px", display: "block" }}>
                        {validationErrors.storeLocation}
                      </span>
                    )}
                  </div>
                </div>

                {/* Row 5 */}
                <div className="form-row">
                  <div className="input-group">
                    <label>Province *</label>
                    <select
                      name="province"
                      className="form-input select-input"
                      value={formData.province}
                      onChange={updateField("province")}
                    >
                      <option value="" disabled>Select a province</option>
                      {SOUTH_AFRICAN_PROVINCES.map((province) => (
                        <option key={province}>{province}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Operating Hours */}
                <div className="input-group operating-hours-input-group">
                  <OperatingHoursField
                    value={operatingHours}
                    onChange={(hours) => {
                      setOperatingHours(hours);
                      if (hours.fromDay && hours.toDay) {
                        setOperatingHoursError(hours.fromDay === hours.toDay ? "Can not approve same days" : "");
                      }
                    }}
                    error={operatingHoursError}
                  />
                </div>
              </form>
            </div>
          </div>

          {/* RIGHT COLUMN (Sidebars) */}
          <div className="profile-sidebar-column">
            <div className="card company-summary-card">
              <h3 className="info-title">Registration details</h3>
              <a href="#" className="cipc-link">Existing store</a>
              <h4 className="company-name-small">{formData.storeName || "Store"}</h4>
              <div className="company-meta">
                <span className="meta-label">Registration number</span>
                <span className="meta-value">{registrationNumber || "—"}</span>
              </div>
              <div className="company-meta">
                <span className="meta-label">Company type</span>
                <span className="meta-value">{companyType || "—"}</span>
              </div>
              <div className="company-meta">
                <span className="meta-label">Store status</span>
                <span className="meta-value">{storeStatus || "—"}</span>
              </div>
              <p className="company-disclaimer">
                Changes apply to this store only.
              </p>
            </div>

            <div className="card info-help-card">
              <h3 className="info-title">Your store, up to date</h3>
              <p className="info-help-text">
                Update contact information and your store address whenever they change.
              </p>
              <p className="info-help-text">
                Staff assignments are managed separately in the Staff tab.
              </p>
            </div>

            <div className="card location-info-card">
              <h3 className="info-title">Location information</h3>
              <div className="input-group mt-4">
                <label>Municipality</label>
                <input
                  type="text"
                  name="municipality"
                  className="form-input"
                  value={formData.municipality}
                  onChange={updateField("municipality")}
                />
              </div>
              <div className="input-group">
                <label>GPS coordinates</label>
                <input
                  type="text"
                  name="gpsCoordinates"
                  className="form-input"
                  value={formData.gpsCoordinates}
                  onChange={updateField("gpsCoordinates")}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Action Row */}
        <div className="bottom-actions-row">
          <button
            type="button"
            className="btn-outline"
            onClick={handleCancel}
          >
            Back
          </button>
          <button
            type="submit"
            form="edit-store-form"
            className="btn-primary"
            disabled={isSaving}
          >
            {isSaving ? "Saving…" : "Save changes"}
          </button>
        </div>

        {/* Save error */}
        {saveError && (
          <div style={{ color: "red", backgroundColor: "#ffebee", padding: "10px", borderRadius: "5px", marginTop: "15px" }} role="alert">
            {saveError}
          </div>
        )}

        {/* Confirmation / Success dialog */}
        {(showSaveConfirmation || showSaveSuccess) && (
          <div className="edit-popup-backdrop">
            <section
              className="edit-popup"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="edit-popup-title"
              aria-describedby="edit-popup-message"
            >
              <h2 id="edit-popup-title">
                {showSaveConfirmation ? "Confirm changes" : "Changes saved"}
              </h2>
              <p id="edit-popup-message">
                {showSaveConfirmation
                  ? "Are you sure you want to save these changes?"
                  : "Your store has been updated successfully."}
              </p>
              <div className="edit-popup-actions">
                {showSaveConfirmation ? (
                  <>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => setShowSaveConfirmation(false)}
                    >
                      Cancel
                    </button>
                    <button type="button" className="btn-primary" autoFocus onClick={confirmSaveChanges}>
                      Yes, save changes
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn-primary" autoFocus onClick={closeSaveSuccess}>
                    Back to stores
                  </button>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};

export default EditStore;