import Image from "next/image";
import { tabLabel, type DashboardSection } from "../sgap-navigation";
import styles from "../UserDashboard.module.css";

type Props = {
  modules: DashboardSection[];
  section: string;
  tab: string;
  mobileOpen: boolean;
  expanded: Record<string, boolean>;
  onClose: () => void;
  onToggleSection: (id: string) => void;
  navigate: (id: string, tab?: string) => void;
  logout: () => Promise<void>;
};

export default function DashboardSidebar({
  modules,
  section,
  tab,
  mobileOpen,
  expanded,
  onClose,
  onToggleSection,
  navigate,
  logout,
}: Props) {
  return (
    <>
      {mobileOpen && (
        <button
          className={styles.scrim}
          onClick={onClose}
          aria-label="Cerrar navegación"
        />
      )}
      <aside
        className={`${styles.sidebar} ${mobileOpen ? styles.open : ""}`}
        aria-label="Navegación principal"
      >
        <div className={styles.brand}>
          <Image
            src="/figma/imgIconoDeCajaFelinaBrillante2.png"
            alt=""
            width={44}
            height={44}
            priority
          />
          <div>
            <strong>SGAP</strong>
            <small>Gestión de paquetes</small>
          </div>
          <button
            className={styles.mobileClose}
            onClick={onClose}
            aria-label="Cerrar menú"
          >
            ×
          </button>
        </div>
        <nav>
          {modules.map((m, i) => (
            <div key={m.id}>
              {(i === 0 || modules[i - 1].group !== m.group) && (
                <p className={styles.navGroup}>{m.group}</p>
              )}
              {m.submenu ? (
                <>
                  <button
                    className={`${styles.navItem} ${section === m.id ? styles.active : ""}`}
                    onClick={() => onToggleSection(m.id)}
                    aria-expanded={!!expanded[m.id]}
                    aria-controls={`submenu-${m.id}`}
                    aria-current={section === m.id ? "page" : undefined}
                  >
                    <Image
                      src={`/figma/${m.icon}`}
                      alt=""
                      width={20}
                      height={20}
                    />
                    <span className={styles.navItemLabel}>{m.label}</span>
                    <svg
                      className={`${styles.navChevron} ${expanded[m.id] ? styles.chevronOpen : ""}`}
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="m3.5 6 4.5 4 4.5-4"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                  {expanded[m.id] && (
                    <div className={styles.submenu} id={`submenu-${m.id}`}>
                      {m.tabs.map((item) => {
                        const active = section === m.id && tab === item;
                        return (
                          <button
                            key={item}
                            className={`${styles.submenuItem} ${active ? styles.submenuItemActive : ""}`}
                            onClick={() => navigate(m.id, item)}
                            aria-current={active ? "page" : undefined}
                          >
                            {tabLabel(m, item)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <button
                  className={`${styles.navItem} ${section === m.id ? styles.active : ""}`}
                  onClick={() => navigate(m.id)}
                  aria-current={section === m.id ? "page" : undefined}
                >
                  <Image
                    src={`/figma/${m.icon}`}
                    alt=""
                    width={20}
                    height={20}
                  />
                  {m.label}
                </button>
              )}
            </div>
          ))}
        </nav>
        <div className={styles.sidebarFooter}>
          <button
            className={styles.secondary}
            onClick={() => navigate("cuenta")}
          >
            Mi cuenta
          </button>
          <button className={styles.softButton} onClick={logout}>
            Cerrar sesión
          </button>
          <small>SGAP · Cofre Express</small>
        </div>
      </aside>
    </>
  );
}
