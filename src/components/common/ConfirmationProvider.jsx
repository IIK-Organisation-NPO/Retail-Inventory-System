import { useCallback, useRef, useState } from "react";
import StoreOwner_ConfirmModal from "../Store Owner/StoreOwner_ConfirmModal";
import { ConfirmationContext } from "./ConfirmationContext";

const ConfirmationProvider = ({ children }) => {
  const [confirmation, setConfirmation] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((options) => new Promise((resolve) => {
    if (resolver.current) {
      resolve(false);
      return;
    }

    resolver.current = resolve;
    setConfirmation(options);
  }), []);

  const resolveConfirmation = useCallback((confirmed) => {
    const resolve = resolver.current;
    resolver.current = null;
    setConfirmation(null);
    resolve?.(confirmed);
  }, []);

  return (
    <ConfirmationContext.Provider value={confirm}>
      {children}
      {confirmation && (
        <StoreOwner_ConfirmModal
          {...confirmation}
          onConfirm={() => resolveConfirmation(true)}
          onCancel={() => resolveConfirmation(false)}
        />
      )}
    </ConfirmationContext.Provider>
  );
};

export default ConfirmationProvider;
