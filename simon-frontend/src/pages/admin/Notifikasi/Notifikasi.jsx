import AdminResourcePage from "../../../components/admin/AdminResourcePage";
import "./Notifikasi.css";

export default function Notifikasi({ token }) {
  return <AdminResourcePage category="notifications" token={token} />;
}
