import { createContext, useCallback, useContext } from "react";

export const ConfirmationContext = createContext(null);

export const useConfirmation = () => {
  const confirm = useContext(ConfirmationContext);
  if (!confirm) {
    throw new Error("useConfirmation must be used within a ConfirmationProvider.");
  }
  return confirm;
};

export const useConfirmedClose = (
  onClose,
  {
    title = "Discard changes?",
    question = "Are you sure you want to discard your unsaved changes?",
    confirmLabel = "Discard changes",
  } = {}
) => {
  const confirm = useConfirmation();

  return useCallback(async () => {
    const confirmed = await confirm({
      variant: "danger",
      title,
      question,
      confirmLabel,
    });
    if (confirmed) onClose();
  }, [confirm, confirmLabel, onClose, question, title]);
};
