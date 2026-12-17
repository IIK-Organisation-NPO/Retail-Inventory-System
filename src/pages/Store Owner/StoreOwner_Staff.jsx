// src/pages/Store Owner/StoreOwner_Staff.jsx
import { useCallback, useEffect, useMemo, useState } from "react";
import "../../Style/Store Owner/StoreOwnerInventory.css";
import "../../Style/Store Owner/StoreOwner_Staff.css";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import StoreOwner_AddStaff_popup from "../../components/Store Owner/StoreOwner_AddStaff_popup";
import StoreOwner_ConfirmModal from "../../components/Store Owner/StoreOwner_ConfirmModal";
import useActiveStore from "../../hooks/useActiveStore";

const API = "http://localhost:5000/api";
const TOAST_MS = 3000;

// "0820000011" -> "082 000 0011"
const formatMobile = (digits) => {
  if (!digits) return "N/A";
  const clean = digits.replace(/\D/g, "");
  return `${clean.slice(0, 3)} ${clean.slice(3, 6)} ${clean.slice(6)}`;
};

const fullName = (s) => `${s.name} ${s.surname}`;

const StoreOwner_Staff = () => {
  const token = localStorage.getItem("token");

  // The first store ID is checked against the signed-in user's real stores.
  // The owner's real stores also feed the Add staff popup.
  const {
    storeId: verifiedStoreId,
    stores: myStores,
    loading: storeLoading,
    hasNoStores,
    error: storeError,
  } = useActiveStore();

  // This page has a store switcher with an onChange, so the owner can change store
  // without a reload. The switcher's choice wins once it has been used.
  const [selectedStoreId, setSelectedStoreId] = useState(null);
  const storeId = selectedStoreId || verifiedStoreId;

  const stores = useMemo(() => myStores.map(({ id, name }) => ({ id, name })), [myStores]);

  // --- State ---
  const [staff, setStaff] = useState([]);
  const [error, setError] = useState("");
  // The store the staff list on screen belongs to. Loading is true until it matches storeId.
  const [loadedFor, setLoadedFor] = useState(null);

  const [popup, setPopup] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState("");

  const dataLoading = Boolean(token) && Boolean(storeId) && loadedFor !== storeId;

  const formatStaff = useCallback(
    (data) =>
      data.map((s) => ({
        id: s.id,
        name: s.name,
        surname: s.surname,
        email: s.email,
        mobile: s.mobile,
        role: s.role,
        status: s.IsActive ? "Active" : "Disabled",
        storeId: storeId,
      })),
    [storeId]
  );

  // --- 1. FETCH STAFF FROM BACKEND ---
  // Kept as a callback because other handlers (after add/edit/disable) call it.
  // The effect below uses its OWN inlined copy so no setState is reachable
  // synchronously from the effect body — that is what the warning is about.
  const fetchStaff = useCallback(async () => {
    if (!token || !storeId) return;

    try {
      const response = await fetch(`${API}/staff?storeId=${storeId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to load staff");

      setStaff(formatStaff(data));
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, [storeId, token, formatStaff]);

  // Loads once the store is verified, and again when the store changes.
  // Everything that calls setState lives inside this effect's own async function
  // (after the first `await`), so React's "setState in effect body" check is satisfied.
  useEffect(() => {
    if (!token || !storeId) return undefined;
    let cancelled = false;

    const loadStaff = async () => {
      try {
        const response = await fetch(`${API}/staff?storeId=${storeId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) throw new Error(data.message || "Failed to load staff");

        setStaff(formatStaff(data));
        setError("");
      } catch (err) {
        if (!cancelled) {
          setStaff([]);
          setError(err.message);
        }
      } finally {
        if (!cancelled) setLoadedFor(storeId);
      }
    };

    loadStaff();

    return () => {
      cancelled = true;
    };
  }, [storeId, token, formatStaff]);

  // Hide the success message after a few seconds
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const closePopup = useCallback(() => setPopup(null), []);
  const closeConfirm = useCallback(() => setConfirm(null), []);

  const isMobileTaken = (mobile, staffId) =>
    staff.some((s) => s.mobile === mobile && s.id !== staffId);

  // --- 2. HANDLE ADD / EDIT STAFF ---
  // Errors are re-thrown (with the field name) so the popup can show them under the right field
  const handleSave = async (member) => {
    const targetStoreId = member.storeId || storeId; // the store chosen in the popup, or the current one
    if (!targetStoreId) throw new Error("No store is selected. Please refresh the page.");

    const payload = {
      storeId: targetStoreId,
      name: member.name,
      surname: member.surname,
      email: member.email,
      mobile: member.mobile,
      gender: member.gender,
      hasDisability: member.hasDisability,
      disabilityType: member.disabilityType,
      role: member.role,
      password: member.code,
    };

    const response = await fetch(member.id ? `${API}/staff/${member.id}` : `${API}/staff`, {
      method: member.id ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      const err = new Error(data.message || "Failed to save staff");
      err.field = data.field; // "email" or "mobile"
      throw err;
    }

    setToast(
      member.id ? `${fullName(member)}'s details were updated.` : `${fullName(member)} was added.`
    );
    closePopup();
    fetchStaff();
  };

  // --- 3. HANDLE DISABLE / ENABLE ---
  const handleConfirm = async () => {
    if (!confirm || !storeId) return;
    const { member, action } = confirm;
    const isActive = action === "enable";

    try {
      const response = await fetch(`${API}/staff/${member.id}/status`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isActive, storeId }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to update status");

      setToast(`${fullName(member)} was ${action}d successfully.`);
      closeConfirm();
      fetchStaff();
    } catch (err) {
      alert(err.message);
      closeConfirm();
    }
  };

  // --- 4. STATES BEFORE THE PAGE CAN SHOW DATA ---
  if (storeLoading || dataLoading) return <div style={{ padding: "50px" }}>Loading staff...</div>;

  const blockedMessage = !token
    ? "Please sign in again."
    : storeError
    ? storeError
    : hasNoStores || !storeId
    ? "You don't have a store yet."
    : "";

  if (blockedMessage) return <div style={{ padding: "50px" }}>{blockedMessage}</div>;

  return (
    <div className="so-layout">
      {/* =========================================
          SIDEBAR
          ========================================= */}
      <StoreOwnerSidebar />

      <main className="so-main">
        {/* Page header */}
        <header className="so-header">
          <h1 className="so-page-title">Staff</h1>

          <div className="so-header-actions">
            <StoreOwner_StoreSwitcher
              key={storeId}
              onChange={(store) => setSelectedStoreId(String(store.id))}
            />
            <button
              type="button"
              className="so-btn so-btn-primary"
              onClick={() => setPopup({ mode: "add" })}
            >
              Add staff
            </button>
            <StoreOwner_UserMenu />
          </div>
        </header>

        {error && (
          <div
            style={{
              color: "red",
              backgroundColor: "#ffebee",
              padding: "10px",
              borderRadius: "5px",
              marginBottom: "15px",
            }}
            role="alert"
          >
            {error}
          </div>
        )}

        {/* Store staff table */}
        <section className="so-card st-card">
          <div className="so-card-header">
            <h2 className="so-card-title">Store staff</h2>
          </div>

          <div className="so-table-wrapper">
            <table className="so-table st-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Mobile</th>
                  <th>Status</th>
                  <th><span className="st-visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {staff.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="st-empty" style={{ textAlign: "center", padding: "20px" }}>
                      No staff at this store yet. Use <strong>Add staff</strong> to add someone.
                    </td>
                  </tr>
                ) : (
                  staff.map((member) => {
                    const isActive = member.status === "Active";
                    return (
                      <tr key={member.id}>
                        <td>{fullName(member)}</td>
                        <td>{member.role}</td>
                        <td>{formatMobile(member.mobile)}</td>
                        <td>
                          <span className={`st-status ${isActive ? "st-status-active" : "st-status-disabled"}`}>
                            {member.status}
                          </span>
                        </td>
                        <td>
                          <div className="st-actions">
                            <button
                              type="button"
                              className="st-btn st-btn-edit"
                              onClick={() => setPopup({ mode: "edit", member })}
                            >
                              Edit
                            </button>
                            {isActive ? (
                              <button
                                type="button"
                                className="st-btn st-btn-disable"
                                onClick={() => setConfirm({ member, action: "disable" })}
                              >
                                Disable
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="st-btn st-btn-enable"
                                onClick={() => setConfirm({ member, action: "enable" })}
                              >
                                Enable
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* ADD / EDIT STAFF POPUP */}
      {popup && (
        <StoreOwner_AddStaff_popup
          stores={stores}
          defaultStoreId={String(storeId)}
          staffMember={popup.mode === "edit" ? popup.member : undefined}
          isMobileTaken={isMobileTaken}
          onSave={handleSave}
          onClose={closePopup}
        />
      )}

      {/* DISABLE / ENABLE CONFIRMATION */}
      {confirm?.action === "disable" && (
        <StoreOwner_ConfirmModal
          variant="danger"
          title="Disable staff member?"
          question={<>Are you sure you want to disable <strong>{fullName(confirm.member)}</strong>?</>}
          message="They won't be able to sign in until you enable them again. Their past sales and stock movements stay in your records."
          confirmLabel="Yes, disable"
          onConfirm={handleConfirm}
          onCancel={closeConfirm}
        />
      )}

      {confirm?.action === "enable" && (
        <StoreOwner_ConfirmModal
          variant="primary"
          title="Enable staff member?"
          question={<>Are you sure you want to enable <strong>{fullName(confirm.member)}</strong>?</>}
          message="They will be able to sign in again with their 6-digit user code."
          confirmLabel="Yes, enable"
          onConfirm={handleConfirm}
          onCancel={closeConfirm}
        />
      )}

      {/* Success message */}
      {toast && (
        <div className="st-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
};

export default StoreOwner_Staff;