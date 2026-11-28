import { apiFetch, apiUrl } from "../../utils/apiClient.js";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import "../../Style/Store Owner/StoreOwnerRegisterStore.css";

const REGISTRATION_NUMBER_PATTERN = /^\d{4}\/\d{6}\/\d{2}$/;

const RegisterStore = () => {
  const navigate = useNavigate();
  const [registrationNumber, setRegistrationNumber] = useState(
    () => localStorage.getItem("draftCipc") || ""
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    const cleanRegistrationNumber = registrationNumber.trim();
    if (!REGISTRATION_NUMBER_PATTERN.test(cleanRegistrationNumber)) {
      setError("Enter a CIPC number in the format YYYY/NNNNNN/NN.");
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      navigate("/login/store-owner-staff");
      return;
    }

    setLoading(true);
    try {
      const response = await apiFetch(apiUrl("/api/stores/lookup"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ registrationNumber: cleanRegistrationNumber }),
      });

      const contentType = response.headers.get("content-type") || "";
      const data = contentType.includes("application/json")
        ? await response.json()
        : {};

      if (!response.ok) {
        throw new Error(data.message || "Could not verify this CIPC number. Please try again.");
      }

      const company = {
        registrationNumber: data.registrationNumber,
        registeredName: data.companyName,
        status: data.status,
        registeredAddress: data.registeredAddress,
      };

      localStorage.setItem("draftCipc", cleanRegistrationNumber);
      localStorage.setItem("draftCompany", JSON.stringify(company));
      navigate("/store-owner/stores/register/company-information");
    } catch (requestError) {
      setError(
        requestError.message ||
          "Could not connect to the server. Check that the backend is running and try again."
      );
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
            <p className="page-subtitle">
              Start by verifying your company registration with CIPC.
            </p>
          </div>
          <div className="header-actions">
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu />
          </div>
        </header>

        <div className="card stepper-card">
          <div className="stepper">
            <div className="step active">
              <div className="step-circle">1</div>
              <span className="step-label">Company check</span>
            </div>
            <div className="step-divider" />
            <div className="step">
              <div className="step-circle">2</div>
              <span className="step-label">Company information</span>
            </div>
            <div className="step-divider" />
            <div className="step">
              <div className="step-circle">3</div>
              <span className="step-label">Store profile</span>
            </div>
            <div className="step-divider" />
            <div className="step">
              <div className="step-circle">4</div>
              <span className="step-label">Review</span>
            </div>
          </div>
        </div>

        <div className="register-layout-grid">
          <section className="card verify-form-card">
            <h2 className="form-title">Verify your company</h2>
            <p className="form-desc">
              Enter the company’s CIPC registration number to retrieve its
              registration details.
            </p>
            <span className="verification-tag">CIPC registration check</span>

            {error && (
              <p role="alert" style={{ color: "#b91c1c", marginBottom: "16px" }}>
                {error}
              </p>
            )}

            <form className="verify-form" onSubmit={handleSubmit}>
              <div className="input-group">
                <label htmlFor="registration-number">CIPC registration number</label>
                <input
                  id="registration-number"
                  className="form-input"
                  type="text"
                  value={registrationNumber}
                  onChange={(event) => setRegistrationNumber(event.target.value)}
                  placeholder="YYYY/NNNNNN/NN"
                  autoComplete="off"
                  aria-describedby="registration-number-hint"
                  disabled={loading}
                />
                <span id="registration-number-hint" className="input-hint">
                  Example: 2015/123456/07
                </span>
              </div>

              <p className="form-note">
                The CIPC check confirms company details only. Your store
                application will still need to be reviewed and approved.
              </p>

              <div className="form-actions-row">
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => navigate("/store-owner/stores")}
                  disabled={loading}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? "Checking..." : "Verify company"}
                </button>
              </div>
            </form>
          </section>

          <aside className="card info-sidebar-card">
            <h2 className="info-title">What happens next?</h2>
            <ol className="info-list">
              <li>Enter your company’s CIPC registration number.</li>
              <li>Review the company information returned by the lookup.</li>
              <li>Add your store profile and contact details.</li>
              <li>Review and submit your application.</li>
            </ol>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default RegisterStore;
