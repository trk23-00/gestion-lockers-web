import type { DashboardData } from "../sgap-types";
import type { PanelRole } from "@/lib/paneles";
import styles from "../UserDashboard.module.css";

type Props = {
  title: string;
  user: DashboardData["usuario"] | undefined;
  role: PanelRole;
  showAlerts: boolean;
  onOpenMenu: () => void;
  navigate: (id: string, tab?: string) => void;
};

export default function DashboardHeader({
  title,
  user,
  role,
  showAlerts,
  onOpenMenu,
  navigate,
}: Props) {
  const name = user ? `${user.nombre} ${user.apellido}` : "Cargando…";
  return (
    <header className={styles.topbar}>
      <button
        className={styles.mobileToggle}
        aria-label="Abrir menú"
        onClick={onOpenMenu}
      >
        ☰
      </button>
      <p>
        Mi espacio <span>/</span> {title}
      </p>
      <div className={styles.userMenu}>
        {showAlerts && (
          <button
            className={styles.softButton}
            onClick={() =>
              navigate(
                "notificaciones",
                role === "cliente" ? "Recibidas" : "Por realizar",
              )
            }
          >
            Avisos
          </button>
        )}
        <button className={styles.profile} onClick={() => navigate("cuenta")}>
          <span className={styles.avatar}>{user?.nombre.charAt(0) || "…"}</span>
          <span>
            <strong>{name}</strong>
            <small>{user?.rol || "Comprobando sesión"}</small>
          </span>
        </button>
      </div>
    </header>
  );
}
