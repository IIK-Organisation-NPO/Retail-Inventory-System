import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import "../../Style/components/Supplier/SupplierDashboard.css";

const API_BASE = "http://localhost:5000";
const CIPC_PATTERN = /^\d{4}\/\d{6}\/\d{2}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STATUS_KEY = "supplierApprovalStatus";
const STATUS_EVENT = "supplier-status-changed";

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

const ERROR_STYLE = { color: "#b00020", margin: "6px 0 0", fontSize: "0.875rem" };
const ERROR_BORDER = { borderColor: "#b00020" };

const getToken = () =>
  localStorage.getItem("supplierToken") || localStorage.getItem("token");

// Plain request helper: no React state in here.
const fetchDashboard = async () => {
  const token = getToken();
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
  return body;
};

// Tell the sidebar which items to lock.
const syncStatus = (status) => {
  localStorage.setItem(STATUS_KEY, status);
  window.dispatchEvent(new Event(STATUS_EVENT));
};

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

// "2026-11-20" -> "20 Nov"
const formatShortDate = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(`${iso}T00:00:00`).toLocaleDateString("en-ZA", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return "—";
  }
};

// "2026-11-22" -> "Sun 22 Nov"
const formatClosesDate = (iso) => {
  if (!iso) return "—";
  try {
    const date = new Date(`${iso}T00:00:00`);
    const weekday = date.toLocaleDateString("en-ZA", { weekday: "short" });
    return `${weekday} ${formatShortDate(iso)}`;
  } catch {
    return "—";
  }
};

