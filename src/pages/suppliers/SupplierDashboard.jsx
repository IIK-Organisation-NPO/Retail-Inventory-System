import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import "../../Style/components/Supplier/SupplierDashboard.css";

const API_BASE = "http://localhost:5000";

const REGISTRATION_STEPS = [
  "Enter your company’s CIPC registration number",
  "Check the details we find at CIPC",
  "Add your contact, categories and delivery areas",
  "Send it to IIK for review",
];
const PRODUCT_CATEGORIES = [
  "Groceries",
  "Drinks",
  "Snacks",
  "Household",
  "Toiletries",
  "Stationery",
  "Agriculture",
  "Hardware",
];
const SUPPLIER_PROVINCES = [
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

// --- helpers ---
const formatRand = (value) => {
  const num = Number(value) || 0;
  return (
    "R" +
    num.toLocaleString("en-ZA", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
};

const formatDate = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-ZA", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
};

const readLogoAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Could not read the selected logo."));
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () => reject(reader.error || new Error("Could not read the selected logo."));
    reader.readAsDataURL(file);
  });

// --- APPROVED (post-login) DASHBOARD ---
const SupplierApprovedDashboard = ({
  companyName,
  logoUrl,
  logoError,
  onLogoError,
  onOpenRequest,
  data,
  loading,
  error,
  approvalStatusError,
  showApprovalNotice,
  onDismissApprovalNotice,
  onRetry,
}) => {
  const stats = data?.stats;
  const recentQuotes = data?.recentQuotes ?? [];
  const displayCompanyName = companyName || "Supplier";

  return (
    <main className="supplier-dashboard-main supplier-approved-dashboard">
      <header className="supplier-dashboard-header">
        <h1>Dashboard</h1>
        <div className="supplier-dashboard-account">
          {logoError && (
            <span className="supplier-visually-hidden" role="status">
              {logoError}
            </span>
          )}
          <Link
            to="/supplier/company-profile"
            className="supplier-company-pill"
            aria-label="Company profile"
          >
            {logoUrl ? (
              <img
                className="supplier-company-logo-small"
                src={logoUrl}
                alt=""
                onError={onLogoError}
              />
            ) : (
              <span className="supplier-company-initials" aria-hidden="true">
                {displayCompanyName[0] || "S"}
              </span>
            )}
            <span>{displayCompanyName}</span>
          </Link>
          <SupplierUserMenu />
        </div>
      </header>

      {showApprovalNotice && (
        <p className="supplier-approved-notice" role="status">
          Your supplier application has been approved.{" "}
          <Link to="/supplier/notifications">View notification</Link>{" "}
          <button
            type="button"
            className="supplier-dashboard-text-button"
            onClick={onDismissApprovalNotice}
          >
            Dismiss
          </button>
        </p>
      )}

      {approvalStatusError && (
        <p className="supplier-registration-notice" role="alert">
          Could not refresh your approval status. We’ll retry automatically.
        </p>
      )}

      {loading && (
        <p className="supplier-approved-notice" role="status">
          Loading dashboard…
        </p>
      )}

      {error && (
        <div
          role="alert"
          style={{
            color: "#b00020",
            background: "#fdecea",
            padding: "12px 16px",
            borderRadius: "8px",
            marginBottom: "16px",
          }}
        >
          {error}{" "}
          <button
            type="button"
            className="supplier-dashboard-text-button"
            onClick={onRetry}
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && (
        <p className="supplier-approved-notice" role="status">
          {stats?.pendingQuotes > 0
            ? `${stats.pendingQuotes} quote${
                stats.pendingQuotes === 1 ? "" : "s"
              } awaiting a response.`
            : "No pending quotations right now."}
        </p>
      )}

      <section
        className="supplier-dashboard-stats"
        aria-label="Supplier activity summary"
      >
        {stats?.statCards?.map((stat) => (
          <article className="supplier-dashboard-stat" key={stat.label}>
            <span>{stat.label}</span>
            <strong>{loading ? "…" : stat.value}</strong>
          </article>
        ))}
      </section>

      <section className="supplier-dashboard-panel supplier-demand-panel">
        <div className="supplier-dashboard-panel-header">
          <h2>Open demand requests</h2>
          <button
            type="button"
            className="supplier-dashboard-outline-button"
            onClick={() => onOpenRequest()}
          >
            All requests
          </button>
        </div>
        <div className="supplier-dashboard-table-wrap">
          <table className="supplier-dashboard-table">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Combined demand</th>
                <th scope="col">Stores</th>
                <th scope="col">Closes</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="supplier-visually-hidden">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={6} style={{ textAlign: "center", color: "#666" }}>
                  No demand requests yet.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div className="supplier-dashboard-lower-panels">
        <section className="supplier-dashboard-panel">
          <h2>Orders waiting for you</h2>
          <div className="supplier-dashboard-table-wrap">
            <table className="supplier-dashboard-table supplier-orders-table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Product</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Total</th>
                  <th scope="col">Deliver by</th>
                  <th scope="col">
                    <span className="supplier-visually-hidden">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", color: "#666" }}>
                    No orders yet.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="supplier-dashboard-panel">
          <h2>Recent quotations</h2>
          <div className="supplier-dashboard-table-wrap">
            <table className="supplier-dashboard-table">
              <thead>
                <tr>
                  <th scope="col">Quote #</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Date</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentQuotes.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      style={{ textAlign: "center", color: "#666" }}
                    >
                      No quotations yet.
                    </td>
                  </tr>
                ) : (
                  recentQuotes.map((q) => (
                    <tr key={q.QuoteID}>
                      <td>Q-{String(q.QuoteID).padStart(4, "0")}</td>
                      <td>{formatRand(q.TotalAmount)}</td>
                      <td>{formatDate(q.QuoteDate)}</td>
                      <td>
                        <span
                          className={`supplier-dashboard-status ${String(
                            q.Status || ""
                          ).toLowerCase()}`}
                        >
                          {q.Status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
};

// --- MAIN DASHBOARD COMPONENT ---
const SupplierDashboard = () => {
  const navigate = useNavigate();
  const [showVerification, setShowVerification] = useState(false);
  const [cipcNumber, setCipcNumber] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [isCheckingCipc, setIsCheckingCipc] = useState(false);
  const [verifiedCompany, setVerifiedCompany] = useState(null);
  const [showCompanyDetails, setShowCompanyDetails] = useState(false);
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState("");
  const [logoError, setLogoError] = useState("");
  const logoPreviewRef = useRef("");
  const [contactPerson, setContactPerson] = useState("");
  const [contactMobile, setContactMobile] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [deliveryAreas, setDeliveryAreas] = useState([]);
  const [showAddArea, setShowAddArea] = useState(false);
  const [newDeliveryArea, setNewDeliveryArea] = useState("");
  const [sameRegisteredAddress, setSameRegisteredAddress] = useState(false);
  const [businessAddress, setBusinessAddress] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const [province, setProvince] = useState("Gauteng");
  const [showApplicationReview, setShowApplicationReview] = useState(false);
  const [acceptedSupplierTerms, setAcceptedSupplierTerms] = useState(false);
  const [confirmedApplicationDetails, setConfirmedApplicationDetails] =
    useState(false);
  const [applicationSubmitted, setApplicationSubmitted] = useState(false);
  const [hasSubmittedApplication, setHasSubmittedApplication] = useState(false);
  const [submittingApplication, setSubmittingApplication] = useState(false);
  const [companyDetailsErrors, setCompanyDetailsErrors] = useState({});

  const [applicationApproved, setApplicationApproved] = useState(
    () => localStorage.getItem("supplierApplicationApproved") === "true"
  );
  const [approvalStatusLoading, setApprovalStatusLoading] = useState(true);
  const [approvalStatusResolved, setApprovalStatusResolved] = useState(false);
  const [approvalStatusError, setApprovalStatusError] = useState("");
  const [approvalCheckKey, setApprovalCheckKey] = useState(0);
  const [showApprovalNotice, setShowApprovalNotice] = useState(false);
  const [supplierCompanyName, setSupplierCompanyName] = useState(
    () => localStorage.getItem("companyName") || "Supplier"
  );
  const [supplierHasLogo, setSupplierHasLogo] = useState(false);
  const [companyLogoUrl, setCompanyLogoUrl] = useState("");
  const [companyLogoError, setCompanyLogoError] = useState("");

  // --- dashboard data from API ---
  const [dashboard, setDashboard] = useState(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState("");

  useEffect(() => () => {
    if (logoPreviewRef.current) URL.revokeObjectURL(logoPreviewRef.current);
  }, []);

  useEffect(() => {
    if (!supplierHasLogo) {
      return undefined;
    }

    let cancelled = false;
    let objectUrl = "";

    const loadCompanyLogo = async () => {
      try {
        const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
        if (!token) throw new Error("Please log in again to load the company logo.");

        const response = await fetch(`${API_BASE}/api/supplier/logo?cb=${Date.now()}`, {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.message || "Failed to load the company logo.");
        }

        objectUrl = URL.createObjectURL(await response.blob());
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }

        setCompanyLogoUrl(objectUrl);
        setCompanyLogoError("");
      } catch (error) {
        if (!cancelled) {
          setCompanyLogoUrl("");
          setCompanyLogoError(error.message || "Failed to load the company logo.");
          console.error("Could not load supplier company logo:", error);
        }
      }
    };

    loadCompanyLogo();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [supplierHasLogo]);

  useEffect(() => {
    let cancelled = false;

    const syncApprovalStatus = async () => {
      try {
        const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
        if (!token) throw new Error("Please log in again.");

        const response = await fetch(
          `${API_BASE}/api/supplier/profile?cb=${Date.now()}`,
          {
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        const profile = await response.json();
        if (!response.ok) throw new Error(profile.message || "Failed to check supplier approval.");

        const status = String(profile.Status || "").trim();
        if (!status) throw new Error("The server did not return supplier approval status.");

        const approved = status.toLowerCase() === "approved";
        const companyName = String(profile.CompanyName || "").trim();
        const wasApproved = localStorage.getItem("supplierApplicationApproved") === "true";

        if (!cancelled) {
          localStorage.setItem("supplierApplicationApproved", String(approved));
          localStorage.setItem("companyName", companyName);
          setSupplierCompanyName(companyName || "Supplier");
          const hasLogo = Boolean(profile.hasLogo);
          setSupplierHasLogo(hasLogo);
          if (!hasLogo) {
            setCompanyLogoUrl("");
            setCompanyLogoError("");
          }
          setApplicationApproved(approved);
          setHasSubmittedApplication(profile.hasSubmittedApplication === true);
          setShowApprovalNotice((current) => current || (approved && !wasApproved));
          setApprovalStatusError("");
          setApprovalStatusResolved(true);
        }
      } catch (error) {
        if (!cancelled) {
          setApprovalStatusError(error.message || "Failed to check supplier approval.");
        }
      } finally {
        if (!cancelled) setApprovalStatusLoading(false);
      }
    };

    syncApprovalStatus();
    const intervalId = window.setInterval(syncApprovalStatus, 30_000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [approvalCheckKey]);

  const loadDashboard = useCallback(async () => {
    setDashLoading(true);
    setDashError("");
    try {
      const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
      if (!token) throw new Error("No token. Please log in again.");

      const res = await fetch(
        `${API_BASE}/api/supplier/dashboard?cb=${Date.now()}`,
        {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || "Failed to load dashboard.");
      setDashboard(body);
      const hasLogo = Boolean(body.supplier?.hasLogo);
      setSupplierHasLogo(hasLogo);
      if (!hasLogo) {
        setCompanyLogoUrl("");
        setCompanyLogoError("");
      }
      if (typeof body.supplier?.companyName === "string") {
        const companyName = body.supplier.companyName.trim();
        localStorage.setItem("companyName", companyName);
        setSupplierCompanyName(companyName || "Supplier");
      }
    } catch (err) {
      setDashError(err.message || "Failed to load dashboard.");
    } finally {
      setDashLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!approvalStatusResolved || !applicationApproved) return;
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (cancelled) return;
      await loadDashboard();
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [applicationApproved, approvalStatusResolved, loadDashboard]);

  // --- REAL CIPC API CALL ---
  const handleVerifyCompany = async (event) => {
    event.preventDefault();
    const registrationNumber = cipcNumber.trim();
    if (!registrationNumber) {
      setVerificationError("Enter a CIPC registration number.");
      return;
    }
    if (!/^\d{4}\/\d{6}\/\d{2}$/.test(registrationNumber)) {
      setVerificationError(
        "Enter the CIPC number in the format YYYY/NNNNNN/NN."
      );
      return;
    }
    setVerificationError("");
    setIsCheckingCipc(true);

    try {
      const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
      const res = await fetch(`${API_BASE}/api/supplier/verify-cipc`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ cipcNumber: registrationNumber }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "CIPC lookup failed.");

      const registeredAddress =
        typeof data.address === "string" ? data.address.trim() : "";
      const companyName =
        typeof data.companyName === "string" && data.companyName.trim()
          ? data.companyName.trim()
          : supplierCompanyName.trim();

      // Assuming backend returns { companyName, companyType, registrationDate, status, address }
      setVerifiedCompany({
        registrationNumber,
        name: companyName,
        type: data.companyType,
        registrationDate: data.registrationDate,
        status: data.status,
        registeredAddress,
      });

      setSameRegisteredAddress(Boolean(registeredAddress));
      setBusinessAddress(registeredAddress);
    } catch (err) {
      setVerificationError(err.message);
    } finally {
      setIsCheckingCipc(false);
    }
  };

  const closeVerification = () => {
    setShowVerification(false);
    setIsCheckingCipc(false);
    setVerificationError("");
  };

  const toggleProductCategory = (category) => {
    setSelectedCategories((current) =>
      current.includes(category)
        ? current.filter((entry) => entry !== category)
        : [...current, category]
    );
    setCompanyDetailsErrors((current) => ({ ...current, categories: "" }));
  };

  const handleLogoChange = (event) => {
    const file = event.target.files?.[0] ?? null;
    setLogoError("");
    if (file && !["image/png", "image/jpeg"].includes(file.type)) {
      setLogoError("Choose a PNG or JPG image.");
      event.target.value = "";
      return;
    }
    if (file && file.size > 2 * 1024 * 1024) {
      setLogoError("The logo must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }

    if (logoPreviewRef.current) URL.revokeObjectURL(logoPreviewRef.current);
    const previewUrl = file ? URL.createObjectURL(file) : "";
    logoPreviewRef.current = previewUrl;
    setLogoPreviewUrl(previewUrl);
    setLogoFile(file);
  };

  const addDeliveryArea = () => {
    const area = newDeliveryArea.trim();
    if (
      !area ||
      deliveryAreas.some((entry) => entry.toLowerCase() === area.toLowerCase())
    )
      return;
    setDeliveryAreas((current) => [...current, area]);
    setCompanyDetailsErrors((current) => ({ ...current, deliveryAreas: "" }));
    setNewDeliveryArea("");
    setShowAddArea(false);
  };

  const handleCompanyDetailsSubmit = (event) => {
    event.preventDefault();
    const errors = {};

    if (!contactPerson.trim()) errors.contactPerson = "Enter a contact person.";
    if (!contactMobile.trim()) errors.contactMobile = "Enter a contact mobile number.";
    if (!contactEmail.trim()) errors.contactEmail = "Enter a contact email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      errors.contactEmail = "Enter a valid email address.";
    }
    if (selectedCategories.length === 0) errors.categories = "Select at least one product category.";
    if (deliveryAreas.length === 0) errors.deliveryAreas = "Add at least one delivery area.";
    if (!businessAddress.trim()) errors.businessAddress = "Enter a business address.";
    if (!province) errors.province = "Select a province.";

    setCompanyDetailsErrors(errors);
    if (Object.keys(errors).length === 0) setShowApplicationReview(true);
  };

  const companyInitials = verifiedCompany?.name
    ?.split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  const hasPendingApplication = applicationSubmitted || hasSubmittedApplication;
  const handleCompanyLogoError = () => {
    if (companyLogoUrl) URL.revokeObjectURL(companyLogoUrl);
    setCompanyLogoUrl("");
    setCompanyLogoError("The company logo could not be displayed.");
    console.error("The supplier company logo could not be displayed.");
  };

  // --- REAL SUBMIT APPLICATION API CALL ---
  const handleSubmitApplication = async () => {
    setSubmittingApplication(true);
    try {
      const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
      
      const payload = {
        cipcNumber: cipcNumber.trim(),
        companyName: verifiedCompany.name,
        companyType: verifiedCompany.type,
        registrationDate:
          typeof verifiedCompany.registrationDate === "string" &&
          verifiedCompany.registrationDate.trim().toLowerCase() !== "unknown"
            ? verifiedCompany.registrationDate.trim()
            : null,
        cipcStatus: verifiedCompany.status,
        registeredAddress: verifiedCompany.registeredAddress,
        contactPerson,
        contactMobile,
        contactEmail,
        website,
        categories: selectedCategories,
        deliveryAreas,
        businessAddress: sameRegisteredAddress ? verifiedCompany.registeredAddress : businessAddress,
        postalAddress,
        province,
      };
      if (logoFile) {
        payload.logoBase64 = await readLogoAsDataUrl(logoFile);
        payload.logoName = logoFile.name;
      }

      const res = await fetch(`${API_BASE}/api/supplier/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to submit application.");

      setApplicationSubmitted(true);
      setHasSubmittedApplication(true);
      if (logoFile) setSupplierHasLogo(true);
      setShowApplicationReview(false);
      setShowCompanyDetails(false);
    } catch (err) {
      alert(err.message || "Failed to submit application. Please try again.");
    } finally {
      setSubmittingApplication(false);
    }
  };

  const handleBackToAccount = () => {
    closeVerification();
  };

  if (!approvalStatusResolved) {
    return (
      <div className="supplier-dashboard-layout">
        <SupplierSidebar />
        <main className="supplier-dashboard-main">
          {approvalStatusLoading ? (
            <p role="status">Checking your supplier approval status...</p>
          ) : (
            <div role="alert">
              <p>{approvalStatusError || "Could not verify your supplier approval status."}</p>
              <button
                type="button"
                className="supplier-dashboard-text-button"
                onClick={() => {
                  setApprovalStatusLoading(true);
                  setApprovalStatusError("");
                  setApprovalCheckKey((current) => current + 1);
                }}
              >
                Retry
              </button>
            </div>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="supplier-dashboard-layout">
      <SupplierSidebar />

      {applicationApproved ? (
        <SupplierApprovedDashboard
          companyName={supplierCompanyName}
          logoUrl={companyLogoUrl}
          logoError={companyLogoError}
          onLogoError={handleCompanyLogoError}
          data={dashboard}
          loading={dashLoading}
          error={dashError}
          approvalStatusError={approvalStatusError}
          showApprovalNotice={showApprovalNotice}
          onDismissApprovalNotice={() => setShowApprovalNotice(false)}
          onRetry={loadDashboard}
          onOpenRequest={(requestId) => {
            const query = requestId
              ? `?request=${encodeURIComponent(requestId)}`
              : "";
            navigate(`/supplier/demand-requests${query}`);
          }}
        />
      ) : (
        <main className="supplier-dashboard-main">
          {approvalStatusError && (
            <p className="supplier-registration-notice" role="alert">
              Could not refresh your approval status. We’ll retry automatically.
            </p>
          )}
          <header className="supplier-dashboard-header">
            <h1>Welcome</h1>
            <div className="supplier-dashboard-account">
              {companyLogoError && (
                <span className="supplier-visually-hidden" role="status">
                  {companyLogoError}
                </span>
              )}
              <Link
                to="/supplier/company-profile"
                className="supplier-company-pill"
              >
                {companyLogoUrl ? (
                  <img
                    className="supplier-company-logo-small"
                    src={companyLogoUrl}
                    alt=""
                    onError={handleCompanyLogoError}
                  />
                ) : (
                  <span className="supplier-company-initials" aria-hidden="true">
                    {supplierCompanyName[0] || "S"}
                  </span>
                )}
                <span>{supplierCompanyName}</span>
              </Link>
              <SupplierUserMenu />
            </div>
          </header>

          <p className="supplier-registration-notice" role="status">
            {hasPendingApplication
              ? "Your application is pending approval. You will be notified when it is approved."
              : "Your company is not registered yet. You cannot see demand requests until it is approved."}
          </p>

          <section
            className="supplier-register-card"
            aria-labelledby="supplier-register-title"
          >
            {hasPendingApplication ? (
              <>
                <h2 id="supplier-register-title">Application submitted</h2>
                <p className="supplier-register-description">
                  {verifiedCompany?.name || "Your company"} is awaiting approval from IIK. You can
                  see demand requests and send quotations after approval.
                </p>
                <span className="supplier-application-pending-badge">
                  Pending approval
                </span>
              </>
            ) : (
              <>
                <h2 id="supplier-register-title">Register your company</h2>
                <p className="supplier-register-description">
                  Before you can see demand requests and send quotations,
                  register your company using its CIPC registration number.
                </p>

                <ol className="supplier-registration-steps">
                  {REGISTRATION_STEPS.map((step, index) => (
                    <li key={step}>
                      <span className="supplier-step-number" aria-hidden="true">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>

                <button
                  type="button"
                  className="supplier-register-button"
                  onClick={() => setShowVerification(true)}
                >
                  Register your company
                </button>
              </>
            )}
          </section>
        </main>
      )}

      {showVerification && (
        <div className="supplier-modal-overlay">
          <section
            className={`supplier-verification-modal${
              showCompanyDetails || showApplicationReview
                ? " supplier-company-details-modal"
                : ""
            }${
              applicationSubmitted ? " supplier-application-success-modal" : ""
            }`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="supplier-verification-title"
          >
            {!applicationSubmitted && (
              <>
                <div
                  className="supplier-registration-progress"
                  aria-label={`Step ${
                    showApplicationReview
                      ? 4
                      : showCompanyDetails
                      ? 3
                      : verifiedCompany
                      ? 2
                      : 1
                  } of 4`}
                >
                  {REGISTRATION_STEPS.map((step, index) => (
                    <span
                      key={step}
                      className={
                        index <
                        (showApplicationReview
                          ? 4
                          : showCompanyDetails
                          ? 3
                          : verifiedCompany
                          ? 2
                          : 1)
                          ? "active"
                          : ""
                      }
                      aria-hidden="true"
                    />
                  ))}
                </div>

                <div className="supplier-verification-step-label">
                  {showApplicationReview
                    ? "STEP 4 OF 4 · FINAL CHECK"
                    : showCompanyDetails
                    ? "STEP 3 OF 4 · COMPANY DETAILS"
                    : verifiedCompany
                    ? "STEP 2 OF 4 · COMPANY INFORMATION"
                    : "STEP 1 OF 4 · VERIFY YOUR COMPANY"}
                </div>
              </>
            )}

            <header className="supplier-verification-header">
              <h2 id="supplier-verification-title">
                {applicationSubmitted
                  ? "Application submitted"
                  : showApplicationReview
                  ? "Review your application"
                  : showCompanyDetails
                  ? "Company details"
                  : verifiedCompany
                  ? "Company information"
                  : "Verify your company"}
              </h2>
              <button
                type="button"
                className="supplier-verification-close"
                onClick={closeVerification}
                aria-label="Close verification"
              >
                ×
              </button>
            </header>

            {applicationSubmitted ? (
              <div className="supplier-application-success" role="status">
                <p>
                  {verifiedCompany?.name} has been sent to IIK for review. You
                  will get a notification when it is approved. After that you
                  can see demand requests and send quotations.
                </p>
                <span className="supplier-application-pending-badge">
                  Pending approval
                </span>
                <button
                  type="button"
                  className="supplier-verify-button supplier-success-account-button"
                  onClick={handleBackToAccount}
                >
                  Back to my account
                </button>
              </div>
            ) : isCheckingCipc ? (
              <>
                <div className="supplier-cipc-checking">
                  <span
                    className="supplier-cipc-spinner"
                    role="status"
                    aria-label="Checking CIPC"
                  />
                  <p>
                    Looking up {cipcNumber.trim()}. This takes a few seconds.
                  </p>
                </div>
                <button
                  type="button"
                  className="supplier-checking-cancel"
                  onClick={closeVerification}
                >
                  Cancel
                </button>
              </>
            ) : showApplicationReview ? (
              <div className="supplier-application-review">
                <p className="supplier-verification-description">
                  Check everything before you submit.
                </p>

                <div className="supplier-review-grid">
                  <section className="supplier-review-card">
                    <h3>Business registration</h3>
                    <dl className="supplier-review-details">
                      <div>
                        <dt>Application type</dt>
                        <dd>Supplier</dd>
                      </div>
                      <div>
                        <dt>CIPC number</dt>
                        <dd>{verifiedCompany.registrationNumber}</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="supplier-review-card">
                    <h3>CIPC verification</h3>
                    <p className="supplier-review-caption">
                      Read-only. Not account approval
                    </p>
                    <dl className="supplier-review-details">
                      <div>
                        <dt>Registered name</dt>
                        <dd>{verifiedCompany.name}</dd>
                      </div>
                      <div>
                        <dt>Company type</dt>
                        <dd>{verifiedCompany.type}</dd>
                      </div>
                      <div>
                        <dt>Registration date</dt>
                        <dd>{verifiedCompany.registrationDate}</dd>
                      </div>
                      <div>
                        <dt>Status</dt>
                        <dd>{verifiedCompany.status}</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="supplier-review-card">
                    <h3>Company profile</h3>
                    <p className="supplier-review-caption">Provided by you</p>
                    <div className="supplier-review-logo-row">
                      {logoPreviewUrl ? (
                        <img
                          className="supplier-review-logo"
                          src={logoPreviewUrl}
                          alt="Uploaded company logo preview"
                        />
                      ) : (
                        <span className="supplier-review-logo">{companyInitials}</span>
                      )}
                      <div>
                        <label className="supplier-logo-upload">
                          Upload logo
                          <input
                            type="file"
                            accept="image/png,image/jpeg"
                            onChange={handleLogoChange}
                          />
                        </label>
                        <span className="supplier-logo-hint">
                          {logoFile
                              ? `${logoFile.name} · ready to upload`
                            : "Logo not uploaded: initials will show"}
                        </span>
                        {logoError && <span className="supplier-verification-error" role="alert">{logoError}</span>}
                      </div>
                    </div>
                    <dl className="supplier-review-details">
                      <div>
                        <dt>Categories</dt>
                        <dd>{selectedCategories.join(", ")}</dd>
                      </div>
                      <div>
                        <dt>Delivery areas</dt>
                        <dd>{deliveryAreas.join(", ")}</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="supplier-review-card">
                    <h3>Contact information</h3>
                    <p className="supplier-review-caption">Provided by you</p>
                    <dl className="supplier-review-details">
                      <div>
                        <dt>Contact person</dt>
                        <dd>{contactPerson}</dd>
                      </div>
                      <div>
                        <dt>Email</dt>
                        <dd>{contactEmail}</dd>
                      </div>
                      <div>
                        <dt>Mobile</dt>
                        <dd>{contactMobile}</dd>
                      </div>
                      <div>
                        <dt>Website</dt>
                        <dd>{website || "Not provided"}</dd>
                      </div>
                    </dl>
                  </section>

                  <section className="supplier-review-card supplier-review-address-card">
                    <h3>Address information</h3>
                    <p className="supplier-review-caption">
                      Registered address from CIPC, the rest from you
                    </p>
                    <dl className="supplier-review-details">
                      <div>
                        <dt>Registered address</dt>
                        <dd>{verifiedCompany.registeredAddress}</dd>
                      </div>
                      <div>
                        <dt>Business address</dt>
                        <dd>
                          {sameRegisteredAddress
                            ? "Same as registered address"
                            : businessAddress}
                        </dd>
                      </div>
                      <div>
                        <dt>Postal address</dt>
                        <dd>{postalAddress || "Not provided"}</dd>
                      </div>
                    </dl>
                  </section>
                </div>

                <button
                  type="button"
                  className="supplier-edit-details-button"
                  onClick={() => setShowApplicationReview(false)}
                >
                  Edit company details
                </button>

                <label className="supplier-review-confirmation">
                  <input
                    type="checkbox"
                    checked={acceptedSupplierTerms}
                    onChange={(event) =>
                      setAcceptedSupplierTerms(event.target.checked)
                    }
                  />
                  <span>I accept the platform’s terms for suppliers.</span>
                </label>
                <label className="supplier-review-confirmation">
                  <input
                    type="checkbox"
                    checked={confirmedApplicationDetails}
                    onChange={(event) =>
                      setConfirmedApplicationDetails(event.target.checked)
                    }
                  />
                  <span>
                    I confirm that the information is correct and that I am
                    allowed to apply for this company.
                  </span>
                </label>

                <div className="supplier-verification-actions">
                  <button
                    type="button"
                    className="supplier-verify-button"
                    disabled={
                      !acceptedSupplierTerms || 
                      !confirmedApplicationDetails || 
                      submittingApplication
                    }
                    onClick={handleSubmitApplication}
                  >
                    {submittingApplication ? "Submitting..." : "Submit application"}
                  </button>
                  <button
                    type="button"
                    className="supplier-cancel-button"
                    onClick={() => setShowApplicationReview(false)}
                  >
                    Back
                  </button>
                </div>
              </div>
            ) : showCompanyDetails ? (
              <>
                <p className="supplier-verification-description">
                  You fill in these details. They are kept separate from the
                  read-only CIPC information. Fields marked * are required.
                </p>

                <form
                  className="supplier-company-details-form"
                  onSubmit={handleCompanyDetailsSubmit}
                  noValidate
                >
                  <div className="supplier-logo-row">
                    <div className="supplier-logo-placeholder">
                      {logoPreviewUrl ? (
                        <img src={logoPreviewUrl} alt="Uploaded company logo preview" />
                      ) : "Logo"}
                    </div>
                    <div>
                      <label className="supplier-logo-upload">
                        Upload logo
                        <input
                          type="file"
                          accept="image/png,image/jpeg"
                          onChange={handleLogoChange}
                        />
                      </label>
                      <span className="supplier-logo-hint">
                        {logoFile
                          ? `${logoFile.name} · ready to upload`
                          : "Company logo. PNG or JPG. Optional."}
                      </span>
                      {logoError && <span className="supplier-verification-error" role="alert">{logoError}</span>}
                    </div>
                  </div>

                  <div className="supplier-details-grid">
                    <label className="supplier-details-field">
                      Contact person *
                      <input
                        type="text"
                        value={contactPerson}
                        onChange={(event) =>
                          setContactPerson(event.target.value)
                        }
                        aria-invalid={Boolean(companyDetailsErrors.contactPerson)}
                        required
                      />
                      {companyDetailsErrors.contactPerson && (
                        <span className="supplier-verification-error" role="alert">
                          {companyDetailsErrors.contactPerson}
                        </span>
                      )}
                    </label>
                    <label className="supplier-details-field">
                      Contact mobile number *
                      <input
                        type="tel"
                        value={contactMobile}
                        onChange={(event) =>
                          setContactMobile(event.target.value)
                        }
                        aria-invalid={Boolean(companyDetailsErrors.contactMobile)}
                        required
                      />
                      {companyDetailsErrors.contactMobile && (
                        <span className="supplier-verification-error" role="alert">
                          {companyDetailsErrors.contactMobile}
                        </span>
                      )}
                    </label>
                    <label className="supplier-details-field">
                      Contact email address *
                      <input
                        type="email"
                        value={contactEmail}
                        onChange={(event) =>
                          setContactEmail(event.target.value)
                        }
                        aria-invalid={Boolean(companyDetailsErrors.contactEmail)}
                        required
                      />
                      {companyDetailsErrors.contactEmail && (
                        <span className="supplier-verification-error" role="alert">
                          {companyDetailsErrors.contactEmail}
                        </span>
                      )}
                    </label>
                    <label className="supplier-details-field">
                      Website (optional)
                      <input
                        type="url"
                        value={website}
                        onChange={(event) => setWebsite(event.target.value)}
                        placeholder="https://example.co.za"
                      />
                    </label>
                  </div>

                  <fieldset className="supplier-detail-group">
                    <legend>Product categories *</legend>
                    <div className="supplier-category-chips">
                      {PRODUCT_CATEGORIES.map((category) => (
                        <button
                          key={category}
                          type="button"
                          className={`supplier-option-chip${
                            selectedCategories.includes(category)
                              ? " selected"
                              : ""
                          }`}
                          aria-pressed={selectedCategories.includes(category)}
                          onClick={() => toggleProductCategory(category)}
                        >
                          {category}
                        </button>
                      ))}
                    </div>
                    {companyDetailsErrors.categories && (
                      <p className="supplier-verification-error" role="alert">
                        {companyDetailsErrors.categories}
                      </p>
                    )}
                  </fieldset>

                  <fieldset className="supplier-detail-group">
                    <legend>Delivery areas *</legend>
                    <div className="supplier-delivery-area-list">
                      {deliveryAreas.map((area) => (
                        <button
                          key={area}
                          type="button"
                          className="supplier-option-chip selected"
                          onClick={() => {
                            setDeliveryAreas((current) => current.filter((entry) => entry !== area));
                            setCompanyDetailsErrors((current) => ({ ...current, deliveryAreas: "" }));
                          }}
                          aria-label={`Remove ${area}`}
                        >
                          {area}
                        </button>
                      ))}
                      {showAddArea ? (
                        <span className="supplier-add-area">
                          <input
                            type="text"
                            value={newDeliveryArea}
                            onChange={(event) =>
                              setNewDeliveryArea(event.target.value)
                            }
                            aria-label="New delivery area"
                            autoFocus
                          />
                          <button
                            type="button"
                            className="supplier-add-area-button"
                            onClick={addDeliveryArea}
                          >
                            Add
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="supplier-option-chip"
                          onClick={() => setShowAddArea(true)}
                        >
                          Add area
                        </button>
                      )}
                    </div>
                    {companyDetailsErrors.deliveryAreas && (
                      <p className="supplier-verification-error" role="alert">
                        {companyDetailsErrors.deliveryAreas}
                      </p>
                    )}
                  </fieldset>

                  <div className="supplier-same-address">
                    <input
                      id="supplier-same-address"
                      type="checkbox"
                      checked={sameRegisteredAddress}
                      disabled={!verifiedCompany.registeredAddress}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setSameRegisteredAddress(checked);
                        setBusinessAddress(
                          checked ? verifiedCompany.registeredAddress : ""
                        );
                      }}
                    />
                    <label htmlFor="supplier-same-address">
                      Business address is the same as the company’s registered
                      address
                    </label>
                  </div>

                  <label className="supplier-details-field supplier-business-address">
                    Business address *
                    <textarea
                      rows="3"
                      value={businessAddress}
                      onChange={(event) =>
                        setBusinessAddress(event.target.value)
                      }
                      aria-invalid={Boolean(companyDetailsErrors.businessAddress)}
                      readOnly={sameRegisteredAddress}
                      required
                    />
                    {companyDetailsErrors.businessAddress && (
                      <span className="supplier-verification-error" role="alert">
                        {companyDetailsErrors.businessAddress}
                      </span>
                    )}
                  </label>

                  <div className="supplier-details-grid supplier-address-row">
                    <label className="supplier-details-field">
                      Postal address
                      <input
                        type="text"
                        value={postalAddress}
                        onChange={(event) =>
                          setPostalAddress(event.target.value)
                        }
                      />
                    </label>
                    <label className="supplier-details-field">
                      Province *
                      <select
                        value={province}
                        onChange={(event) => setProvince(event.target.value)}
                        required
                      >
                        {SUPPLIER_PROVINCES.map((provinceName) => (
                          <option key={provinceName}>{provinceName}</option>
                        ))}
                      </select>
                      {companyDetailsErrors.province && (
                        <span className="supplier-verification-error" role="alert">
                          {companyDetailsErrors.province}
                        </span>
                      )}
                    </label>
                  </div>

                  <div className="supplier-verification-actions">
                    <button
                      type="submit"
                      className="supplier-verify-button"
                    >
                      Review application
                    </button>
                    <button
                      type="button"
                      className="supplier-cancel-button"
                      onClick={() => setShowCompanyDetails(false)}
                    >
                      Back
                    </button>
                  </div>
                </form>
              </>
            ) : verifiedCompany ? (
              <>
                <span className="supplier-cipc-readonly">
                  From CIPC · read-only
                </span>
                <p className="supplier-verification-description">
                  These details come from the CIPC lookup. You cannot change
                  them here.
                </p>
                <dl className="supplier-cipc-details">
                  <div>
                    <dt>Registration number</dt>
                    <dd>{verifiedCompany.registrationNumber}</dd>
                  </div>
                  <div>
                    <dt>Registered company name</dt>
                    <dd>{verifiedCompany.name}</dd>
                  </div>
                  <div>
                    <dt>Company type</dt>
                    <dd>{verifiedCompany.type}</dd>
                  </div>
                  <div>
                    <dt>Registration date</dt>
                    <dd>{verifiedCompany.registrationDate}</dd>
                  </div>
                  <div>
                    <dt>Company status</dt>
                    <dd>{verifiedCompany.status}</dd>
                  </div>
                  <div>
                    <dt>Registered address</dt>
                    <dd>{verifiedCompany.registeredAddress}</dd>
                  </div>
                </dl>
                <p className="supplier-cipc-demo-note">
                  Checking your number does not approve your company. IIK
                  reviews every application.
                </p>
                <div className="supplier-verification-actions">
                  <button
                    type="button"
                    className="supplier-verify-button"
                    onClick={() => setShowCompanyDetails(true)}
                  >
                    Continue to company details
                  </button>
                  <button
                    type="button"
                    className="supplier-cancel-button"
                    onClick={() => {
                      setVerifiedCompany(null);
                      setVerificationError("");
                    }}
                  >
                    Back
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="supplier-verification-description">
                  Enter the CIPC registration number of your company. We check
                  it against CIPC records before you add your details.
                </p>

                <form onSubmit={handleVerifyCompany} noValidate>
                  <label
                    className="supplier-cipc-label"
                    htmlFor="supplier-cipc-number"
                  >
                    CIPC registration number *
                  </label>
                  <input
                    id="supplier-cipc-number"
                    className="supplier-cipc-input"
                    type="text"
                    value={cipcNumber}
                    onChange={(event) => {
                      setCipcNumber(event.target.value);
                      setVerificationError("");
                    }}
                    placeholder="2012/123456/07"
                    aria-invalid={Boolean(verificationError)}
                    aria-describedby={
                      verificationError
                        ? "supplier-cipc-error"
                        : "supplier-cipc-format"
                    }
                    required
                  />
                  <span
                    id="supplier-cipc-format"
                    className="supplier-cipc-format"
                  >
                    Format: YYYY/NNNNNN/NN. Example: 2024/123456/07
                  </span>
                  {verificationError && (
                    <p
                      id="supplier-cipc-error"
                      className="supplier-verification-error"
                      role="alert"
                    >
                      {verificationError}
                    </p>
                  )}

                  <div className="supplier-verification-actions">
                    <button type="submit" className="supplier-verify-button">
                      Verify company
                    </button>
                    <button
                      type="button"
                      className="supplier-cancel-button"
                      onClick={closeVerification}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default SupplierDashboard;