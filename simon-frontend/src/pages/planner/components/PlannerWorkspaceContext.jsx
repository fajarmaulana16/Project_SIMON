import PlannerWorkspaceContext from "./plannerWorkspaceContext";

export function PlannerWorkspaceProvider({ value, children }) {
  return (
    <PlannerWorkspaceContext.Provider value={value}>
      {children}
    </PlannerWorkspaceContext.Provider>
  );
}
