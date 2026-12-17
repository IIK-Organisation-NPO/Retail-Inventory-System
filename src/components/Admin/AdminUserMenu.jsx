import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "../../Style/Admin/AdminUserMenu.css";

// Change this if your project keeps the API address in an env variable or helper file
const API_BASE = "http://localhost:5000/api";

// After the admin saves their profile, AdminProfile.jsx can call:
//   window.dispatchEvent(new Event("admin-profile-updated"));
const PROFILE_UPDATED_EVENT = "admin-profile-updated";

// The profile response may be { ...fields } or wrapped in profile / admin / user / data,
// and the column names may start with a capital letter. This reads all of those.
const readProfile = (payload) => {
  const source = payload?.profile || payload?.admin || payload?.user || payload?.data || payload || {};
  return {
    name: source.name ?? source.Name ?? source.firstName ?? "",
    surname: source.surname ?? source.Surname ?? source.lastName ?? "",
    email: source.email ?? source.Email ?? "",
  };
};

const getInitials = (name, surname) => {
  const first = (name || "").trim().charAt(0);
  const last = (surname || "").trim().charAt(0);
  return (first + last).toUpperCase() || "A";
};

const AdminUserMenu = () => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);

  // Start with whatever login saved, then replace it with the real profile from the backend
  const [profile, setProfile] = useState({
    name: localStorage.getItem("userName") || "",
    surname: localStorage.getItem("userSurname") || "",
    email: "",
  });

  // Load the signed-in admin's real details
  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      const token = localStorage.getItem("token");
      if (!token) return;

      try {
        const res = await fetch(`${API_BASE}/admin/profile`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok) return; // keep what we already show
        const data = readProfile(await res.json());
        if (cancelled) return;

        setProfile(data);
        // Keep the saved name in step so other pages show the same one
        if (data.name) localStorage.setItem("userName", data.name);
        if (data.surname) localStorage.setItem("userSurname", data.surname);
      } catch {
        // Network problem: keep what we already show
      }
    };

    loadProfile();
    window.addEventListener(PROFILE_UPDATED_EVENT, loadProfile);

    return () => {
      cancelled = true;
      window.removeEventListener(PROFILE_UPDATED_EVENT, loadProfile);
    };
  }, []);

  // Close the menu on outside click or Escape
  useEffect(() => {
    if (!isOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!menuRef.current?.contains(event.target)) setIsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  const closeMenu = () => setIsOpen(false);

  const handleSignOut = () => {
    closeMenu();

    // Clear all saved login data so the admin is really signed out
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("userName");
    localStorage.removeItem("userSurname");
    localStorage.removeItem("activeStoreId");

    navigate("/login");
  };

  const fullName = `${profile.name} ${profile.surname}`.trim() || "Administrator";
  const initials = getInitials(profile.name, profile.surname);

  return (
    <div className="admin-user-menu" ref={menuRef}>
      <button
        ref={triggerRef}
        type="button"
        className="admin-user-menu-trigger"
        aria-label={`Administrator menu for ${fullName}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        {initials}
      </button>

      {isOpen && (
        <div className="admin-user-menu-panel" role="menu" aria-label="Administrator menu">
          <div className="admin-user-menu-identity">
            <strong>{fullName}</strong>
            <span>{profile.email || "Administrator"}</span>
          </div>
          <Link className="admin-user-menu-item" role="menuitem" to="/admin/profile" onClick={closeMenu}>
            <strong>Profile</strong>
            <span>Your details and password</span>
          </Link>
          <Link className="admin-user-menu-item" role="menuitem" to="/admin/settings" onClick={closeMenu}>
            <strong>Settings</strong>
            <span>Notification preferences</span>
          </Link>
          <button
            type="button"
            className="admin-user-menu-item admin-user-menu-signout"
            role="menuitem"
            onClick={handleSignOut}
          >
            <strong>Sign out</strong>
          </button>
        </div>
      )}
    </div>
  );
};

export default AdminUserMenu;