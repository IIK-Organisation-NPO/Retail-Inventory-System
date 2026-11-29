// src/pages/suppliers/SupplierSettings.jsx
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import SupplierSidebar from "../../components/Supplier/SupplierSidebar";
import SupplierUserMenu from "../../components/Supplier/SupplierUserMenu";
import "../../Style/components/Supplier/SupplierDashboard.css";
import "../../Style/components/Supplier/SupplierSettings.css";

const SupplierSettings = () => {
  // State for dynamic data
  const [preferences, setPreferences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  // --- 1. FETCH SAVED PREFERENCES ON LOAD ---
  useEffect(() => {
    const fetchPreferences = async () => {
      try {
        const token = localStorage.getItem("token");
        const response = await fetch("http://localhost:5000/api/supplier/settings", {
          headers: { Authorization: `Bearer ${token}` }
        });
        
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Failed to load settings.");
        
        setPreferences(data.preferences);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchPreferences();
  }, []);

  // --- 2. TOGGLE LOCAL STATE ---
  const togglePreference = (eventName, channel) => {
    setPreferences((current) => current.map((preference) => (
      preference.event === eventName
        ? { ...preference, [channel]: !preference[channel] }
        : preference
    )));
    setFeedback(""); // Clear success message when they make a change
  };

  // --- 3. SAVE TO BACKEND ---
  const handleSave = async () => {
    setIsSaving(true);
    setFeedback("");
    setError("");

    try {
      const token = localStorage.getItem("token");
      const response = await fetch("http://localhost:5000/api/supplier/settings", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ preferences })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to save preferences.");

      setFeedback("Your preferences have been saved.");
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="supplier-dashboard-layout">
      <SupplierSidebar />

      <main className="supplier-dashboard-main supplier-settings-main">
        <header className="supplier-dashboard-header">
          <h1>Settings</h1>
          <div className="supplier-dashboard-account">
            <Link
              to="/supplier/company-profile"
              className="supplier-company-pill"
              aria-label="Company profile"
            >
              <span className="supplier-company-initials" aria-hidden="true">
                {localStorage.getItem("companyName")?.[0] || "S"}
              </span>
              <span>{localStorage.getItem("companyName") || "Supplier"}</span>
            </Link>
            <SupplierUserMenu />
          </div>
        </header>

        <section className="supplier-settings-card">
          <h2>Notification preferences</h2>
          <p>Choose how you hear about each event.</p>
          
          {/* Loading State */}
          {loading && <p style={{ padding: "20px" }}>Loading your settings...</p>}
          
          {/* Error State */}
          {error && <p style={{ padding: "20px", color: "red" }}>{error}</p>}

          {/* Data Table */}
          {!loading && !error && (
            <>
              <div className="supplier-settings-table-scroll">
                <table className="supplier-settings-table">
                  <thead>
                    <tr>
                      <th scope="col">Event</th>
                      <th scope="col">In the app</th>
                      <th scope="col">By email</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preferences.map((preference) => (
                      <tr key={preference.event}>
                        <td>{preference.event}</td>
                        <td>
                          <button
                            type="button"
                            className={`supplier-settings-toggle${preference.inApp ? " on" : ""}`}
                            aria-label={`${preference.event} in the app: ${preference.inApp ? "On" : "Off"}`}
                            aria-pressed={preference.inApp}
                            onClick={() => togglePreference(preference.event, "inApp")}
                          >
                            {preference.inApp ? "On" : "Off"}
                          </button>
                        </td>
                        <td>
                          {preference.email === null ? (
                            <span className="supplier-settings-unavailable">Not available</span>
                          ) : (
                            <button
                              type="button"
                              className={`supplier-settings-toggle${preference.email ? " on" : ""}`}
                              aria-label={`${preference.event} by email: ${preference.email ? "On" : "Off"}`}
                              aria-pressed={preference.email}
                              onClick={() => togglePreference(preference.event, "email")}
                            >
                              {preference.email ? "On" : "Off"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="supplier-settings-actions">
                <button
                  type="button"
                  className="supplier-settings-save"
                  onClick={handleSave}
                  disabled={isSaving}
                >
                  {isSaving ? "Saving..." : "Save preferences"}
                </button>
                {feedback && <p role="status" style={{ color: "green", marginTop: "10px" }}>{feedback}</p>}
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
};

export default SupplierSettings;