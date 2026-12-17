// src/pages/Store Owner/StoreOwner_Settings.jsx
import { useEffect, useState } from "react";
import "../../Style/Store Owner/StoreOwnerInventory.css";
import "../../Style/Store Owner/StoreOwner_Settings.css";
import StoreOwnerSidebar from "../../components/Store Owner/StoreOwnerSidebar";
import StoreOwner_StoreSwitcher from "../../components/Store Owner/StoreOwner_StoreSwitcher";
import StoreOwner_UserMenu from "../../components/Store Owner/StoreOwner_UserMenu";
import { useConfirmation } from "../../components/common/ConfirmationContext";

// Change this if your project keeps the API address in an env variable or helper file
const API_BASE = "http://localhost:5000/api";

const UNREACHABLE_MESSAGE =
  "Could not reach the server. Check that the backend is running on port 5000.";

// Events and the channels each one supports. A channel set to null is "Not available".
// An event the server marks as locked is always sent, so it shows "Always on".
const EVENTS = [
  { id: "lowStock", label: "Low stock" },
  { id: "supplierQuote", label: "New supplier quote" },
  { id: "procurementUpdates", label: "Procurement request updates" },
  { id: "announcements", label: "System announcements" },
];

const CHANNELS = [
  { id: "app", label: "In the app" },
  { id: "email", label: "By email" },
];

// Used as a fallback for anything the server does not send
const DEFAULT_PREFERENCES = {
  lowStock: { app: true, email: true },
  supplierQuote: { app: true, email: false },
  procurementUpdates: { app: true, email: true, locked: true },
  announcements: { app: true, email: null },
};

const TOAST_MS = 3000;

// Reads the response as JSON, or returns null if the server sent something else (like an HTML error page)
const readJson = async (response) => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

// Makes sure every event has both channels, whatever the server sent
const withDefaults = (data) => {
  const merged = {};
  EVENTS.forEach((event) => {
    merged[event.id] = {
      ...DEFAULT_PREFERENCES[event.id],
      ...(data?.[event.id] || {}),
    };
  });
  return merged;
};

const samePreferences = (a, b) =>
  EVENTS.every((event) => CHANNELS.every((channel) => a[event.id]?.[channel.id] === b[event.id]?.[channel.id]));

// On / Off pill switch
const Toggle = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    className={`ns-toggle${checked ? " on" : ""}`}
    onClick={() => onChange(!checked)}
  >
    {checked ? "On" : "Off"}
  </button>
);

const StoreOwner_Settings = () => {
  const confirm = useConfirmation();
  const [saved, setSaved] = useState(DEFAULT_PREFERENCES);
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [toast, setToast] = useState("");

  // Network state
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const token = localStorage.getItem("token");

  // --- 1. FETCH SETTINGS FROM BACKEND ---
  useEffect(() => {
    let cancelled = false;

    const fetchSettings = async () => {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`${API_BASE}/settings`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const data = await readJson(response);
        if (cancelled) return;

        if (response.ok && data) {
          const loaded = withDefaults(data);
          setSaved(loaded);
          setPreferences(loaded);
        } else {
          setError(
            data?.message ||
              `Could not load your preferences (server status ${response.status}). Restart the backend and try again.`
          );
        }
      } catch {
        if (!cancelled) setError(UNREACHABLE_MESSAGE);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchSettings();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const isDirty = !samePreferences(preferences, saved);

  // Hide the success message after a few seconds
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const setPreference = (eventId, channelId, value) => {
    setPreferences((current) => ({
      ...current,
      [eventId]: { ...current[eventId], [channelId]: value },
    }));
  };

  // --- 2. SAVE SETTINGS TO BACKEND ---
  const handleSave = async () => {
    // CHANGED: confirm before saving (from origin/kgotso).
    const confirmed = await confirm({
      variant: "primary",
      title: "Save notification preferences?",
      question: "Are you sure you want to save these notification preferences?",
      confirmLabel: "Save preferences",
    });
    if (!confirmed) return;

    setSaving(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE}/settings`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(preferences),
      });

      const data = await readJson(response);
      if (!response.ok || !data) {
        throw new Error(
          data?.message || `Failed to save preferences (server status ${response.status}).`
        );
      }

      const result = withDefaults(data);
      setSaved(result);
      setPreferences(result);
      setToast("Your notification preferences were saved.");
    } catch (err) {
      setError(err instanceof TypeError ? UNREACHABLE_MESSAGE : err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="so-layout">
        <StoreOwnerSidebar />
        <main className="so-main" style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh" }}>
          <p>Loading settings...</p>
        </main>
      </div>
    );
  }

  return (
    <div className="so-layout">
      {/* =========================================
          SIDEBAR
          ========================================= */}
      <StoreOwnerSidebar />

      <main className="so-main">
        <header className="so-header">
          <h1 className="so-page-title">Settings</h1>

          <div className="so-header-actions">
            <StoreOwner_StoreSwitcher />
            <StoreOwner_UserMenu />
          </div>
        </header>

        <section className="ns-card" aria-labelledby="ns-title">
          <h2 id="ns-title" className="ns-title">Notification preferences</h2>
          <p className="ns-subtitle">Choose how you hear about each event.</p>

          {error && (
            <div
              role="alert"
              style={{ color: "red", backgroundColor: "#ffebee", padding: "10px", borderRadius: "5px", marginBottom: "15px", fontSize: "14px" }}
            >
              {error}
            </div>
          )}

          <div className="ns-table-wrapper">
            <table className="ns-table">
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  {CHANNELS.map((channel) => (
                    <th key={channel.id} scope="col">{channel.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {EVENTS.map((event) => {
                  const locked = !!preferences[event.id]?.locked;
                  return (
                    <tr key={event.id}>
                      <th scope="row">{event.label}</th>
                      {CHANNELS.map((channel) => {
                        const value = preferences[event.id]?.[channel.id];
                        return (
                          <td key={channel.id}>
                            {locked ? (
                              <span
                                className="ns-unavailable"
                                style={{ color: "inherit", fontWeight: 600 }}
                              >
                                Always on
                              </span>
                            ) : value === null ? (
                              <span className="ns-unavailable">Not available</span>
                            ) : (
                              <Toggle
                                checked={!!value}
                                label={`${event.label} ${channel.label.toLowerCase()}`}
                                onChange={(next) => setPreference(event.id, channel.id, next)}
                              />
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="ns-subtitle">
            Emails are sent to the email address on your profile, and only once that email is verified.
            Procurement request updates are always sent, in the app and by email, so you never miss an order.
          </p>

          <button
            type="button"
            className="ns-save"
            onClick={handleSave}
            disabled={!isDirty || saving}
          >
            {saving ? "Saving..." : "Save preferences"}
          </button>
        </section>
      </main>

      {toast && (
        <div className="ns-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
};

export default StoreOwner_Settings;