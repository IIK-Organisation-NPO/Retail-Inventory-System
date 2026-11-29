import { useEffect, useState } from "react";
import AdminSidebar from "../../components/Admin/AdminSidebar";
import AdminUserMenu from "../../components/Admin/AdminUserMenu";
import "../../Style/Admin/AdminAnnouncements.css";

const AUDIENCES = ["All users", "Store owners", "Store staff", "Suppliers"];

const EMPTY_FORM = {
  title: "",
  message: "",
  audience: "All users",
  showInApp: true,
  sendByEmail: false,
};

const AdminAnnouncements = () => {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({ title: "", message: "" });
  const [feedback, setFeedback] = useState("");
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fetchAnnouncements = async () => {
      try {
        const token = localStorage.getItem("token");
        const response = await fetch("http://localhost:5000/api/admin/announcements", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Failed to load announcements.");
        if (!Array.isArray(data)) throw new Error("The announcements response was invalid.");
        if (!cancelled) {
          setAnnouncements(data);
          setError("");
        }
      } catch (err) {
        if (!cancelled) setError(err.message || "Failed to load announcements.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchAnnouncements();
    return () => {
      cancelled = true;
    };
  }, []);

  const openModal = () => {
    setForm(EMPTY_FORM);
    setFormError("");
    setFieldErrors({ title: "", message: "" });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (isSending) return;
    setIsModalOpen(false);
    setFormError("");
    setFieldErrors({ title: "", message: "" });
  };

  const sendAnnouncement = async (event) => {
    event.preventDefault();
    const errors = {
      title: form.title.trim() ? "" : "Title is required.",
      message: form.message.trim() ? "" : "Message is required.",
    };
    setFieldErrors(errors);
    if (errors.title || errors.message) {
      setFormError("");
      return;
    }
    if (!form.showInApp && !form.sendByEmail) {
      setFormError("Choose at least one delivery method.");
      return;
    }

    setIsSending(true);
    setFormError("");

    try {
      const token = localStorage.getItem("token");
      const response = await fetch("http://localhost:5000/api/admin/announcements", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...form,
          title: form.title.trim(),
          message: form.message.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Failed to send announcement.");

      setFeedback(result.message || "Announcement sent successfully.");
      setIsModalOpen(false);
      setForm(EMPTY_FORM);

      try {
        const listResponse = await fetch("http://localhost:5000/api/admin/announcements", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const listData = await listResponse.json();
        if (!listResponse.ok) throw new Error(listData.message || "Failed to refresh announcement history.");
        if (!Array.isArray(listData)) throw new Error("The announcements response was invalid.");
        setAnnouncements(listData);
        setError("");
      } catch (refreshError) {
        setError(`Announcement was sent, but history could not be refreshed: ${refreshError.message}`);
      }
    } catch (err) {
      setFormError(err.message || "Failed to send announcement.");
    } finally {
      setIsSending(false);
    }
  };

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFormError("");
    if ((field === "title" || field === "message") && value.trim()) {
      setFieldErrors((current) => ({ ...current, [field]: "" }));
    }
  };

  return (
    <div className="admin-announcements-layout">
      <AdminSidebar />

      <main className="admin-announcements-main">
        <header className="admin-announcements-header">
          <h1>Announcements</h1>
          <div className="admin-announcements-header-actions">
            <button type="button" className="admin-announcements-new" onClick={openModal}>
              New announcement
            </button>
            <AdminUserMenu />
          </div>
        </header>

        {feedback && (
          <p className="admin-announcements-feedback" role="status">{feedback}</p>
        )}
        {error && (
          <p className="admin-announcements-error" role="alert">{error}</p>
        )}

        <section className="admin-announcements-card">
          <h2>Sent announcements</h2>
          <div className="admin-announcements-table-scroll">
            {loading ? (
              <p style={{ padding: 20 }}>Loading announcements...</p>
            ) : (
            <table className="admin-announcements-table">
              <thead>
                <tr>
                  <th scope="col">Message</th>
                  <th scope="col">Audience</th>
                  <th scope="col">Sent</th>
                </tr>
              </thead>
              <tbody>
                {announcements.map((announcement) => (
                  <tr key={announcement.id}>
                    <td>
                      <strong>{announcement.title}</strong>{" "}
                      {announcement.message}
                    </td>
                    <td>{announcement.audience}</td>
                    <td>{announcement.sent}</td>
                  </tr>
                ))}
                {announcements.length === 0 && (
                  <tr>
                    <td colSpan="3" style={{ textAlign: "center", padding: 20 }}>
                      No announcements sent yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            )}
          </div>
          <p className="admin-announcements-note">
            In-app announcements appear in users’ Notifications and Alerts.
          </p>
        </section>
      </main>

      {isModalOpen && (
        <div
          className="admin-announcements-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <form
            className="admin-announcements-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-announcements-modal-title"
            onSubmit={sendAnnouncement}
            noValidate
          >
            <header className="admin-announcements-modal-header">
              <h2 id="admin-announcements-modal-title">New announcement</h2>
              <button
                type="button"
                className="admin-announcements-close"
                aria-label="Close"
                onClick={closeModal}
              >
                ×
              </button>
            </header>

            <label className="admin-announcements-field">
              <span>Title</span>
              <input
                required
                maxLength={100}
                value={form.title}
                onChange={(event) => updateForm("title", event.target.value)}
                disabled={isSending}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? "announcement-title-error" : undefined}
              />
              {fieldErrors.title && (
                <span id="announcement-title-error" className="admin-announcements-field-error" role="alert">
                  {fieldErrors.title}
                </span>
              )}
            </label>

            <label className="admin-announcements-field">
              <span>Message</span>
              <textarea
                required
                maxLength={255}
                value={form.message}
                onChange={(event) => updateForm("message", event.target.value)}
                disabled={isSending}
                aria-invalid={Boolean(fieldErrors.message)}
                aria-describedby={fieldErrors.message ? "announcement-message-error" : undefined}
              />
              {fieldErrors.message && (
                <span id="announcement-message-error" className="admin-announcements-field-error" role="alert">
                  {fieldErrors.message}
                </span>
              )}
            </label>

            <label className="admin-announcements-field">
              <span>Send to</span>
              <select
                value={form.audience}
                onChange={(event) => updateForm("audience", event.target.value)}
                disabled={isSending}
              >
                {AUDIENCES.map((audience) => <option key={audience}>{audience}</option>)}
              </select>
            </label>

            <label className="admin-announcements-checkbox">
              <input
                type="checkbox"
                checked={form.showInApp}
                onChange={(event) => updateForm("showInApp", event.target.checked)}
                disabled={isSending}
              />
              <span>Show in the app</span>
            </label>

            <label className="admin-announcements-checkbox">
              <input
                type="checkbox"
                checked={form.sendByEmail}
                onChange={(event) => updateForm("sendByEmail", event.target.checked)}
                disabled={isSending}
              />
              <span>Also send by email</span>
            </label>

            {formError && <p className="admin-announcements-error" role="alert">{formError}</p>}

            <div className="admin-announcements-modal-actions">
              <button type="submit" className="admin-announcements-send" disabled={isSending}>
                {isSending ? "Sending..." : "Send announcement"}
              </button>
              <button type="button" className="admin-announcements-cancel" onClick={closeModal} disabled={isSending}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AdminAnnouncements;