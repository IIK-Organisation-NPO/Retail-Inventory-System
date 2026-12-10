import { useEffect, useState } from "react";
import "../../Style/components/installApp.css";

let pendingInstallPrompt = null;
let appInstalled = false;

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

const isIOS = () =>
  /iPad|iPhone|iPod/.test(window.navigator.userAgent) ||
  (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);

const InstallAppButton = ({ placement = "floating" }) => {
  const [deferredPrompt, setDeferredPrompt] = useState(() => pendingInstallPrompt);
  const [installed, setInstalled] = useState(() => isStandalone() || appInstalled);
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      pendingInstallPrompt = event;
      setDeferredPrompt(event);
    };
    const handleAppInstalled = () => {
      appInstalled = true;
      pendingInstallPrompt = null;
      setInstalled(true);
      setDeferredPrompt(null);
      setShowInstructions(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleInstall = async () => {
    const installPrompt = deferredPrompt ?? pendingInstallPrompt;
    setShowInstructions(true);
    if (!installPrompt) {
      return;
    }

    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      appInstalled = true;
      setInstalled(true);
    }
    pendingInstallPrompt = null;
    setDeferredPrompt(null);
  };

  if (installed) return null;

  return (
    <div className={`install-app-control install-app-control--${placement}`}>
      {placement !== "floating" && showInstructions && (
        <div className="install-app-help">
          <p>
            <strong>Edge:</strong> open Settings and more, then choose Apps and Install this site as an app.
          </p>
          <p>
            <strong>Chrome:</strong> choose Install page as app from the browser menu. On iPhone or iPad, use Safari&apos;s Share menu, then Add to Home Screen.
          </p>
        </div>
      )}
      <button
        type="button"
        className={`install-app-button install-app-button--${placement}`}
        onClick={handleInstall}
        aria-haspopup={placement === "floating" && !isIOS() ? "dialog" : undefined}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M11 3h2v10l3.5-3.5 1.4 1.4-5.9 5.9-5.9-5.9 1.4-1.4L11 13V3Zm-6 16h14v2H5v-2Z" />
        </svg>
        <span>Install app</span>
      </button>

      {showInstructions && placement === "floating" && (
        <div
          className="install-app-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowInstructions(false);
          }}
        >
          <section
            className="install-app-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-app-title"
          >
            <button
              type="button"
              className="install-app-close"
              onClick={() => setShowInstructions(false)}
              aria-label="Close install instructions"
            >
              ×
            </button>
            <h2 id="install-app-title">Install SpazaNet</h2>
            {isIOS() ? (
              <p>
                Use Safari&apos;s <strong>Share</strong> menu, then choose <strong>Add to Home Screen</strong>.
              </p>
            ) : /Edg\//.test(window.navigator.userAgent) ? (
              <p>
                Open <strong>Settings and more</strong>, choose <strong>Apps</strong>, then{" "}
                <strong>Install this site as an app</strong>.
              </p>
            ) : (
              <p>
                Open the browser menu and choose <strong>Install page as app</strong>.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default InstallAppButton;
