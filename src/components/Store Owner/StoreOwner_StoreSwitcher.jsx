// src/components/Store Owner/StoreOwner_StoreSwitcher.jsx
// Header dropdown for switching between the store owner's tuckshops
import { useState } from "react";
import useDropdown from "../../hooks/useDropdown";
import "../../Style/Store Owner/StoreOwner_HeaderMenus.css";
import {
  STORES as DEFAULT_STORES,
  readSavedStoreId,
  readStoreLogo,
  saveStoreId,
} from "../../data/stores";

const StoreLogo = ({ store }) => {
  const logo = readStoreLogo(store.id);

  if (logo) {
    return <img className="so-store-logo" src={logo} alt={`${store.name} logo`} />;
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

const StoreOwner_StoreSwitcher = ({ stores = DEFAULT_STORES, onChange, readOnly = false }) => {
  const { ref, isOpen, toggle, close } = useDropdown();
  const [selectedId, setSelectedId] = useState(() => readSavedStoreId(stores));

  const selected = stores.find((store) => String(store.id) === selectedId) ?? stores[0];
  if (!selected) return null;

  const handleSelect = (store) => {
    setSelectedId(String(store.id));
    saveStoreId(String(store.id));
    close();
    onChange?.(store);
  };

  return (
    <div className="hm-dropdown" ref={ref}>
      {readOnly ? (
        <div
          className="so-store-selector so-store-selector-read-only"
          role="group"
          aria-label={`Store: ${selected.name}`}
        >
          <StoreLogo store={selected} />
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
            <StoreLogo store={selected} />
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
                    <StoreLogo store={store} />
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
