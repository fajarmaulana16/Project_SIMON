import { useEffect, useState } from "react";
import { ChartColumn, ChevronDown, LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import "./UnifiedSidebar.css";

export default function UnifiedSidebar({
  open,
  onClose,
  roleLabel,
  userName,
  menuItems,
  onLogout,
  navExtra,
  footerText = "SIMON · Sistem Informasi Monitoring",
}) {
  const [collapsed, setCollapsed] = useState(() => (
    localStorage.getItem("simon_sidebar_collapsed") === "true"
  ));

  useEffect(() => {
    localStorage.setItem("simon_sidebar_collapsed", String(collapsed));
  }, [collapsed]);

  const initials = String(userName || roleLabel || "SIMON")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();

  return (
    <>
      {open && (
        <button
          type="button"
          className="unified-sidebar-overlay"
          aria-label="Tutup navigasi"
          onClick={onClose}
        />
      )}
      <aside className={`unified-sidebar${open ? " is-open" : ""}${collapsed ? " is-collapsed" : ""}`}>
        <div className="unified-sidebar-brand">
          <div className="unified-sidebar-brand-icon"><ChartColumn size={25} /></div>
          <div className="unified-sidebar-brand-copy">
            <h2>SIMON</h2>
            <span>Sistem Informasi Monitoring</span>
          </div>
          <button
            type="button"
            className="unified-sidebar-collapse"
            onClick={() => setCollapsed((current) => !current)}
            aria-label={collapsed ? "Buka sidebar" : "Tutup sidebar"}
            title={collapsed ? "Buka sidebar" : "Tutup sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>

        <div className="unified-sidebar-user">
          <div className="unified-sidebar-avatar">{initials}</div>
          <div className="unified-sidebar-user-copy">
            <strong>{userName || roleLabel}</strong>
            <span>{roleLabel}</span>
          </div>
        </div>

        <span className="unified-sidebar-label">RUANG KERJA</span>
        <nav className="unified-sidebar-nav" aria-label={`Navigasi ${roleLabel}`}>
          {menuItems.map((item) => {
            const Icon = item.Icon || item.icon;
            return (
              <div className="unified-sidebar-menu-group" key={item.key || item.label}>
                <button
                  type="button"
                  className={item.active ? "active" : ""}
                  onClick={item.onClick}
                  title={collapsed ? item.label : undefined}
                  aria-current={item.active ? "page" : undefined}
                  aria-expanded={item.children ? Boolean(item.expanded) : undefined}
                >
                  {Icon && <Icon size={18} />}
                  <span className="unified-sidebar-menu-label">{item.label}</span>
                  {item.count > 0 && (
                    <span className="unified-sidebar-count">{item.count}</span>
                  )}
                  {item.chevron && (
                    <ChevronDown
                      className={`unified-sidebar-chevron${item.expanded ? " is-open" : ""}`}
                      size={15}
                    />
                  )}
                </button>
                {item.expanded && item.children?.length > 0 && (
                  <div className="unified-sidebar-subnav">
                    {item.children.map((child) => (
                      <button
                        type="button"
                        key={child.key || child.label}
                        className={child.active ? "active" : ""}
                        onClick={child.onClick}
                        aria-current={child.active ? "page" : undefined}
                      >
                        {child.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {navExtra}
        </nav>

        <div className="unified-sidebar-bottom">
          <button type="button" onClick={onLogout} title={collapsed ? "Keluar" : undefined}>
            <LogOut size={18} />
            <span>Keluar</span>
          </button>
          <small>{footerText}</small>
        </div>
      </aside>
    </>
  );
}
