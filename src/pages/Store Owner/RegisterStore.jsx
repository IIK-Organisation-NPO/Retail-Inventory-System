// src/pages/Store Owner/RegisterStore.jsx
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import "../../Style/Store Owner/StoreOwnerRegisterStore.css";

const RegisterStore = () => {
  const navigate = useNavigate();
  const [cipcNumber, setCipcNumber] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Clear any old drafts when starting a new registration.
  useEffect(() => {
    localStorage.removeItem("draftCipc");
    localStorage.removeItem("draftCompany");
    localStorage.removeItem("draftStore");
  }, []);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError("");

    const cleanedCipc = cipcNumber.trim();

    if (!cleanedCipc) {
      setError("Please enter a CIPC registration number.");
      return;
    }

    setLoading(true);

    try {
      // Call the real backend endpoint we just created
      const response = await fetch(
        `http://localhost:5000/api/cipc/lookup?registrationNumber=${encodeURIComponent(cleanedCipc)}`
      );

      const data = await response.json();

      // If the API says 400 (bad format) or 404 (not found), throw an error
      if (!response.ok) {
        throw new Error(data.message || "Could not verify that registration number.");
      }

      // Save the real CIPC number and the real company data to localStorage
      localStorage.setItem("draftCipc", cleanedCipc);
      localStorage.setItem("draftCompany", JSON.stringify(data));

      // Move to Step 2
      navigate("/store-owner/stores/register/company-information");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-layout">
      <StoreOwnerSidebar />

      <main className="main-content">
        <header className="page-header">
          <div>
            <h1 className="page-title">Register a store</h1>
            <p className="page-subtitle">Verify your company before creating a store profile.</p>
          </div>
          <div className="header-actions">
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu />
          </div>
        </header>

        {/* Progress Stepper */}
        <div className="card stepper-card">
          <div className="stepper">
            <div className="step active">
              <div className="step-circle">1</div>
              <span className="step-label">Company check</span>
            </div>
            <div className="step-divider"></div>
            <div className="step">
              <div className="step-circle">2</div>
              <span className="step-label">Company information</span>
            </div>
            <div className="step-divider"></div>
            <div className="step">
              <div className="step-circle">3</div>
              <span className="step-label">Store profile</span>
            </div>
            <div className="step-divider"></div>
            <div className="step">
              <div className="step-circle">4</div>
              <span className="step-label">Review</span>
            </div>
          </div>
        </div>

        <div className="register-layout-grid">
          <div className="card verify-form-card">
            <h2 className="form-title">Verify your business</h2>
            <p className="form-desc">Enter the registration number of an existing company.</p>
            <div className="verification-tag">Store verification</div>

            <form className="verify-form" onSubmit={handleVerify}>
              <div className="input-group">
                <label>CIPC registration number *</label>
                <input
                  type="text"
                  className="form-input"
                  value={cipcNumber}
                  onChange={(e) => {
                    setCipcNumber(e.target.value);
                    setError(""); // Clear error when user types
                  }}
                  placeholder="e.g. 2015/123456/07"
                  required
                  disabled={loading}
                />
                <span className="input-hint">Format: YYYY/NNNNNN/NN</span>
              </div>

              {error && (
                <div style={{ color: "#c62828", backgroundColor: "#ffebee", padding: "10px", borderRadius: "5px", marginBottom: "15px" }} role="alert">
                  {error}
                </div>
              )}

              <p className="form-note">
                We'll retrieve the company name, status and registered address.<br/>
                Company information will be read-only.
              </p>

              <div className="form-actions-row">
                <Link to="/store-owner/stores" className="btn-outline" style={{ textDecoration: "none" }}>
                  Back to stores
                </Link>
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? "Verifying..." : "Verify business"}
                </button>
              </div>
            </form>
          </div>

          <div className="card info-sidebar-card">
            <h3 className="info-title">Before you begin</h3>
            <ol className="info-list">
              <li>Have your CIPC number ready</li>
              <li>Check the returned company details</li>
              <li>Add your store profile and logo</li>
              <li>Review and submit</li>
            </ol>
          </div>
        </div>
      </main>
    </div>
  );
};

export default RegisterStore;