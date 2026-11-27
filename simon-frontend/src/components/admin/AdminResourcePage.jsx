import AdminResourceManager from "./AdminResourceManager";

export default function AdminResourcePage({ category, token }) {
  return (
    <div className={`admin-module-page admin-module-page-${category}`}>
      <AdminResourceManager category={category} token={token} />
    </div>
  );
}
