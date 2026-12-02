import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

// Shared Components
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import OperatingHoursField from "../../components/Store Owner/OperatingHoursField";

// Styles
import "../../Style/Store Owner/EditStore.css";

const REGISTERED_COMPANY_ADDRESS = "18 Lagoon Drive, Umhlanga, KwaZulu-Natal, 4319";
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

const EditStore = () => {
  const navigate = useNavigate();
  const { storeId } = useParams();
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [logoBase64, setLogoBase64] = useState(""); // Added for DB storage
  const [logoError, setLogoError] = useState("");
  const [imageError, setImageError] = useState(false); // Tracks if the backend image fails to load
  const [removeLogo, setRemoveLogo] = useState(false);
  const [sameAsRegisteredAddress, setSameAsRegisteredAddress] = useState(false);
  const [physicalAddress, setPhysicalAddress] = useState("Pietermaritzburg, KwaZulu-Natal");
  
  // State for Operating Hours
  const [operatingHours, setOperatingHours] = useState({
    fromDay: "",
    toDay: "",
    openTime: "",
    closeTime: "",
  });
  const [operatingHoursError, setOperatingHoursError] = useState("");
  
  const [showSaveConfirmation, setShowSaveConfirmation] = useState(false);
  const [showSaveSuccess, setShowSaveSuccess] = useState(false);
  const [store, setStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailure, setLoadFailure] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [pendingUpdate, setPendingUpdate] = useState(null);
  const [saving, setSaving] = useState(false);

  // State for validation errors
  const [validationErrors, setValidationErrors] = useState({});
  
  const logoPreviewUrl = useRef("");

  const token = localStorage.getItem("token");

  useEffect(() => {
    if (!token) {
      navigate("/login/store-owner-staff", { replace: true });
      return undefined;
    }

    localStorage.setItem("activeStoreId", storeId);
    localStorage.setItem("spazanet.selectedStoreId", storeId);

    const controller = new AbortController();
    const loadStore = async () => {
      try {
        const response = await fetch(
          `http://localhost:5000/api/stores/${encodeURIComponent(storeId)}`,
          {
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Failed to load store details.");

        setStore(data);
        setPhysicalAddress(data.Address || "");
        setLogoPreview(
          `http://localhost:5000/api/stores/${encodeURIComponent(storeId)}/logo?t=${Date.now()}`
        );

        const hours = String(data.OperatingHours || "").match(
          /^(\w+) - (\w+), (\d{2}:\d{2}) - (\d{2}:\d{2})$/
        );
        if (hours) {
          setOperatingHours({
            fromDay: hours[1],
            toDay: hours[2],
            openTime: hours[3],
            closeTime: hours[4],
          });
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          setLoadFailure({ storeId, message: error.message });
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadStore();
    return () => controller.abort();
  }, [navigate, storeId, token]);

  useEffect(
    () => () => {
      if (logoPreviewUrl.current) URL.revokeObjectURL(logoPreviewUrl.current);
    },
    []
  );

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
    setRemoveLogo(false);
    setImageError(false); // Reset error state for new image
    
    // Convert file to Base64 for the Backend LONGBLOB
    const reader = new FileReader();
    reader.onloadend = () => {
      setLogoBase64(reader.result); 
    };
    reader.readAsDataURL(file);
    
    setLogoError("");
  };

  const handleRemoveLogo = () => {
    if (logoPreviewUrl.current) URL.revokeObjectURL(logoPreviewUrl.current);
    logoPreviewUrl.current = "";
    setLogoPreview("");
    setLogoFile(null);
    setLogoBase64(""); // Clear base64 data
    setRemoveLogo(true);
    setImageError(false);
    setLogoError("");
  };

  // Clear specific field error as the user types
  const clearError = (field) => {
    if (validationErrors[field]) {
      setValidationErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const validateForm = (formData) => {
    const errors = {};
    const storeName = formData.get("storeName")?.trim();
    const storeDescription = formData.get("storeDescription")?.trim();
    const contactNumber = formData.get("contactNumber")?.trim();
    const email = formData.get("email")?.trim();
    const municipality = formData.get("municipality")?.trim();
    
    if (!storeName) errors.storeName = "Enter required name";
    if (!storeDescription) errors.storeDescription = "Please enter a description";
    if (!contactNumber) {
      errors.contactNumber = "Please enter contact number";
    } else {
      const mobileRegex = /^(?:\+27|0)[6-8][0-9]{8}$/;
      if (!mobileRegex.test(contactNumber.replace(/\s/g, ''))) {
        errors.contactNumber = "Please enter a valid South African phone number (e.g., 0821234567 or +27821234567)";
      }
    }

    if (!email) errors.email = "Enter a required email address";
    if (!physicalAddress.trim()) errors.address = "Enter a required physical address";
    if (!municipality) errors.municipality = "Enter a required municipality";

    return errors;
  };

  const handleSaveChanges = (event) => {
    event.preventDefault();
    
    // 1. Gather all form data
    const formData = new FormData(event.target);
    
    let hasError = false;

    // 2. Check Operating Hours (Strict check for same days)
    if (!operatingHours.fromDay || !operatingHours.toDay) {
      setOperatingHoursError("Choose both the first and last open day.");
      hasError = true;
    } else if (operatingHours.fromDay === operatingHours.toDay) {
      setOperatingHoursError("Can not approve same days");
      hasError = true;
    } else if (!operatingHours.openTime || !operatingHours.closeTime) {
      setOperatingHoursError("Choose both opening and closing times.");
      hasError = true;
    } else {
      setOperatingHoursError("");
    }

    // 3. Validate standard fields
    const errors = validateForm(formData);
    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      hasError = true;
    } else {
      setValidationErrors({});
    }

    // 4. Stop if there are any errors
    if (hasError) {
      return;
    }

    const update = {
      storeName: formData.get("storeName"),
      contactNumber: formData.get("contactNumber"),
      email: formData.get("email"),
      province: formData.get("province"),
      municipality: formData.get("municipality"),
      address: physicalAddress,
      category: formData.get("storeCategory"),
      description: formData.get("storeDescription"),
      operatingHours: `${operatingHours.fromDay} - ${operatingHours.toDay}, ${operatingHours.openTime} - ${operatingHours.closeTime}`,
      removeLogo,
      ...(logoFile ? {
        logoName: logoFile.name,
        logoType: logoFile.type,
        logoBase64,
      } : {}),
    };

    setPendingUpdate(update);
    setSaveError("");
    setShowSaveConfirmation(true);
  };

  const confirmSaveChanges = async () => {
    if (!pendingUpdate) return;

    setSaving(true);
    try {
      const response = await fetch(
        `http://localhost:5000/api/stores/${encodeURIComponent(storeId)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(pendingUpdate),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to save store changes.");

      setStore((current) => ({ ...current, ...pendingUpdate }));
      setShowSaveConfirmation(false);
      setShowSaveSuccess(true);
    } catch (error) {
      setShowSaveConfirmation(false);
      setSaveError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const closeSaveSuccess = () => {
    navigate("/store-owner/stores");
  };

  const loadError = loadFailure?.storeId === storeId ? loadFailure.message : "";

  if (loading || (!loadError && store && String(store.StoreID) !== storeId)) {
    return (
      <div className="app-layout">
        <StoreOwnerSidebar />
        <main className="main-content"><p>Loading store details...</p></main>
      </div>
    );
  }

  if (loadError || !store) {
    return (
      <div className="app-layout">
        <StoreOwnerSidebar />
        <main className="main-content">
          <p role="alert">{loadError || "Store details could not be loaded."}</p>
          <button type="button" className="btn-outline" onClick={() => navigate("/store-owner/stores")}>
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
            <StoreOwner_StoreSwitcher key={storeId} readOnly />
            <StoreOwner_UserMenu />
          </div>
        </header>

        {saveError && (
          <div role="alert" className="upload-error" style={{ marginBottom: "16px" }}>
            {saveError}
          </div>
        )}

        {/* Main Content Grid */}
        <div className="store-profile-grid" key={store.StoreID}>
          
          {/* LEFT COLUMN (Form) */}
          <div className="profile-form-column">
            
            {/* Store Logo Card */}
            <div className="card logo-upload-card">
              <h2 className="form-title">Store logo</h2>
              <div className="logo-upload-row">
                
                {/* LOGO DISPLAY LOGIC */}
                {logoPreview && !imageError ? (
                  <img 
                    src={logoPreview} 
                    alt="Store logo preview" 
                    className="avatar-large-initials logo-preview" 
                    onError={() => setImageError(true)} // Fallback if backend returns 404
                  />
                ) : (
                  <div className="avatar-large-initials">
                    {String(store.StoreName || "").split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toUpperCase()}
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
                  <span className="upload-hint">
                    PNG, JPG or SVG • Maximum 2 MB
                  </span>
                  {(logoFile || logoPreview) && (
                    <div className="logo-file-details">
                      {logoFile && <span className="upload-hint">{logoFile.name}</span>}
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
                      defaultValue={store.StoreName || ""}
                      onChange={() => clearError("storeName")}
                    />
                    {validationErrors.storeName && <span className="field-error" style={{ color: 'red', fontSize: '12px', marginTop: '5px', display: 'block' }}>{validationErrors.storeName}</span>}
                  </div>
                  <div className="input-group">
                    <label>Store category *</label>
                    <select name="storeCategory" className="form-input select-input" defaultValue={store.StoreCategory || "Grocery & essentials"}>
                      <option>Grocery & essentials</option>
                      <option>General dealer</option>
                      <option>Spaza shop</option>
                      {store.StoreCategory && !["Grocery & essentials", "General dealer", "Spaza shop"].includes(store.StoreCategory) && (
                        <option>{store.StoreCategory}</option>
                      )}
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
                    defaultValue={store.StoreDescription || ""}
                    onChange={() => clearError("storeDescription")}
                  />
                  {validationErrors.storeDescription && <span className="field-error" style={{ color: 'red', fontSize: '12px', marginTop: '5px', display: 'block' }}>{validationErrors.storeDescription}</span>}
                </div>

                {/* Row 2 */}
                <div className="form-row">
                  <div className="input-group">
                    <label>Store contact number *</label>
                    <input 
                      type="tel" 
                      name="contactNumber" 
                      className="form-input" 
                      defaultValue={store.ContactNumber || ""}
                      onChange={() => clearError("contactNumber")}
                    />
                    {validationErrors.contactNumber && <span className="field-error" style={{ color: 'red', fontSize: '12px', marginTop: '5px', display: 'block' }}>{validationErrors.contactNumber}</span>}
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
                      defaultValue={store.Email || ""}
                      onChange={() => clearError("email")}
                    />
                    {validationErrors.email && <span className="field-error" style={{ color: 'red', fontSize: '12px', marginTop: '5px', display: 'block' }}>{validationErrors.email}</span>}
                  </div>
                </div>

                {/* Address Section */}
                <h3 className="section-subtitle">Store address</h3>
                
                <div className="checkbox-group mb-4">
                  <input
                    type="checkbox"
                    id="sameAddress"
                    checked={sameAsRegisteredAddress}
                    onChange={(event) => {
                      const isChecked = event.target.checked;
                      setSameAsRegisteredAddress(isChecked);
                      setPhysicalAddress(isChecked ? REGISTERED_COMPANY_ADDRESS : "");
                      clearError("address");
                    }}
                  />
                  <label htmlFor="sameAddress">Same as the company's registered address</label>
                </div>

                <div className="input-group">
                  <label>Physical store address *</label>
                  <input
                    type="text"
                    name="address"
                    className="form-input"
                    value={physicalAddress}
                    onChange={(event) => {
                      setPhysicalAddress(event.target.value);
                      clearError("address");
                    }}
                    readOnly={sameAsRegisteredAddress}
                  />
                  {validationErrors.address && <span className="field-error" style={{ color: 'red', fontSize: '12px', marginTop: '5px', display: 'block' }}>{validationErrors.address}</span>}
                </div>

                {/* Province */}
                <div className="form-row">
                  <div className="input-group">
                    <label>Province *</label>
                    <select name="province" className="form-input select-input" defaultValue={store.Province || "KwaZulu-Natal"}>
                      {SOUTH_AFRICAN_PROVINCES.map((province) => (
                        <option key={province}>{province}</option>
                      ))}
                    </select>
                  </div>
                </div>
                
                {/* Operating Hours Component */}
                <div className="input-group operating-hours-input-group">
                  <OperatingHoursField
                    value={operatingHours}
                    onChange={(hours) => {
                      setOperatingHours(hours);
                      // Clear error if fixed, show error if same day selected
                      if (hours.fromDay && hours.toDay) {
                        if (hours.fromDay === hours.toDay) {
                           setOperatingHoursError("Can not approve same days");
                        } else {
                           setOperatingHoursError("");
                        }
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
            
            {/* Registration Details */}
            <div className="card company-summary-card">
              <h3 className="info-title">Registration details</h3>
              <a href="#" className="cipc-link">Existing store</a>
              
              <h4 className="company-name-small">{store.StoreName}</h4>
              
              <div className="company-meta">
                <span className="meta-label">Registration number</span>
                <span className="meta-value">{store.RegistrationNumber || "Not provided"}</span>
              </div>
              
              <div className="company-meta">
                <span className="meta-label">Store status</span>
                <span className="meta-value">{store.Status || "Unknown"}</span>
              </div>
              
              <p className="company-disclaimer">
                Changes apply to this store only.
              </p>
            </div>

            {/* Your store, up to date */}
            <div className="card info-help-card">
              <h3 className="info-title">Your store, up to date</h3>
              <p className="info-help-text">
                Update contact information and your store address whenever they change.
              </p>
              <p className="info-help-text">
                Staff assignments are managed separately in the Staff tab.
              </p>
            </div>

            {/* Location Information */}
            <div className="card location-info-card">
              <h3 className="info-title">Location information</h3>
              
              <div className="input-group mt-4">
                <label>Municipality *</label>
                <input
                  type="text"
                  name="municipality"
                  form="edit-store-form"
                  className="form-input"
                  defaultValue={store.Municipality || ""}
                  onChange={() => clearError("municipality")}
                />
                {validationErrors.municipality && <span className="field-error" style={{ color: 'red', fontSize: '12px', marginTop: '5px', display: 'block' }}>{validationErrors.municipality}</span>}
              </div>
            </div>

          </div>
        </div>

        {/* Bottom Action Row */}
        <div className="bottom-actions-row">
          <button 
            type="button"
            className="btn-outline" 
            onClick={() => navigate("/store-owner/stores")}
          >
            Back to stores
          </button>
          
          <button 
            type="submit"
            form="edit-store-form"
            className="btn-primary"
          >
            Save changes
          </button>
        </div>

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
                  : "Changes saved successfully."}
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
                    <button type="button" className="btn-primary" autoFocus onClick={confirmSaveChanges} disabled={saving}>
                      {saving ? "Saving..." : "Yes, save changes"}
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