import { useContext } from "react";
import { ConfirmContext } from "../contexts/ConfirmContext";

export default function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error("useConfirm harus digunakan di dalam ConfirmProvider.");
  return context;
}
