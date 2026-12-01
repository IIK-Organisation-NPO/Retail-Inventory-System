// src/components/Store Owner/StoreOwner_StoreSwitcher.jsx
// Header dropdown for switching between the store owner's tuckshops
import { useState, useEffect } from "react";
import useDropdown from "../../hooks/useDropdown";
import "../../Style/Store Owner/StoreOwner_HeaderMenus.css";
import {
  readStoreLogo,
  saveStoreId,
} from "../../data/stores";

const StoreLogo = ({ store }) => {
  const [imgError, setImgError] = useState(false);
  const logo = readStoreLogo(store.id);
  const logoUrl = logo || (store.hasLogo
    ? `http://localhost:5000/api/stores/${store.id}/logo`
    : "");

  if (logoUrl && !imgError) {
    return (
      <img
        className="so-store-logo"
        src={logoUrl}
        alt={`${store.name} logo`}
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
      {store.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase()}
    </span>
  );
};

const StoreOwner_StoreSwitcher = ({ onChange, readOnly = false }) => {
  const { ref, isOpen, toggle, close } = useDropdown();
  const token = localStorage.getItem("token");
  
  // State
  const [stores, setStores] = useState([]);
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem("activeStoreId") || "");
  const [loading, setLoading] = useState(Boolean(token));
  const [loadError, setLoadError] = useState(token ? "" : "Please log in again.");

  // --- 1. FETCH STORES FROM BACKEND ---
  useEffect(() => {
    let cancelled = false;
    const fetchStores = async () => {
      try {
        const response = await fetch("http://localhost:5000/api/stores/my-stores", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.message || "Failed to load stores.");
        }
        if (!Array.isArray(data)) throw new Error("The stores response was invalid.");

        const formattedStores = data.map((store) => ({
          id: String(store.StoreID),
          name: store.StoreName,
          hasLogo: Boolean(store.LogoFileName),
        }));
        if (cancelled) return;

        setStores(formattedStores);
        const savedId = localStorage.getItem("activeStoreId");
        const chosenId = formattedStores.some((store) => store.id === savedId)
          ? savedId
          : formattedStores[0]?.id || "";
        setSelectedId(chosenId);
        if (chosenId) {
          localStorage.setItem("activeStoreId", chosenId);
          saveStoreId(chosenId);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err.message || "Failed to load stores.");
          console.error("Failed to load stores:", err);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    if (token) fetchStores();

    return () => {
      cancelled = true;
    };
  }, [token]);

  // Find the full store object for the currently selected ID
  const selected = stores.find((store) => store.id === selectedId) || stores[0];

  const handleSelect = (store) => {
    setSelectedId(store.id);
    localStorage.setItem("activeStoreId", store.id);
    saveStoreId(store.id);
    close();
    
    // Notify parent (if it passed an onChange handler)
    onChange?.(store);
    
    // Reload the page so all components fetch data for the new store
    window.location.reload(); 
  };

  // Show nothing while loading or if the user has 0 stores
  if (loading) return <div className="so-store-selector" style={{ opacity: 0.5 }}>Loading...</div>;
  if (!selected) {
    return (
      <div className="so-store-selector" style={{ opacity: 0.5 }} role="status">
        {loadError || "No stores"}
      </div>
    );
  }

  return (
    <div className="hm-dropdown" ref={ref}>
      {readOnly ? (
        <div
          className="so-store-selector so-store-selector-read-only"
          role="group"
          aria-label={`Store: ${selected.name}`}
        >
          <StoreLogo key={selected.id} store={selected} />
          <span className="so-store-name">{selected.name}</span>
        </div>
      ) : (
        <>
          <button
            type="button"
            className="so-store-selector"
            aria-haspopup="menu"
            aria-expanded={isOpen}
            onClick={toggle}
          >
            <StoreLogo key={selected.id} store={selected} />
            <span className="so-store-name">{selected.name}</span>
            <svg
              className={`hm-chevron${isOpen ? " open" : ""}`}
              width="10"
              height="6"
              viewBox="0 0 10 6"
              aria-hidden="true"
            >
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