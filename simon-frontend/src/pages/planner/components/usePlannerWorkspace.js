import { useContext } from "react";
import plannerWorkspaceContext from "./plannerWorkspaceContext";

export default function usePlannerWorkspace() {
  const workspace = useContext(plannerWorkspaceContext);
  if (!workspace) {
    throw new Error("Planner workspace context is not available.");
  }
  return workspace;
}
