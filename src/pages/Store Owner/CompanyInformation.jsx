import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import "../../Style/Store Owner/CompanyInformation.css";

const CompanyInformation = () => {
  const navigate = useNavigate();
  const [company] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("draftCompany"));
    } catch {
      return null;
    }
  });
  const [cipcNumber] = useState(
    () => localStorage.getItem("draftCipc") || company?.registrationNumber || ""
  );

  useEffect(() => {
    if (!cipcNumber || !company) {
      navigate("/store-owner/stores/register", { replace: true });
    }
  }, [cipcNumber, company, navigate]);

  const handleContinue = () => {
    navigate("/store-owner/stores/register/store-profile");
  };

  if (!cipcNumber || !company) return null;

  return (
    <div className="app-layout">
      <StoreOwnerSidebar />

      <main className="main-content">
        
        {/* Page Header */}
        <header className="page-header">
          <div>
            <h1 className="page-title">Register a store</h1>
            <p className="page-subtitle">Review the company information returned by the verification service.</p>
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
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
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

        {/* Company Information Card */}
        <div className="card info-display-card">
          <h2 className="form-title">Company information</h2>
          
          <p className="form-desc">
            Check that this is the correct company. These details cannot be edited as verified facts.
          </p>

          {/* Data List */}
          <div className="company-data-list">
            
            <div className="data-row">
              <span className="data-label">Registration number</span>
              <span className="data-value">{cipcNumber}</span>
            </div>
            
            <div className="data-row">
              <span className="data-label">Registered company name</span>
              <span className="data-value">{company.registeredName || "Not provided"}</span>
            </div>
            
            <div className="data-row">
              <span className="data-label">Company type</span>
              <span className="data-value">{company.companyType || "Not provided"}</span>
            </div>
            
            <div className="data-row">
              <span className="data-label">Registration date</span>
              <span className="data-value">{company.registrationDate || "Not provided"}</span>
            </div>
            
            <div className="data-row">
              <span className="data-label">Company status</span>
              <span className="data-value">{company.status || "Not provided"}</span>
            </div>
            
            <div className="data-row">
              <span className="data-label">Registered address</span>
              <span className="data-value">{company.registeredAddress || "Not provided"}</span>
            </div>
            
          </div>
        </div>

        {/* Bottom Disclaimer */}
        <div className="disclaimer-banner">
          Verification confirms company details only. It is not platform approval.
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