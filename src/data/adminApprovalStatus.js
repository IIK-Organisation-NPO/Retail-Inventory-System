const PENDING_STATUS = "Pending approval";
const CHANGE_EVENT = "spazanet:admin-approval-status-change";
const DEFAULT_PENDING_COUNTS = { stores: 0, suppliers: 0 };
const statusOverrides = {
  stores: new Map(),
  suppliers: new Map(),
};

const isPending = (status) => status === PENDING_STATUS;

export const applyAdminApprovalStatusOverrides = (type, items) =>
  items.map((item) => {
    const saved = statusOverrides[type].get(item.id);
    return saved ? { ...item, status: saved.status } : item;
  });

export const updateAdminApprovalStatus = (type, item, status) => {
  const saved = statusOverrides[type].get(item.id);
  statusOverrides[type].set(item.id, {
    status,
    initialStatus: saved?.initialStatus ?? item.status,
  });

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
};

export const getAdminApprovalCounts = () => {
  const counts = { ...DEFAULT_PENDING_COUNTS };

  Object.entries(statusOverrides).forEach(([type, overrides]) => {
    overrides.forEach(({ status, initialStatus }) => {
      counts[type] += Number(isPending(status)) - Number(isPending(initialStatus));
    });
  });

  return counts;
};

export const subscribeToAdminApprovalChanges = (onChange) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
};
