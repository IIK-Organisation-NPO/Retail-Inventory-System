// src/components/Store Owner/StoreOwner_StoreSwitcher.jsx
import { useState, useEffect } from "react";
import useDropdown from "../../hooks/useDropdown";
import "../../Style/Store Owner/StoreOwner_HeaderMenus.css";

const API = "http://localhost:5000/api";

const getStoreInitials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

// Logo is ALWAYS read from the database. No localStorage fallback.
// The parent passes key={store.id}, so this component remounts on store change
// and imgError resets automatically — no effect needed.
const StoreLogo = ({ store }) => {
  const [imgError, setImgError] = useState(false);

  if (store.hasLogo && !imgError) {
    return (
      <img
        src={`${API}/stores/${store.id}/logo`}
        alt={`${store.name} logo`}
        className="so-store-logo"
        style={{ objectFit: "cover", borderRadius: "50%", width: "32px", height: "32px" }}
        onError={() => setImgError(true)}
      />
    );
  }

  return (
    <span
      className="so-store-logo so-store-logo-initials"
      role="img"
      aria-label={`${store.name} initials logo`}
    >
      {getStoreInitials(store.name)}
    </span>
  );
};

const StoreOwner_StoreSwitcher = ({ onChange, readOnly = false }) => {
  const { ref, isOpen, toggle, close } = useDropdown();

  const [stores, setStores] = useState([]);
  const [selectedId, setSelectedId] = useState(
    () => localStorage.getItem("activeStoreId") || ""
  );
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("token")));
  const [fetchError, setFetchError] = useState("");

  const token = localStorage.getItem("token");

  useEffect(() => {
    if (!token) return undefined;

    let cancelled = false;

    const fetchStores = async () => {
      try {
        const response = await fetch(`${API}/stores/my-stores`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json().catch(() => null);
        if (cancelled) return;

        if (!response.ok || !Array.isArray(data)) {
          setFetchError("Could not load your stores.");
          return;
        }

        const formattedStores = data.map((s) => ({
          id: String(s.StoreID),
          name: s.StoreName,
          hasLogo: !!s.LogoFileName,
          status: s.Status || "Pending",
        }));

        setStores(formattedStores);

        setSelectedId((currentId) => {
          const stillValid = formattedStores.some((s) => s.id === currentId);
          if (stillValid) return currentId;

          const fallbackId = formattedStores[0]?.id || "";
          if (fallbackId) localStorage.setItem("activeStoreId", fallbackId);
          return fallbackId;
        });
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to load stores", err);
          setFetchError("Could not load your stores.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchStores();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const selected = stores.find((store) => store.id === selectedId) || stores[0];

  const handleSelect = (store) => {
    setSelectedId(store.id);
    localStorage.setItem("activeStoreId", store.id);
    close();
    onChange?.(store);
    window.location.reload();
  };

  if (!token) return null;
  if (loading) return <div className="so-store-selector" style={{ opacity: 0.5 }}>Loading...</div>;
  if (fetchError) return <div className="so-store-selector" style={{ opacity: 0.5 }}>{fetchError}</div>;
  if (!selected) return <div className="so-store-selector" style={{ opacity: 0.5 }}>No Stores</div>;

  return (
    <div className="hm-dropdown" ref={ref}>
      {readOnly ? (
        <div className="so-store-selector so-store-selector-read-only" role="group" aria-label={`Store: ${selected.name}`}>
          <StoreLogo key={selected.id} store={selected} />
          <span className="so-store-name">{selected.name}</span>
        </div>
      ) : (
        <>
          <button type="button" className="so-store-selector" aria-haspopup="menu" aria-expanded={isOpen} onClick={toggle}>
            <StoreLogo key={selected.id} store={selected} />
            <span className="so-store-name">{selected.name}</span>
            <svg className={`hm-chevron${isOpen ? " open" : ""}`} width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
              <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {isOpen && (
            <div className="hm-menu hm-store-menu" role="menu" aria-label="Your stores">
              <p className="hm-menu-heading">Your stores</p>
              {stores.map((store) => {
                const isSelected = String(store.id) === String(selected.id);
                return (
                  <button
                    key={store.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    className="hm-store-option"
                    onClick={() => handleSelect(store)}
                  >
                    <StoreLogo key={store.id} store={store} />
                    <span className="hm-store-option-name">{store.name}</span>
                    {isSelected && (
                      <svg className="hm-check" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default StoreOwner_StoreSwitcher;