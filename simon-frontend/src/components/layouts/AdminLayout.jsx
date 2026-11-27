import { useState } from "react";
import {
  Bell,
  Building2,
  ChartColumn,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileBarChart,
  FileText,
  LayoutDashboard,
  Menu,
  Settings,
  Users,
} from "lucide-react";
import DashboardAdmin from "../../pages/admin/Dashboard/DashboardAdmin";
import UserManagement from "../../pages/admin/UserManagement/UserManagement";
import MasterData from "../../pages/admin/MasterData/MasterData";
import RencanaPekerjaan from "../../pages/admin/RencanaPekerjaan/RencanaPekerjaan";
import Pekerjaan from "../../pages/admin/Pekerjaan/Pekerjaan";
import ProgresVerifikasi from "../../pages/admin/ProgresVerifikasi/ProgresVerifikasi";
import LampiranRiwayat from "../../pages/admin/LampiranRiwayat/LampiranRiwayat";
import Evaluasi from "../../pages/admin/Evaluasi/Evaluasi";
import Notifikasi from "../../pages/admin/Notifikasi/Notifikasi";
import AdminReports from "../../pages/admin/Reports/AdminReports";
import Pengaturan from "../../pages/admin/Pengaturan/Pengaturan";
import UnifiedSidebar from "./UnifiedSidebar";
import "./AdminLayout.css";

const menuItems = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Manajemen Pengguna", icon: Users },
  { label: "Master Data", icon: Building2 },
  { label: "Rencana Pekerjaan", icon: ClipboardList },
  { label: "Pekerjaan", icon: FileText },
  { label: "Progres & Verifikasi", icon: ClipboardCheck },
  { label: "Lampiran & Riwayat", icon: ChartColumn },
  { label: "Evaluasi", icon: CheckCircle2 },
  { label: "Notifikasi", icon: Bell },
  { label: "Laporan", icon: FileBarChart },
  { label: "Pengaturan", icon: Settings },
];

const menuDescriptions = {
  Dashboard: "Ringkasan dan monitoring data SIMON",
  "Manajemen Pengguna": "Kelola akun, peran, divisi, dan status akses pengguna",
  "Master Data": "Referensi inti untuk menjaga konsistensi seluruh modul",
  "Rencana Pekerjaan": "Kelola rencana pekerjaan SIMON.",
  Pekerjaan: "Pantau status pekerjaan dan perkembangan pelaksanaan.",
  "Progres & Verifikasi": "Pantau progres pekerjaan dan proses verifikasi",
  "Lampiran & Riwayat": "Telusuri dokumen pendukung dan riwayat perubahan",
  Evaluasi: "Pantau hasil evaluasi dan penilaian pekerjaan",
  Notifikasi: "Pantau pemberitahuan dan tindak lanjut sistem",
  Laporan: "Analisis pekerjaan yang perlu perhatian",
  Pengaturan: "Kelola konfigurasi sistem SIMON",
};

const pageComponents = {
  Dashboard: DashboardAdmin,
  "Manajemen Pengguna": UserManagement,
  "Master Data": MasterData,
  "Rencana Pekerjaan": RencanaPekerjaan,
  Pekerjaan,
  "Progres & Verifikasi": ProgresVerifikasi,
  "Lampiran & Riwayat": LampiranRiwayat,
  Evaluasi,
  Notifikasi,
  Laporan: AdminReports,
  Pengaturan,
};

export default function AdminLayout({ onLogout, session }) {
  const [activeMenu, setActiveMenu] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const token =
    session?.token ||
    sessionStorage.getItem("token") ||
    sessionStorage.getItem("simonToken");
  const adminName = session?.user?.nama || "Administrator";
  const ActivePage = pageComponents[activeMenu];

  function handleLogout() {
    if (onLogout) {
      onLogout();
      return;
    }

    sessionStorage.removeItem("token");
    sessionStorage.removeItem("simonToken");
    sessionStorage.removeItem("user");
    sessionStorage.removeItem("simonUser");
    window.location.href = "/login";
  }

  return (
    <div className="simon-admin">
      <UnifiedSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        roleLabel="Administrator"
        userName={adminName}
        onLogout={handleLogout}
        menuItems={menuItems.map((item) => ({
          key: item.label,
          label: item.label,
          Icon: item.icon,
          active: activeMenu === item.label,
          onClick: () => {
            setActiveMenu(item.label);
            setSidebarOpen(false);
          },
        }))}
      />

      <main className="admin-main">
        <header className="admin-header">
          <div className="header-left">
            <button
              className="icon-button mobile-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka navigasi"
            >
              <Menu size={21} />
            </button>
            <div>
              <h1>{activeMenu === "Dashboard" ? "Dashboard Admin" : activeMenu}</h1>
              <p>{menuDescriptions[activeMenu] || "Monitoring sistem SIMON"}</p>
            </div>
          </div>
          <div className="header-actions">
            <button
              className="icon-button"
              title="Notifikasi"
              onClick={() => setActiveMenu("Notifikasi")}
            >
              <Bell size={19} />
            </button>
            <div className="admin-profile">
              <div className="avatar">{adminName.slice(0, 1).toUpperCase()}</div>
              <div className="profile-text"><strong>{adminName}</strong><span>Admin SIMON</span></div>
            </div>
          </div>
        </header>
        <ActivePage
          key={activeMenu}
          token={token}
          session={session}
          currentUserId={session?.user?.id}
        />
      </main>
    </div>
  );
}
