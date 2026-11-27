import AdminResourcePage from "../../../components/admin/AdminResourcePage";
import "./Pengaturan.css";

export default function Pengaturan({ token }) {
  return <AdminResourcePage category="settings" token={token} />;
}
