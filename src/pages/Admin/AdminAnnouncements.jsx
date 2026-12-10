// src/pages/Admin/AdminAnnouncements.jsx
import { useEffect, useState } from "react";
import AdminSidebar from "../../components/Admin/AdminSidebar";
import AdminUserMenu from "../../components/Admin/AdminUserMenu";
import { useConfirmation, useConfirmedClose } from "../../components/common/ConfirmationContext";
import "../../Style/Admin/AdminAnnouncements.css";

const API_URL = "http://localhost:5000/api";

const AUDIENCES = ["All users", "Store owners", "Store staff", "Suppliers"];

// Same limits as the backend (the saved title also carries a short prefix)
const TITLE_MAX = 128;
const MESSAGE_MAX = 1000;

const CHANNELS_ERROR = "Choose at least one: show in the app or send by email.";

const EMPTY_FORM = {
  title: "",
  message: "",
  audience: "All users",
  showInApp: true,
  sendEmail: false,
};

const fieldErrorStyle = { color: "#c62828", margin: "4px 0 0", fontSize: "0.85rem" };

const formatSentTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
};

const request = async (path, options = {}) => {
  const token = localStorage.getItem("token");
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "Something went wrong.");
    error.fieldErrors = data.errors || {};
    throw error;
  }
  return data;
};

const fetchAnnouncements = async () => {
  const data = await request("/admin/announcements");
  return data.announcements || [];
};

const people = (count) => (count === 1 ? "1 user" : `${count} users`);

// The message shown after sending, depending on how it was sent
const sentMessage = (data) => {
  const recipients = Number(data.recipients) || 0;
  const emails = Number(data.emailsQueued) || 0;

  if (!data.inApp) {
    return `Announcement emailed to ${emails} of ${people(recipients)} (verified email addresses only).`;
  }
  if (emails > 0) {
    return `Announcement sent to ${people(recipients)}. Emails are being sent to ${emails} of them (verified email addresses only).`;
  }
  return `Announcement sent to ${people(recipients)}.`;
};

