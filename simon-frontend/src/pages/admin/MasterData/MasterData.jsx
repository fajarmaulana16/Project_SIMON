import AdminResourcePage from "../../../components/admin/AdminResourcePage";
import "./MasterData.css";

export default function MasterData({ token }) {
  return <AdminResourcePage category="master" token={token} />;
}
