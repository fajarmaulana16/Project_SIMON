import { useCallback, useState } from "react";
import ConfirmModal from "../components/common/ConfirmModal";
import { ConfirmContext } from "./ConfirmContext";

export default function ConfirmProvider({ children }) {
  const [options, setOptions] = useState(null);

  const confirm = useCallback((nextOptions) => new Promise((resolve) => {
    setOptions({ ...nextOptions, resolve });
  }), []);

  function close(result) {
    if (!options) return;
    options.resolve(result);
    setOptions(null);
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {options && (
        <ConfirmModal
          options={options}
          onCancel={() => close(false)}
          onConfirm={async (reason) => {
            if (!options.onConfirm) {
              close(reason || true);
              return;
            }
            await options.onConfirm(reason);
            close(reason || true);
          }}
        />
      )}
    </ConfirmContext.Provider>
  );
}
