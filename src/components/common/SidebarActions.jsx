import { useNavigate } from "react-router-dom";
import { useConfirmation } from "./ConfirmationContext";
import InstallAppButton from "./InstallAppButton";
import "../../Style/components/sidebarActions.css";

const SidebarActions = ({ signInPath }) => {
  const confirm = useConfirmation();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    const confirmed = await confirm({
      variant: "danger",
      title: "Sign out",
      question: "Are you sure you want to sign out?",
      confirmLabel: "Sign out",
    });

    if (confirmed) navigate(signInPath, { replace: true });
  };

  return (
    <div className="sidebar-actions">
      <InstallAppButton placement="sidebar" />
      <button type="button" className="sidebar-signout-button" onClick={handleSignOut}>
        Sign Out
      </button>
    </div>
  );
};

export default SidebarActions;
