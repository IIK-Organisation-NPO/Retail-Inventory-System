// src/pages/Admin/AdminSuppliers.jsx
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AdminSidebar from "../../components/Admin/AdminSidebar";
import AdminUserMenu from "../../components/Admin/AdminUserMenu";
import { notifyAdminCountsChanged } from "../../utils/adminCounts";
import "../../Style/Admin/AdminStores.css";
import "../../Style/Admin/AdminSuppliers.css";

const API_BASE = "http://localhost:5000";

const STATUS_LABELS = {
  Pending: "Pending approval",
  Approved: "Active",
  Suspended: "Suspended",
  Rejected: "Rejected",
};

const getToken = () =>
  localStorage.getItem("adminToken") || localStorage.getItem("token");

const adminRequest = async (path, options = {}) => {
  const res = await fetch(`${API_BASE}/api/admin/suppliers${path}`, {
    ...options,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || `Request failed (${res.status}).`);
  return body;
};

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" })
    : "";

// Turns a database row into the shape this page displays.
const toViewModel = (row) => {
  const areas = row.deliveryAreas || [];
  return {
    id: String(row.SupplierID),
    name: row.CompanyName,
    contactPerson: row.ContactPerson || `${row.Name} ${row.Surname}`.trim(),
    categories: row.categories || [],
    deliveryAreas: areas,
    deliveryAreasSummary: `${areas.length} area${areas.length === 1 ? "" : "s"}`,
    status: STATUS_LABELS[row.Status] || row.Status,
    registrationNumber: row.RegistrationNumber || "",
    companyType: row.CompanyType || "Not provided by CIPC",
    registered: row.RegistrationDate || "Not provided by CIPC",
    cipcStatus: row.CipcStatus || "Not provided",
    website: row.Website || "Not provided",
    mobile: row.ContactMobile || row.MobileNumber,
    email: row.ContactEmail || row.Email,
    registeredAddress: row.RegisteredAddress || "Not provided by CIPC",
    businessAddress: row.BusinessAddress || "Not provided",
    postalAddress: row.PostalAddress || "Not provided",
    province: row.Province || "Not provided",
    logoUrl: row.LogoUrl ? `${API_BASE}${row.LogoUrl}` : null,
    history: [
      ...[...(row.history || [])].reverse().map((entry) => ({
        title: entry.action,
        detail: [entry.reason, formatDateTime(entry.at)].filter(Boolean).join(" · "),
      })),
      { title: "CIPC check", detail: `Found, ${row.CipcStatus || "status not recorded"}` },
    ],
  };
};

const fetchSuppliers = async () => {
  const body = await adminRequest("");
  return body.suppliers.map(toViewModel);
};

const STATUS_OPTIONS = ["All statuses", "Active", "Pending approval", "Suspended", "Rejected"];
const CATEGORY_OPTIONS = [
  "All categories", "Groceries", "Drinks", "Snacks", "Household",
  "Toiletries", "Stationery", "Agriculture", "Hardware",
];

const AdminSuppliers = () => {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [cipcName, setCipcName] = useState({ id: null, value: "" });
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All categories");
  const [status, setStatus] = useState("All statuses");
  const [dialog, setDialog] = useState(null);
  const [rejectReason, setRejectReason] = useState("Details do not match CIPC");
  const [rejectMessage, setRejectMessage] = useState("");
  const [suspendReason, setSuspendReason] = useState("Other");
  const [suspendNote, setSuspendNote] = useState("");

  const selectedSupplierId = searchParams.get("supplier");
  const selectedSupplier = suppliers.find((supplier) => supplier.id === selectedSupplierId);
  // First load
  useEffect(() => {
    let cancelled = false;
    fetchSuppliers()
      .then((list) => { if (!cancelled) setSuppliers(list); })
      .catch((err) => { if (!cancelled) setLoadError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  // The registered name is not stored, so it is looked up when a company is opened.
  useEffect(() => {
    if (!selectedSupplierId) return undefined;
    let cancelled = false;
    const done = (value) => { if (!cancelled) setCipcName({ id: selectedSupplierId, value }); };
    adminRequest(`/${encodeURIComponent(selectedSupplierId)}`)
      .then((body) => done(body.supplier.cipcName || "Not found at CIPC"))
      .catch(() => done("Could not check CIPC"));
    return () => { cancelled = true; };
  }, [selectedSupplierId]);

  const reloadSuppliers = async () => {
    setLoading(true);
    setLoadError("");
    try {
      setSuppliers(await fetchSuppliers());
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const normalizedSearch = search.trim().toLowerCase();
  const filteredSuppliers = suppliers.filter((supplier) => {
    const matchesSearch = [supplier.name, supplier.registrationNumber]
      .some((value) => value.toLowerCase().includes(normalizedSearch));
    const matchesCategory = category === "All categories" || supplier.categories.includes(category);
    const matchesStatus = status === "All statuses" || supplier.status === status;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const openSupplier = (supplierId) => setSearchParams({ supplier: supplierId });
  const returnToList = () => setSearchParams({});

  const openDialog = (type, supplier) => {
    setDialog({ type, supplierId: supplier.id });
    setActionError("");
    setRejectReason("Details do not match CIPC");
    setRejectMessage("");
    setSuspendReason("Other");
    setSuspendNote("");
  };

  const closeDialog = () => setDialog(null);

  // action is "approve", "reject", "suspend" or "reinstate"
  const updateSupplierStatus = async (action, reason) => {
    if (!dialog || saving) return;
    setSaving(true);
    setActionError("");
    try {
      await adminRequest(`/${dialog.supplierId}/${action}`, {
        method: "PATCH",
        body: JSON.stringify({ reason }),
      });
      closeDialog();
      // The pending-applications badge in the sidebar has changed.
      notifyAdminCountsChanged();
      await reloadSuppliers();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const exportSuppliers = () => {
    const headers = ["Company", "Contact person", "Categories", "Delivery areas", "Status", "CIPC number"];
    const rows = filteredSuppliers.map((supplier) => [
      supplier.name,
      supplier.contactPerson,
      supplier.categories.join(", "),
      supplier.deliveryAreas.join(", "),
      supplier.status,
      supplier.registrationNumber,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "suppliers.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const submitRejection = (event) => {
    event.preventDefault();
    const detail = rejectMessage.trim()
      ? `${rejectReason} — ${rejectMessage.trim()}`
      : rejectReason;
    updateSupplierStatus("reject", detail);
  };

  const submitSuspension = (event) => {
    event.preventDefault();
    const detail = suspendNote.trim()
      ? `${suspendReason} — ${suspendNote.trim()}`
      : suspendReason;
    updateSupplierStatus("suspend", detail);
  };

  return (
    <div className="admin-stores-layout">
      <AdminSidebar />

      <main className="admin-stores-main">
        {loading && suppliers.length === 0 ? (
          <p role="status">Loading suppliers…</p>
        ) : loadError ? (
          <div role="alert">
            <p>{loadError}</p>
            <button type="button" className="admin-store-row-button" onClick={reloadSuppliers}>Retry</button>
          </div>
        ) : selectedSupplier ? (
          <>
            <header className="admin-stores-header">
              <h1>{selectedSupplier.name}</h1>
              <AdminUserMenu />
            </header>

            <button type="button" className="admin-stores-back admin-supplier-back" onClick={returnToList}>
              ← Back to suppliers
            </button>

            <div className="admin-store-detail-grid">
              <section className="admin-store-card">
                <h2>CIPC verification</h2>
                <p className="admin-store-card-subtitle">Read-only, from CIPC</p>
                <dl className="admin-store-fields">
                  <SupplierField label="Registration number" value={selectedSupplier.registrationNumber} />
                  <SupplierField
                    label="Registered name"
                    value={cipcName.id === selectedSupplier.id ? cipcName.value : "Checking..."}
                  />
                  <SupplierField label="Company type" value={selectedSupplier.companyType} />
                  <SupplierField label="Registered" value={selectedSupplier.registered} />
                  <SupplierField label="Status" value={selectedSupplier.cipcStatus} />
                </dl>
              </section>

              <section className="admin-store-card">
                <h2>Profile</h2>
                <p className="admin-store-card-subtitle">Provided by the applicant</p>
                {selectedSupplier.logoUrl && (
                  <img src={selectedSupplier.logoUrl} alt={`${selectedSupplier.name} logo`} style={{ maxWidth: 96, maxHeight: 96 }} />
                )}
                <dl className="admin-store-fields">
                  <SupplierField label="Company name on account" value={selectedSupplier.name} />
                  <SupplierField label="Categories" value={selectedSupplier.categories.join(", ")} />
                  <SupplierField label="Delivery areas" value={selectedSupplier.deliveryAreas.join(", ")} />
                  <SupplierField label="Website" value={selectedSupplier.website} />
                </dl>
              </section>

              <section className="admin-store-card admin-store-decision-card">
                <h2>Decision</h2>
                <span className={`admin-store-status admin-store-status-${selectedSupplier.status.toLowerCase().replace(/\s+/g, "-")}`}>
                  {selectedSupplier.status}
                </span>
                {selectedSupplier.status === "Pending approval" ? (
                  <>
                    <p className="admin-store-decision-copy">
                      Checking the number at CIPC does not approve the account. Compare the details, then decide.
                    </p>
                    <button
                      type="button"
                      className="admin-store-action-button admin-store-approve-button"
                      onClick={() => openDialog("approve", selectedSupplier)}
                    >
                      Approve supplier
                    </button>
                    <button
                      type="button"
                      className="admin-store-action-button admin-store-reject-button"
                      onClick={() => openDialog("reject", selectedSupplier)}
                    >
                      Reject application
                    </button>
                  </>
                ) : selectedSupplier.status === "Active" ? (
                  <>
                    <p className="admin-store-decision-copy">
                      This supplier is active. Suspending it locks demand requests, quotations and orders.
                    </p>
                    <button
                      type="button"
                      className="admin-store-action-button admin-store-suspend-button"
                      onClick={() => openDialog("suspend", selectedSupplier)}
                    >
                      Suspend supplier
                    </button>
                  </>
                ) : (
                  <>
                  <p className="admin-store-decision-copy">
                    {selectedSupplier.status === "Suspended"
                      ? "This supplier is suspended. Existing records are kept."
                      : "This application was rejected. Its decision is recorded in the application history."}
                  </p>
                  {selectedSupplier.status === "Suspended" && (
                    <button
                      type="button"
                      className="admin-store-action-button admin-store-approve-button"
                      onClick={() => openDialog("reinstate", selectedSupplier)}
                    >
                      Reinstate supplier
                    </button>
                  )}
                  </>
                )}
              </section>

              <section className="admin-store-card">
                <h2>Contact information</h2>
                <p className="admin-store-card-subtitle">Provided by the applicant</p>
                <dl className="admin-store-fields">
                  <SupplierField label="Contact person" value={selectedSupplier.contactPerson} />
                  <SupplierField label="Mobile" value={selectedSupplier.mobile} />
                  <SupplierField label="Email" value={selectedSupplier.email} />
                </dl>
              </section>

              <section className="admin-store-card">
                <h2>Address information</h2>
                <dl className="admin-store-fields">
                  <SupplierField label="Registered" value={selectedSupplier.registeredAddress} />
                  <SupplierField label="Business address" value={selectedSupplier.businessAddress} />
                  <SupplierField label="Postal" value={selectedSupplier.postalAddress} />
                  <SupplierField label="Province" value={selectedSupplier.province} />
                </dl>
              </section>

              <section className="admin-store-card admin-store-history-card">
                <h2>Application history</h2>
                <ol className="admin-store-history">
                  {selectedSupplier.history.map((item, index) => (
                    <li key={`${item.title}-${index}`}>
                      <strong>{item.title}</strong>
                      <span>{item.detail}</span>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          </>
        ) : selectedSupplierId ? (
          <section className="admin-store-not-found">
            <h1>Supplier not found</h1>
            <button type="button" className="admin-stores-back admin-supplier-back" onClick={returnToList}>
              ← Back to suppliers
            </button>
          </section>
        ) : (
          <>
            <header className="admin-stores-header">
              <h1>Suppliers</h1>
              <div className="admin-stores-header-actions">
                <button type="button" className="admin-stores-export" onClick={exportSuppliers}>Export</button>
                <AdminUserMenu />
              </div>
            </header>

            <div className="admin-stores-toolbar">
              <label className="admin-stores-search">
                <span className="admin-stores-visually-hidden">Search by company or CIPC number</span>
                <input
                  type="search"
                  placeholder="Search by company or CIPC number"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <label>
                <span className="admin-stores-visually-hidden">Filter by category</span>
                <select value={category} onChange={(event) => setCategory(event.target.value)}>
                  {CATEGORY_OPTIONS.map((option) => <option key={option}>{option}</option>)}
                </select>
              </label>
              <label>
                <span className="admin-stores-visually-hidden">Filter by status</span>
                <select value={status} onChange={(event) => setStatus(event.target.value)}>
                  {STATUS_OPTIONS.map((option) => <option key={option}>{option}</option>)}
                </select>
              </label>
            </div>

            <section className="admin-store-list-card">
              <h2>All suppliers</h2>
              <div className="admin-stores-table-scroll">
                <table className="admin-stores-table admin-suppliers-table">
                  <thead>
                    <tr>
                      <th scope="col">Company</th>
                      <th scope="col">Contact person</th>
                      <th scope="col">Categories</th>
                      <th scope="col">Delivery areas</th>
                      <th scope="col">Status</th>
                      <th scope="col"><span className="admin-stores-visually-hidden">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSuppliers.map((supplier) => (
                      <tr key={supplier.id}>
                        <td>{supplier.name}</td>
                        <td>{supplier.contactPerson}</td>
                        <td>{supplier.categories.join(", ")}</td>
                        <td>{supplier.deliveryAreasSummary}</td>
                        <td>
                          <span className={`admin-store-status admin-store-status-${supplier.status.toLowerCase().replace(/\s+/g, "-")}`}>
                            {supplier.status}
                          </span>
                        </td>
                        <td>
                          <div className="admin-store-row-actions">
                            <button type="button" className="admin-store-row-button" onClick={() => openSupplier(supplier.id)}>
                              {supplier.status === "Pending approval" ? "Review" : "View"}
                            </button>
                            {supplier.status === "Active" && (
                              <button
                                type="button"
                                className="admin-store-row-button admin-store-row-suspend"
                                onClick={() => openDialog("suspend", supplier)}
                              >
                                Suspend
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredSuppliers.length === 0 && (
                      <tr>
                        <td className="admin-stores-empty" colSpan="6">No suppliers match these filters.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="admin-stores-count">Showing {filteredSuppliers.length} of {suppliers.length} suppliers</p>
            </section>
          </>
        )}
      </main>

      {dialog && (
        <div className="admin-store-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}>
          {dialog.type === "approve" && (
            <section className="admin-store-modal" role="dialog" aria-modal="true" aria-labelledby="admin-supplier-modal-title">
              <SupplierModalHeader title="Approve supplier?" onClose={closeDialog} />
              <p className="admin-store-modal-copy">
                Approve {suppliers.find((supplier) => supplier.id === dialog.supplierId)?.name}? The supplier can then sign in and manage their company profile.
              </p>
              <p className="admin-store-modal-note">The supplier sees the approval on their dashboard.</p>
              <ModalError message={actionError} />
              <div className="admin-store-modal-actions">
                <button
                  type="button"
                  className="admin-store-action-button admin-store-approve-button"
                  disabled={saving}
                  onClick={() => updateSupplierStatus("approve")}
                >
                  Approve supplier
                </button>
                <button type="button" className="admin-store-action-button admin-store-cancel-button" onClick={closeDialog}>
                  Cancel
                </button>
              </div>
            </section>
          )}

          {dialog.type === "reinstate" && (
            <section className="admin-store-modal" role="dialog" aria-modal="true" aria-labelledby="admin-supplier-modal-title">
              <SupplierModalHeader title="Reinstate supplier?" onClose={closeDialog} />
              <p className="admin-store-modal-copy">
                Reinstate {suppliers.find((supplier) => supplier.id === dialog.supplierId)?.name}? Their locked sections open again.
              </p>
              <ModalError message={actionError} />
              <div className="admin-store-modal-actions">
                <button type="button" disabled={saving} className="admin-store-action-button admin-store-approve-button" onClick={() => updateSupplierStatus("reinstate")}>
                  Reinstate supplier
                </button>
                <button type="button" className="admin-store-action-button admin-store-cancel-button" onClick={closeDialog}>
                  Cancel
                </button>
              </div>
            </section>
          )}

          {dialog.type === "reject" && (
            <form className="admin-store-modal" role="dialog" aria-modal="true" aria-labelledby="admin-supplier-modal-title" onSubmit={submitRejection}>
              <SupplierModalHeader title="Reject application" onClose={closeDialog} />
              <label className="admin-store-modal-field">
                Reason
                <select value={rejectReason} onChange={(event) => setRejectReason(event.target.value)}>
                  <option>Details do not match CIPC</option>
                  <option>Duplicate application</option>
                  <option>Incomplete application</option>
                  <option>Other</option>
                </select>
              </label>
              <label className="admin-store-modal-field">
                Message to the applicant
                <textarea maxLength={200} value={rejectMessage} onChange={(event) => setRejectMessage(event.target.value)} />
              </label>
              <p className="admin-store-modal-note">The reason is saved in the application history. The applicant can apply again.</p>
              <ModalError message={actionError} />
              <div className="admin-store-modal-actions">
                <button type="submit" disabled={saving} className="admin-store-action-button admin-store-suspend-button">
                  Reject application
                </button>
                <button type="button" className="admin-store-action-button admin-store-cancel-button" onClick={closeDialog}>
                  Cancel
                </button>
              </div>
            </form>
          )}

          {dialog.type === "suspend" && (
            <form className="admin-store-modal" role="dialog" aria-modal="true" aria-labelledby="admin-supplier-modal-title" onSubmit={submitSuspension}>
              <SupplierModalHeader title="Suspend this supplier?" onClose={closeDialog} />
              <p className="admin-store-modal-copy">
                Suspending {suppliers.find((supplier) => supplier.id === dialog.supplierId)?.name} locks its demand requests, quotations and orders.
              </p>
              <label className="admin-store-modal-field">
                Reason
                <select value={suspendReason} onChange={(event) => setSuspendReason(event.target.value)}>
                  <option>Other</option>
                  <option>Policy violation</option>
                  <option>Suspected fraud</option>
                  <option>Inactive supplier</option>
                </select>
              </label>
              <label className="admin-store-modal-field">
                Note (kept in the application history)
                <textarea maxLength={200} value={suspendNote} onChange={(event) => setSuspendNote(event.target.value)} />
              </label>
              <ModalError message={actionError} />
              <div className="admin-store-modal-actions">
                <button type="submit" disabled={saving} className="admin-store-action-button admin-store-suspend-button">
                  Suspend supplier
                </button>
                <button type="button" className="admin-store-action-button admin-store-cancel-button" onClick={closeDialog}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};

const SupplierField = ({ label, value }) => (
  <div className="admin-store-field">
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);

const ModalError = ({ message }) =>
  message ? <p role="alert" style={{ color: "#b00020" }}>{message}</p> : null;

const SupplierModalHeader = ({ title, onClose }) => (
  <header className="admin-store-modal-header">
    <h2 id="admin-supplier-modal-title">{title}</h2>
    <button type="button" aria-label="Close" onClick={onClose}>×</button>
  </header>
);

export default AdminSuppliers;