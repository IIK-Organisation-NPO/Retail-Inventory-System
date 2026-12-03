import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import "../../Style/Store Owner/CompanyInformation.css";

const CompanyInformation = () => {
  const navigate = useNavigate();

  // The verified CIPC number from Step 1 (read-only)
  const [cipcNumber, setCipcNumber] = useState("");
  const [cipcStatus, setCipcStatus] = useState("");

  // User-typed details (editable)
  const [companyName, setCompanyName] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");

  // Validation
  const [errors, setErrors] = useState({});

  // 1. On mount: load the verified CIPC number and any previously saved drafts
  useEffect(() => {
    const savedCipc = localStorage.getItem("draftCipc");
    const savedStatus = localStorage.getItem("draftCipcStatus");
    const savedCompany = localStorage.getItem("draftCompany");

    if (savedCipc) {
      setCipcNumber(savedCipc);
    } else {
      // No CIPC number — send user back to Step 1
      navigate("/store-owner/stores/register");
      return;
    }

    if (savedStatus) {
      setCipcStatus(savedStatus);
    }

    // If they came back to this page, restore what they typed
    if (savedCompany) {
      try {
        const parsed = JSON.parse(savedCompany);
        setCompanyName(parsed.userCompanyName || "");
        setCompanyAddress(parsed.userCompanyAddress || "");
      } catch {
        // ignore bad data
      }
    }
  }, [navigate]);

  // 2. Validate and continue
  const handleContinue = () => {
    const newErrors = {};

    if (!companyName.trim()) {
      newErrors.companyName = "Company name is required.";
    } else if (companyName.trim().length < 2) {
      newErrors.companyName = "Company name must be at least 2 characters.";
    } else if (companyName.trim().length > 100) {
      newErrors.companyName = "Company name must be 100 characters or less.";
    }

    if (!companyAddress.trim()) {
      newErrors.companyAddress = "Company address is required.";
    } else if (companyAddress.trim().length < 5) {
      newErrors.companyAddress = "Company address must be at least 5 characters.";
    } else if (companyAddress.trim().length > 200) {
      newErrors.companyAddress = "Company address must be 200 characters or less.";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    // Save the user-typed details so Review page can show them
    const companyData = {
      registrationNumber: cipcNumber,
      verificationStatus: cipcStatus || "Pending manual verification",
      userCompanyName: companyName.trim(),
      userCompanyAddress: companyAddress.trim(),
    };

    localStorage.setItem("draftCompany", JSON.stringify(companyData));

    // Move to Step 3
    navigate("/store-owner/stores/register/store-profile");
  };

  return (
    <div className="app-layout">
      <StoreOwnerSidebar />

      <main className="main-content">
        
        {/* Page Header */}
        <header className="page-header">
          <div>
            <h1 className="page-title">Register a store</h1>
            <p className="page-subtitle">
              Confirm the registration number and enter your company details.
            </p>
          </div>
          
          <div className="header-actions">
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu />
          </div>
        </header>

        {/* Progress Stepper */}
        <div className="card stepper-card">
          <div className="stepper">
            
            {/* Step 1: Completed */}
            <div className="step completed">
              <div className="step-circle">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              </div>
              <span className="step-label">Company check</span>
            </div>
            
            <div className="step-divider"></div>
            
            {/* Step 2: Active */}
            <div className="step active">
              <div className="step-circle">2</div>
              <span className="step-label">Company information</span>
            </div>
            
            <div className="step-divider"></div>
            
            {/* Step 3 */}
            <div className="step">
              <div className="step-circle">3</div>
              <span className="step-label">Store profile</span>
            </div>
            
            <div className="step-divider"></div>
            
            {/* Step 4 */}
            <div className="step">
              <div className="step-circle">4</div>
              <span className="step-label">Review</span>
            </div>
            
          </div>
        </div>

        {/* Company Information Form */}
        <div className="card info-display-card">
          <h2 className="form-title">Company information</h2>
          
          <p className="form-desc">
            Your CIPC registration number has been verified. Now enter the company name
            and address as they appear on your CIPC certificate.
          </p>

          {/* Verified Registration Number (read-only) */}
          <div className="company-data-list">
            <div className="data-row">
              <span className="data-label">CIPC registration number</span>
              <span className="data-value" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                {cipcNumber}
                <span
                  style={{
                    backgroundColor: "#dcfce7",
                    color: "#166534",
                    padding: "2px 8px",
                    borderRadius: "999px",
                    fontSize: "11px",
                    fontWeight: 600,
                  }}
                >
                  ✓ Verified
                </span>
              </span>
            </div>
            {cipcStatus && (
              <div className="data-row">
                <span className="data-label">CIPC status</span>
                <span className="data-value">{cipcStatus}</span>
              </div>
            )}
          </div>

          {/* Editable Fields */}
          <div style={{ marginTop: "24px" }}>
            {/* Company Name */}
            <div className="input-group" style={{ marginBottom: "18px" }}>
              <label htmlFor="companyName" style={{ fontWeight: 600, display: "block", marginBottom: "6px" }}>
                Company name <span style={{ color: "#c62828" }}>*</span>
              </label>
              <input
                id="companyName"
                type="text"
                className="form-input"
                placeholder="e.g. Mseleku Trading (Pty) Ltd"
                value={companyName}
                onChange={(e) => {
                  setCompanyName(e.target.value);
                  if (errors.companyName) setErrors({ ...errors, companyName: "" });
                }}
                maxLength={100}
                style={{
                  borderColor: errors.companyName ? "#c62828" : undefined,
                }}
              />
              {errors.companyName && (
                <span style={{ color: "#c62828", fontSize: "0.85rem", marginTop: "4px", display: "block" }}>
                  {errors.companyName}
                </span>
              )}
              <p style={{ fontSize: "0.8rem", color: "#6b7280", marginTop: "4px", marginBottom: 0 }}>
                Enter the exact company name as shown on your CIPC certificate.
              </p>
            </div>

            {/* Company Address */}
            <div className="input-group" style={{ marginBottom: "18px" }}>
              <label htmlFor="companyAddress" style={{ fontWeight: 600, display: "block", marginBottom: "6px" }}>
                Registered company address <span style={{ color: "#c62828" }}>*</span>
              </label>
              <textarea
                id="companyAddress"
                className="form-input"
                placeholder="e.g. 18 Lagoon Drive, Umhlanga, KwaZulu-Natal, 4319"
                value={companyAddress}
                onChange={(e) => {
                  setCompanyAddress(e.target.value);
                  if (errors.companyAddress) setErrors({ ...errors, companyAddress: "" });
                }}
                maxLength={200}
                rows={3}
                style={{
                  borderColor: errors.companyAddress ? "#c62828" : undefined,
                  resize: "vertical",
                  fontFamily: "inherit",
                  padding: "10px 12px",
                }}
              />
              {errors.companyAddress && (
                <span style={{ color: "#c62828", fontSize: "0.85rem", marginTop: "4px", display: "block" }}>
                  {errors.companyAddress}
                </span>
              )}
              <p style={{ fontSize: "0.8rem", color: "#6b7280", marginTop: "4px", marginBottom: 0 }}>
                Enter the registered address as shown on your CIPC certificate.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Disclaimer */}
        <div className="disclaimer-banner">
          Verification confirms the registration number only. Company name and address are entered by you
          and will be checked by the Admin before approval.
        </div>

        {/* Bottom Actions */}
        <div className="bottom-actions-row">
          <button
            className="btn-outline"
            onClick={() => navigate("/store-owner/stores/register")}
          >
            Back
          </button>
          
          <button
            className="btn-primary"
            onClick={handleContinue}
          >
            Continue to store profile
          </button>
        </div>

      </main>
    </div>
  );
};

export default CompanyInformation;