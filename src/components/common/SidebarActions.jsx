import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { useConfirmation } from "./ConfirmationContext";
import InstallAppButton from "./InstallAppButton";
import SupportFeedbackModal from "./SupportFeedbackModal";
import { clearSession } from "../../data/session";
import "../../Style/components/sidebarActions.css";

const SidebarActions = ({ signInPath, extraKeys = [] }) => {
  const confirm = useConfirmation();
  const navigate = useNavigate();
  const [supportOpen, setSupportOpen] = useState(false);

  const handleSignOut = async () => {
    const confirmed = await confirm({
      variant: "danger",
      title: "Sign out",
      question: "Are you sure you want to sign out?",
      confirmLabel: "Sign out",
    });

    if (!confirmed) return;

    // Only after the user confirms: remove the saved login and the active store
    clearSession(extraKeys);
    navigate(signInPath, { replace: true });
  };

  return (
    <div className="sidebar-actions">
      <button
        type="button"
        className="sidebar-support-button"
        onClick={() => setSupportOpen(true)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 13v-2a8 8 0 0 1 16 0v2m-16-1h3v6H6a2 2 0 0 1-2-2v-4Zm16 0h-3v6h1a2 2 0 0 0 2-2v-4ZM17 19a5 5 0 0 1-4 2h-1" />
        </svg>
        <span>Support</span>
      </button>
      <InstallAppButton placement="sidebar" />
      <button type="button" className="sidebar-signout-button" onClick={handleSignOut}>
        Sign Out
      </button>
      {supportOpen && <SupportFeedbackModal onClose={() => setSupportOpen(false)} />}
    </div>
  );
};

export default SidebarActions;