const AdminAnnouncements = () => {
  // CHANGED: adopt the confirmation hook from origin/kgotso, used only
  // for the "send announcement?" dialog.
  const confirm = useConfirmation();
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState("");

  // First load. State is only set after the request finishes.
  useEffect(() => {
    let cancelled = false;

    fetchAnnouncements()
      .then((list) => {
        if (!cancelled) setAnnouncements(list);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message || "Could not load announcements.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const openModal = () => {
    setForm(EMPTY_FORM);
    setErrors({});
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setErrors({});
  };

  // CHANGED: requestClose asks before discarding a draft (from origin/kgotso).
  // It wraps closeModal, so the modal stays open until the user confirms.
  const requestClose = useConfirmedClose(closeModal, {
    title: "Discard announcement?",
    question: "Are you sure you want to discard this announcement draft?",
  });

  const validate = () => {
    const found = {};
    if (!form.title.trim()) found.title = "Enter a title.";
    else if (form.title.trim().length > TITLE_MAX) found.title = `The title can be at most ${TITLE_MAX} characters.`;

    if (!form.message.trim()) found.message = "Enter a message.";
    else if (form.message.trim().length > MESSAGE_MAX) found.message = `The message can be at most ${MESSAGE_MAX} characters.`;

    if (!AUDIENCES.includes(form.audience)) found.audience = "Choose who should receive this announcement.";

    if (!form.showInApp && !form.sendEmail) found.channels = CHANNELS_ERROR;
    return found;
  };

  const sendAnnouncement = async (event) => {
    event.preventDefault();

    const found = validate();
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }

    // CHANGED: confirm before hitting the API (from origin/kgotso).
    const confirmed = await confirm({
      variant: "primary",
      title: "Send announcement?",
      question: `Are you sure you want to send "${form.title.trim()}" to ${form.audience.toLowerCase()}?`,
      confirmLabel: "Send announcement",
    });
    if (!confirmed) return;

    try {
      setSending(true);
      setFeedback("");
      const data = await request("/admin/announcements", {
        method: "POST",
        body: JSON.stringify({
          title: form.title.trim(),
          message: form.message.trim(),
          audience: form.audience,
          showInApp: form.showInApp,
          sendEmail: form.sendEmail,
        }),
      });

      closeModal();
      setFeedback(sentMessage(data));

      // Refresh the list after sending.
      try {
        const list = await fetchAnnouncements();
        setAnnouncements(list);
        setLoadError("");
      } catch (reloadErr) {
        setLoadError(reloadErr.message || "Could not load announcements.");
      }
    } catch (err) {
      const fieldErrors = err.fieldErrors || {};
      setErrors(
        Object.keys(fieldErrors).length > 0
          ? fieldErrors
          : { form: err.message || "Could not send the announcement." }
      );
    } finally {
      setSending(false);
    }
  };

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "", form: "" }));
  };

  // The two checkboxes share one error, so changing either clears it
  const toggleChannel = (field, checked) => {
    setForm((current) => ({ ...current, [field]: checked }));
    setErrors((current) => ({ ...current, channels: "", form: "" }));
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

        <section className="admin-announcements-card">
          <h2>Sent announcements</h2>
          {loadError && (
            <p role="alert" style={{ color: "#c62828", margin: "8px 0" }}>{loadError}</p>
          )}
          <div className="admin-announcements-table-scroll">
            <table className="admin-announcements-table">
              <thead>
                <tr>
                  <th scope="col">Message</th>
                  <th scope="col">Audience</th>
                  <th scope="col">Sent</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan="3">Loading announcements...</td>
                  </tr>
                )}
                {!loading && announcements.map((announcement) => (
                  <tr key={announcement.id}>
                    <td>
                      <strong>{announcement.title}</strong>{" "}
                      {announcement.message}
                      {announcement.emailOnly && (
                        <span style={{ color: "#666" }}> (email only)</span>
                      )}
                    </td>
                    <td>{announcement.audience}</td>
                    <td>{formatSentTime(announcement.sentAt)}</td>
                  </tr>
                ))}
                {!loading && !loadError && announcements.length === 0 && (
                  <tr>
                    <td colSpan="3">No announcements have been sent yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="admin-announcements-note">
            Announcements appear in users’ Notifications and Alerts.
          </p>
        </section>
      </main>

      {isModalOpen && (
        <div
          className="admin-announcements-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) requestClose();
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
                onClick={requestClose}
              >
                ×
              </button>
            </header>

            <label className="admin-announcements-field">
              <span>Title</span>
              <input
                value={form.title}
                onChange={(event) => updateForm("title", event.target.value)}
              />
              {errors.title && <p role="alert" style={fieldErrorStyle}>{errors.title}</p>}
            </label>

            <label className="admin-announcements-field">
              <span>Message</span>
              <textarea
                value={form.message}
                onChange={(event) => updateForm("message", event.target.value)}
              />
              {errors.message && <p role="alert" style={fieldErrorStyle}>{errors.message}</p>}
            </label>

            <label className="admin-announcements-field">
              <span>Send to</span>
              <select
                value={form.audience}
                onChange={(event) => updateForm("audience", event.target.value)}
              >
                {AUDIENCES.map((audience) => <option key={audience}>{audience}</option>)}
              </select>
              {errors.audience && <p role="alert" style={fieldErrorStyle}>{errors.audience}</p>}
            </label>

            <div className="admin-announcements-channels">
              <label className="admin-announcements-checkbox">
                <input
                  type="checkbox"
                  checked={form.showInApp}
                  onChange={(event) => toggleChannel("showInApp", event.target.checked)}
                />
                <span>Show in the app</span>
              </label>

              <label className="admin-announcements-checkbox">
                <input
                  type="checkbox"
                  checked={form.sendEmail}
                  onChange={(event) => toggleChannel("sendEmail", event.target.checked)}
                />
                <span>Also send by email</span>
              </label>

              {errors.channels && <p role="alert" style={fieldErrorStyle}>{errors.channels}</p>}
            </div>

            {errors.form && <p role="alert" style={fieldErrorStyle}>{errors.form}</p>}

            <div className="admin-announcements-modal-actions">
              <button type="submit" className="admin-announcements-send" disabled={sending}>
                {sending ? "Sending..." : "Send announcement"}
              </button>
              <button type="button" className="admin-announcements-cancel" onClick={requestClose} disabled={sending}>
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