// "Quote submitted" -> "quote-submitted" (used for the status pill class)
const statusClass = (status) =>
  String(status || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");

// "Tiger Brands Ltd" -> "TB"
const getInitials = (name) => {
  const letters = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return letters || "S";
};

const FieldError = ({ id, message }) =>
  message ? (
    <p id={id} className="supplier-verification-error" role="alert" style={ERROR_STYLE}>
      {message}
    </p>
  ) : null;

// --- shared header (company name comes from the API, not localStorage) ---
const DashboardHeader = ({ title, companyName }) => (
  <header className="supplier-dashboard-header">
    <h1>{title}</h1>
    <div className="supplier-dashboard-account">
      <Link
        to="/supplier/company-profile"
        className="supplier-company-pill"
        aria-label="Company profile"
      >
        <span className="supplier-company-initials" aria-hidden="true">
          {getInitials(companyName)}
        </span>
        <span>{companyName || "Supplier"}</span>
      </Link>
      <SupplierUserMenu />
    </div>
  </header>
);

const emptyCell = { textAlign: "center", color: "#666" };

// --- Dashboard shown once a company has registered (pending/approved/suspended) ---
const SupplierMainDashboard = ({ data, onOpenRequests, onOpenOrders }) => {
  const {
    supplier,
    stats,
    newMatchingRequests,
    demandRequests,
    ordersWaiting,
    recentQuotes,
  } = data;
  const status = supplier.approvalStatus;
  const approved = status === "APPROVED";

  const statCards = [
    { label: "Open demand requests", value: stats.openDemandRequests },
    { label: "Not quoted yet", value: stats.notQuotedYet },
    { label: "Quotes accepted", value: stats.quotesAccepted },
    { label: "Orders to confirm", value: stats.ordersToConfirm },
  ];

  const lockedText =
    status === "SUSPENDED"
      ? "Locked while your account is suspended."
      : "Locked until IIK approves your company.";

  return (
    <main className="supplier-dashboard-main supplier-approved-dashboard">
      <DashboardHeader title="Dashboard" companyName={supplier.companyName} />

      {approved ? (
        newMatchingRequests > 0 ? (
          <p className="supplier-approved-notice" role="status">
            {newMatchingRequests === 1
              ? "1 new demand request matches your product categories."
              : `${newMatchingRequests} new demand requests match your product categories.`}
          </p>
        ) : null
      ) : status === "SUSPENDED" ? (
        <p className="supplier-registration-notice" role="status">
          Your account is suspended. Contact IIK to find out why. Demand
          requests, quotations and orders are locked until it is reinstated.
        </p>
      ) : (
        <p className="supplier-registration-notice" role="status">
          Your application is waiting for IIK approval
          {supplier.cipcNumber ? ` (CIPC ${supplier.cipcNumber})` : ""}. You
          will be notified when it is approved. Demand requests, quotations and
          orders unlock after that.
        </p>
      )}

      <section
        className="supplier-dashboard-stats"
        aria-label="Supplier activity summary"
      >
        {statCards.map((stat) => (
          <article className="supplier-dashboard-stat" key={stat.label}>
            <span>{stat.label}</span>
            <strong>{stat.value}</strong>
          </article>
        ))}
      </section>

      <section className="supplier-dashboard-panel supplier-demand-panel">
        <div className="supplier-dashboard-panel-header">
          <h2>Open demand requests</h2>
          <button
            type="button"
            className="supplier-dashboard-outline-button"
            onClick={onOpenRequests}
            disabled={!approved}
            title={approved ? "" : "Available after IIK approves your company"}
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
              {!approved || demandRequests.length === 0 ? (
                <tr>
                  <td colSpan={6} style={emptyCell}>
                    {approved ? "No demand requests yet." : lockedText}
                  </td>
                </tr>
              ) : (
                demandRequests.map((request) => (
                  <tr key={request.id}>
                    <td>{request.product}</td>
                    <td>{request.combinedDemand}</td>
                    <td>{request.stores}</td>
                    <td>{formatClosesDate(request.closes)}</td>
                    <td>
                      <span
                        className={`supplier-dashboard-status ${statusClass(
                          request.status
                        )}`}
                      >
                        {request.status}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="supplier-dashboard-text-button"
                        onClick={onOpenRequests}
                      >
                        {request.status === "New" ? "View and quote" : "View"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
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
                {!approved || ordersWaiting.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={emptyCell}>
                      {approved ? "No orders yet." : lockedText}
                    </td>
                  </tr>
                ) : (
                  ordersWaiting.map((order) => (
                    <tr key={order.id}>
                      <td>{order.order}</td>
                      <td>{order.product || "—"}</td>
                      <td>{order.quantity ?? "—"}</td>
                      <td>
                        {order.total === null ? "—" : formatRand(order.total)}
                      </td>
                      <td>{formatShortDate(order.deliverBy)}</td>
                      <td>
                        <button
                          type="button"
                          className="supplier-dashboard-text-button"
                          onClick={onOpenOrders}
                        >
                          Confirm order
                        </button>
                      </td>
                    </tr>
                  ))
                )}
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
                  <th scope="col">Product</th>
                  <th scope="col">Unit price</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentQuotes.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={emptyCell}>
                      {approved ? "No quotations yet." : lockedText}
                    </td>
                  </tr>
                ) : (
                  recentQuotes.map((q) => (
                    <tr key={q.id}>
                      <td>{q.product || "—"}</td>
                      <td>
                        {q.unitPrice === null ? "—" : formatRand(q.unitPrice)}
                      </td>
                      <td>
                        <span
                          className={`supplier-dashboard-status ${statusClass(
                            q.status
                          )}`}
                        >
                          {q.status}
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

// --- Welcome screen with the registration card (not registered / rejected) ---
const SupplierWelcome = ({ supplier, onStartRegistration }) => {
  const rejected = supplier.approvalStatus === "REJECTED";

  return (
    <main className="supplier-dashboard-main">
      <DashboardHeader title="Welcome" companyName={supplier.companyName} />

      <p className="supplier-registration-notice" role="status">
        {rejected
          ? "Your last application was not approved. Check your details and register again."
          : "Your company is not registered yet. You cannot see demand requests until it is approved."}
      </p>

      <section
        className="supplier-register-card"
        aria-labelledby="supplier-register-title"
      >
        <h2 id="supplier-register-title">Register your company</h2>
        <p className="supplier-register-description">
          Before you can see demand requests and send quotations, register your
          company using its CIPC registration number.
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
          onClick={onStartRegistration}
        >
          Register your company
        </button>
      </section>
    </main>
  );
};

// --- Multi-step registration modal ---
// Steps: 1 CIPC number, 2 CIPC information, 3 company details, 4 review.
const RegistrationModal = ({ onClose, onSubmitted }) => {
  const [step, setStep] = useState(1);
  const [submitted, setSubmitted] = useState(false);

  // step 1
  const [cipcNumber, setCipcNumber] = useState("");
  const [cipcError, setCipcError] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const checkIdRef = useRef(0);

  // step 2 (data returned by the CIPC lookup)
  const [company, setCompany] = useState(null);

  // step 3
  const [logoFile, setLogoFile] = useState(null);
  const [contactPerson, setContactPerson] = useState("");
  const [contactMobile, setContactMobile] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [deliveryAreas, setDeliveryAreas] = useState([]);
  const [showAddArea, setShowAddArea] = useState(false);
  const [newDeliveryArea, setNewDeliveryArea] = useState("");
  const [sameRegisteredAddress, setSameRegisteredAddress] = useState(true);
  const [businessAddress, setBusinessAddress] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const [province, setProvince] = useState("Gauteng");
  const [errors, setErrors] = useState({});

  // step 4
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [confirmedDetails, setConfirmedDetails] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const clearError = (key) =>
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });

  // ---- step 1: look the number up on the server (CIPC) ----
  const handleVerifyCompany = async (event) => {
    event.preventDefault();
    const value = cipcNumber.trim();

    if (!value) {
      setCipcError("Enter your CIPC registration number.");
      return;
    }
    if (!CIPC_PATTERN.test(value)) {
      setCipcError("Enter the CIPC number in the format YYYY/NNNNNN/NN.");
      return;
    }

    setCipcError("");
    setIsChecking(true);
    const checkId = ++checkIdRef.current;

    try {
      const res = await fetch(`${API_BASE}/api/supplier/verify-cipc`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ cipcNumber: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (checkId !== checkIdRef.current) return; // cancelled meanwhile

      if (!res.ok) {
        setCipcError(
          data.errors?.cipcNumber ||
            data.message ||
            "CIPC lookup failed. Please try again."
        );
        return;
      }

      setCompany({
        registrationNumber: data.registrationNumber,
        name: data.companyName,
        type: data.companyType,
        registrationDate: data.registrationDate,
        status: data.status,
        registeredAddress: data.address,
        source: data.source,
      });
      setSameRegisteredAddress(true);
      setBusinessAddress(data.address || "");
      setStep(2);
    } catch {
      if (checkId !== checkIdRef.current) return;
      setCipcError("Could not reach the server. Please try again.");
    } finally {
      if (checkId === checkIdRef.current) setIsChecking(false);
    }
  };

  const cancelChecking = () => {
    checkIdRef.current += 1; // ignore the pending response
    setIsChecking(false);
  };

  // ---- step 3 helpers ----
  const toggleProductCategory = (category) => {
    clearError("categories");
    setSelectedCategories((current) =>
      current.includes(category)
        ? current.filter((entry) => entry !== category)
        : [...current, category]
    );
  };

  const addDeliveryArea = () => {
    const area = newDeliveryArea.trim();
    if (!area) {
      setErrors((current) => ({ ...current, newArea: "Enter an area name." }));
      return;
    }
    if (area.length > 50) {
      setErrors((current) => ({
        ...current,
        newArea: "Area names must be 50 characters or fewer.",
      }));
      return;
    }
    if (deliveryAreas.some((entry) => entry.toLowerCase() === area.toLowerCase())) {
      setErrors((current) => ({
        ...current,
        newArea: "You already added that area.",
      }));
      return;
    }
    clearError("newArea");
    clearError("deliveryAreas");
    setDeliveryAreas((current) => [...current, area]);
    setNewDeliveryArea("");
    setShowAddArea(false);
  };

  const handleLogoChange = (event) => {
    const file = event.target.files?.[0] ?? null;
    clearError("logo");
    if (!file) {
      setLogoFile(null);
      return;
    }
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setLogoFile(null);
      setErrors((current) => ({ ...current, logo: "Logo must be a PNG or JPG image." }));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoFile(null);
      setErrors((current) => ({ ...current, logo: "Logo must be 2 MB or smaller." }));
      return;
    }
    setLogoFile(file);
  };

  const validateDetails = () => {
    const next = {};

    if (!contactPerson.trim()) next.contactPerson = "Enter the contact person’s name.";

    const mobile = contactMobile.replace(/[\s-]/g, "");
    if (!mobile) next.contactMobile = "Enter a contact mobile number.";
    else if (!/^\+?\d{9,15}$/.test(mobile)) {
      next.contactMobile = "Enter a valid mobile number.";
    }

    if (!contactEmail.trim()) next.contactEmail = "Enter a contact email address.";
    else if (!EMAIL_PATTERN.test(contactEmail.trim())) {
      next.contactEmail = "Enter a valid email address.";
    }

    if (website.trim()) {
      try {
        const url = new URL(website.trim());
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          throw new Error("bad protocol");
        }
      } catch {
        next.website = "Enter a full web address starting with http:// or https://";
      }
    }

    if (!selectedCategories.length) {
      next.categories = "Choose at least one product category.";
    }
    if (!deliveryAreas.length) next.deliveryAreas = "Add at least one delivery area.";
    if (!businessAddress.trim()) next.businessAddress = "Enter the business address.";
    if (!province) next.province = "Select a province.";
    if (errors.logo) next.logo = errors.logo;

    return next;
  };

  const handleReviewApplication = (event) => {
    event.preventDefault();
    const found = validateDetails();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setStep(4);
  };

  const companyInitials = company?.name
    ?.split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

  // ---- step 4: submit ----
  const handleSubmitApplication = async () => {
    setSubmitting(true);
    setSubmitError("");

    const form = new FormData();
    form.append("cipcNumber", company.registrationNumber);
    form.append("contactPerson", contactPerson.trim());
    form.append("contactMobile", contactMobile.trim());
    form.append("contactEmail", contactEmail.trim());
    form.append("website", website.trim());
    form.append("categories", JSON.stringify(selectedCategories));
    form.append("deliveryAreas", JSON.stringify(deliveryAreas));
    form.append("sameRegisteredAddress", String(sameRegisteredAddress));
    form.append("businessAddress", businessAddress.trim());
    form.append("postalAddress", postalAddress.trim());
    form.append("province", province);
    if (logoFile) form.append("logo", logoFile);

    try {
      const res = await fetch(`${API_BASE}/api/supplier/register`, {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken()}` }, // no Content-Type: the browser sets it
        body: form,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const serverErrors = data.errors || {};

        if (serverErrors.cipcNumber) {
          setCompany(null);
          setCipcError(serverErrors.cipcNumber);
          setStep(1);
          return;
        }

        const fieldKeys = [
          "contactPerson",
          "contactMobile",
          "contactEmail",
          "website",
          "categories",
          "deliveryAreas",
          "businessAddress",
          "postalAddress",
          "province",
          "logo",
        ];
        const detailErrors = {};
        fieldKeys.forEach((key) => {
          if (serverErrors[key]) detailErrors[key] = serverErrors[key];
        });
        if (Object.keys(detailErrors).length > 0) {
          setErrors(detailErrors);
          setStep(3);
          return;
        }

        setSubmitError(
          data.message || "Failed to submit your application. Please try again."
        );
        return;
      }

      setSubmitted(true);
      onSubmitted(); // refresh the dashboard behind the modal
    } catch {
      setSubmitError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const wide = !submitted && step >= 3;

  const stepLabel =
    step === 4
      ? "STEP 4 OF 4 · FINAL CHECK"
      : step === 3
      ? "STEP 3 OF 4 · COMPANY DETAILS"
      : step === 2
      ? "STEP 2 OF 4 · COMPANY INFORMATION"
      : "STEP 1 OF 4 · VERIFY YOUR COMPANY";

  const title = submitted
    ? "Application submitted"
    : step === 4
    ? "Review your application"
    : step === 3
    ? "Company details"
    : step === 2
    ? "Company information"
    : "Verify your company";

  return (
    <div className="supplier-modal-overlay">
      <section
        className={`supplier-verification-modal${
          wide ? " supplier-company-details-modal" : ""
        }${submitted ? " supplier-application-success-modal" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="supplier-verification-title"
      >
        {!submitted && (
          <>
            <div
              className="supplier-registration-progress"
              aria-label={`Step ${step} of 4`}
            >
              {REGISTRATION_STEPS.map((stepText, index) => (
                <span
                  key={stepText}
                  className={index < step ? "active" : ""}
                  aria-hidden="true"
                />
              ))}
            </div>
            <div className="supplier-verification-step-label">{stepLabel}</div>
          </>
        )}

        <header className="supplier-verification-header">
          <h2 id="supplier-verification-title">{title}</h2>
          <button
            type="button"
            className="supplier-verification-close"
            onClick={onClose}
            aria-label="Close verification"
          >
            ×
          </button>
        </header>

        {submitted ? (
          <div className="supplier-application-success" role="status">
            <p>
              {company?.name} has been sent to IIK for review. You will get a
              notification when it is approved. After that you can see demand
              requests and send quotations.
            </p>
            <span className="supplier-application-pending-badge">
              Pending approval
            </span>
            <button
              type="button"
              className="supplier-verify-button supplier-success-account-button"
              onClick={onClose}
            >
              Back to my account
            </button>
          </div>
        ) : step === 1 && isChecking ? (
          <>
            <div className="supplier-cipc-checking">
              <span
                className="supplier-cipc-spinner"
                role="status"
                aria-label="Checking CIPC"
              />
              <p>Looking up {cipcNumber.trim()}. This takes a few seconds.</p>
            </div>
            <button
              type="button"
              className="supplier-checking-cancel"
              onClick={cancelChecking}
            >
              Cancel
            </button>
          </>
        ) : step === 1 ? (
          <>
            <p className="supplier-verification-description">
              Enter the CIPC registration number of your company. We check it
              against CIPC records before you add your details.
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
                  setCipcError("");
                }}
                placeholder="2012/123456/07"
                aria-invalid={cipcError ? "true" : "false"}
                aria-describedby={
                  cipcError ? "supplier-cipc-error" : "supplier-cipc-format"
                }
                style={cipcError ? ERROR_BORDER : undefined}
              />
              {cipcError ? (
                <FieldError id="supplier-cipc-error" message={cipcError} />
              ) : (
                <span id="supplier-cipc-format" className="supplier-cipc-format">
                  Format: YYYY/NNNNNN/NN. Example: 2012/123456/07
                </span>
              )}

              <div className="supplier-verification-actions">
                <button type="submit" className="supplier-verify-button">
                  Verify company
                </button>
                <button
                  type="button"
                  className="supplier-cancel-button"
                  onClick={onClose}
                >
                  Cancel
                </button>
              </div>
            </form>
          </>
        ) : step === 2 ? (
          <>
            <span className="supplier-cipc-readonly">From CIPC · read-only</span>
            <p className="supplier-verification-description">
              These details come from the CIPC lookup. You cannot change them
              here.
            </p>
            <dl className="supplier-cipc-details">
              <div>
                <dt>Registration number</dt>
                <dd>{company.registrationNumber}</dd>
              </div>
              <div>
                <dt>Registered company name</dt>
                <dd>{company.name}</dd>
              </div>
              <div>
                <dt>Company type</dt>
                <dd>{company.type || "Not provided by CIPC"}</dd>
              </div>
              <div>
                <dt>Registration date</dt>
                <dd>{company.registrationDate || "Not provided by CIPC"}</dd>
              </div>
              <div>
                <dt>Company status</dt>
                <dd>{company.status}</dd>
              </div>
              <div>
                <dt>Registered address</dt>
                <dd>{company.registeredAddress || "Not provided by CIPC"}</dd>
              </div>
            </dl>
            {company.source === "mock" && (
              <p className="supplier-cipc-demo-note">
                Test mode: this company comes from the built-in test list, not
                the real CIPC register.
              </p>
            )}
            <p className="supplier-cipc-demo-note">
              Checking your number does not approve your company. IIK reviews
              every application.
            </p>
            <div className="supplier-verification-actions">
              <button
                type="button"
                className="supplier-verify-button"
                onClick={() => setStep(3)}
              >
                Continue to company details
              </button>
              <button
                type="button"
                className="supplier-cancel-button"
                onClick={() => {
                  setCompany(null);
                  setCipcError("");
                  setStep(1);
                }}
              >
                Back
              </button>
            </div>
          </>
        ) : step === 3 ? (
          <>
            <p className="supplier-verification-description">
              You fill in these details. They are kept separate from the
              read-only CIPC information. Fields marked * are required.
            </p>

            <form
              className="supplier-company-details-form"
              onSubmit={handleReviewApplication}
              noValidate
            >
              <div className="supplier-logo-row">
                <div className="supplier-logo-placeholder">
                  {logoFile ? logoFile.name.slice(0, 8) : "Logo"}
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
                    Company logo. PNG or JPG, up to 2 MB. Optional.
                  </span>
                  <FieldError message={errors.logo} />
                </div>
              </div>

              <div className="supplier-details-grid">
                <label className="supplier-details-field">
                  Contact person *
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(event) => {
                      setContactPerson(event.target.value);
                      clearError("contactPerson");
                    }}
                    style={errors.contactPerson ? ERROR_BORDER : undefined}
                    aria-invalid={errors.contactPerson ? "true" : "false"}
                  />
                  <FieldError message={errors.contactPerson} />
                </label>
                <label className="supplier-details-field">
                  Contact mobile number *
                  <input
                    type="tel"
                    value={contactMobile}
                    onChange={(event) => {
                      setContactMobile(event.target.value);
                      clearError("contactMobile");
                    }}
                    style={errors.contactMobile ? ERROR_BORDER : undefined}
                    aria-invalid={errors.contactMobile ? "true" : "false"}
                  />
                  <FieldError message={errors.contactMobile} />
                </label>
                <label className="supplier-details-field">
                  Contact email address *
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(event) => {
                      setContactEmail(event.target.value);
                      clearError("contactEmail");
                    }}
                    style={errors.contactEmail ? ERROR_BORDER : undefined}
                    aria-invalid={errors.contactEmail ? "true" : "false"}
                  />
                  <FieldError message={errors.contactEmail} />
                </label>
                <label className="supplier-details-field">
                  Website (optional)
                  <input
                    type="url"
                    value={website}
                    onChange={(event) => {
                      setWebsite(event.target.value);
                      clearError("website");
                    }}
                    placeholder="https://example.co.za"
                    style={errors.website ? ERROR_BORDER : undefined}
                    aria-invalid={errors.website ? "true" : "false"}
                  />
                  <FieldError message={errors.website} />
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
                        selectedCategories.includes(category) ? " selected" : ""
                      }`}
                      aria-pressed={selectedCategories.includes(category)}
                      onClick={() => toggleProductCategory(category)}
                    >
                      {category}
                    </button>
                  ))}
                </div>
                <FieldError message={errors.categories} />
              </fieldset>

              <fieldset className="supplier-detail-group">
                <legend>Delivery areas *</legend>
                <div className="supplier-delivery-area-list">
                  {deliveryAreas.map((area) => (
                    <button
                      key={area}
                      type="button"
                      className="supplier-option-chip selected"
                      onClick={() =>
                        setDeliveryAreas((current) =>
                          current.filter((entry) => entry !== area)
                        )
                      }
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
                        onChange={(event) => {
                          setNewDeliveryArea(event.target.value);
                          clearError("newArea");
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            addDeliveryArea();
                          }
                        }}
                        aria-label="New delivery area"
                        style={errors.newArea ? ERROR_BORDER : undefined}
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
                <FieldError message={errors.newArea} />
                <FieldError message={errors.deliveryAreas} />
              </fieldset>

              <div className="supplier-same-address">
                <input
                  id="supplier-same-address"
                  type="checkbox"
                  checked={sameRegisteredAddress}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSameRegisteredAddress(checked);
                    setBusinessAddress(
                      checked ? company.registeredAddress || "" : ""
                    );
                    clearError("businessAddress");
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
                  onChange={(event) => {
                    setBusinessAddress(event.target.value);
                    clearError("businessAddress");
                  }}
                  readOnly={sameRegisteredAddress && Boolean(company.registeredAddress)}
                  style={errors.businessAddress ? ERROR_BORDER : undefined}
                  aria-invalid={errors.businessAddress ? "true" : "false"}
                />
                <FieldError message={errors.businessAddress} />
              </label>

              <div className="supplier-details-grid supplier-address-row">
                <label className="supplier-details-field">
                  Postal address
                  <input
                    type="text"
                    value={postalAddress}
                    onChange={(event) => {
                      setPostalAddress(event.target.value);
                      clearError("postalAddress");
                    }}
                    style={errors.postalAddress ? ERROR_BORDER : undefined}
                  />
                  <FieldError message={errors.postalAddress} />
                </label>
                <label className="supplier-details-field">
                  Province *
                  <select
                    value={province}
                    onChange={(event) => {
                      setProvince(event.target.value);
                      clearError("province");
                    }}
                    style={errors.province ? ERROR_BORDER : undefined}
                  >
                    {SUPPLIER_PROVINCES.map((provinceName) => (
                      <option key={provinceName}>{provinceName}</option>
                    ))}
                  </select>
                  <FieldError message={errors.province} />
                </label>
              </div>

              <div className="supplier-verification-actions">
                <button type="submit" className="supplier-verify-button">
                  Review application
                </button>
                <button
                  type="button"
                  className="supplier-cancel-button"
                  onClick={() => setStep(2)}
                >
                  Back
                </button>
              </div>
            </form>
          </>
        ) : (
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
                    <dd>{company.registrationNumber}</dd>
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
                    <dd>{company.name}</dd>
                  </div>
                  <div>
                    <dt>Company type</dt>
                    <dd>{company.type || "Not provided by CIPC"}</dd>
                  </div>
                  <div>
                    <dt>Registration date</dt>
                    <dd>{company.registrationDate || "Not provided by CIPC"}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{company.status}</dd>
                  </div>
                </dl>
              </section>

              <section className="supplier-review-card">
                <h3>Company profile</h3>
                <p className="supplier-review-caption">Provided by you</p>
                <div className="supplier-review-logo-row">
                  <span className="supplier-review-logo">{companyInitials}</span>
                  <span className="supplier-logo-hint">
                    {logoFile
                      ? logoFile.name
                      : "Logo not uploaded: initials will show"}
                  </span>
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
                    <dd>{company.registeredAddress || "Not provided by CIPC"}</dd>
                  </div>
                  <div>
                    <dt>Business address</dt>
                    <dd>
                      {sameRegisteredAddress && company.registeredAddress
                        ? "Same as registered address"
                        : businessAddress}
                    </dd>
                  </div>
                  <div>
                    <dt>Postal address</dt>
                    <dd>{postalAddress || "Not provided"}</dd>
                  </div>
                  <div>
                    <dt>Province</dt>
                    <dd>{province}</dd>
                  </div>
                </dl>
              </section>
            </div>

            <button
              type="button"
              className="supplier-edit-details-button"
              onClick={() => setStep(3)}
            >
              Edit company details
            </button>

            <label className="supplier-review-confirmation">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(event) => setAcceptedTerms(event.target.checked)}
              />
              <span>I accept the platform’s terms for suppliers.</span>
            </label>
            <label className="supplier-review-confirmation">
              <input
                type="checkbox"
                checked={confirmedDetails}
                onChange={(event) => setConfirmedDetails(event.target.checked)}
              />
              <span>
                I confirm that the information is correct and that I am allowed
                to apply for this company.
              </span>
            </label>

            <FieldError message={submitError} />

            <div className="supplier-verification-actions">
              <button
                type="button"
                className="supplier-verify-button"
                disabled={!acceptedTerms || !confirmedDetails || submitting}
                onClick={handleSubmitApplication}
              >
                {submitting ? "Submitting..." : "Submit application"}
              </button>
              <button
                type="button"
                className="supplier-cancel-button"
                onClick={() => setStep(3)}
                disabled={submitting}
              >
                Back
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

// --- MAIN COMPONENT ---
const SupplierDashboard = () => {
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  // Starts true because the first load begins as soon as the page mounts,
  // so the effect below never has to set it synchronously.
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showRegistration, setShowRegistration] = useState(false);

  // First load. State is only set after the request resolves (async),
  // never synchronously in the effect body.
  useEffect(() => {
    let cancelled = false;

    fetchDashboard()
      .then((body) => {
        if (cancelled) return;
        setDashboard(body);
        syncStatus(body.supplier.approvalStatus);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message || "Failed to load dashboard.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Used by the Retry button and after the application is submitted
  // (called from event handlers, not from an effect).
  const reloadDashboard = async () => {
    setLoading(true);
    setError("");
    try {
      const body = await fetchDashboard();
      setDashboard(body);
      syncStatus(body.supplier.approvalStatus);
    } catch (err) {
      setError(err.message || "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  };

  let content;

  if (!dashboard) {
    // Nothing known yet: don't flash the registration card.
    content = (
      <main className="supplier-dashboard-main">
        <header className="supplier-dashboard-header">
          <h1>Dashboard</h1>
        </header>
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
              onClick={reloadDashboard}
            >
              Retry
            </button>
          </div>
        )}
      </main>
    );
  } else {
    const status = dashboard.supplier.approvalStatus;
    const needsRegistration =
      status === "NOT_REGISTERED" || status === "REJECTED";

    content = needsRegistration ? (
      <SupplierWelcome
        supplier={dashboard.supplier}
        onStartRegistration={() => setShowRegistration(true)}
      />
    ) : (
      <SupplierMainDashboard
        data={dashboard}
        onOpenRequests={() => navigate("/supplier/demand-requests")}
        onOpenOrders={() => navigate("/supplier/orders")}
      />
    );
  }

  return (
    <div className="supplier-dashboard-layout">
      <SupplierSidebar />
      {content}

      {showRegistration && (
        <RegistrationModal
          onClose={() => setShowRegistration(false)}
          onSubmitted={reloadDashboard}
        />
      )}
    </div>
  );
};

export default SupplierDashboard;