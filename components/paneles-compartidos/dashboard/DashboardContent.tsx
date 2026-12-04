import type { ChangeEvent, ReactNode } from "react";
import type { DashboardData } from "../sgap-types";
import { tabLabel, type DashboardSection } from "../sgap-navigation";
import type { PanelRole } from "@/lib/paneles";
import styles from "../UserDashboard.module.css";

type Props = {
  data: DashboardData | null;
  role: PanelRole;
  current: DashboardSection | undefined;
  title: string;
  section: string;
  tab: string;
  branch: string;
  selectsActiveBranch: boolean;
  needsActiveBranch: boolean;
  notice: string;
  error: string;
  loading: boolean;
  switchingBranch: boolean;
  onBranchChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  onRefresh: () => void;
  navigate: (id: string, tab?: string) => void;
  children: ReactNode;
};

export default function DashboardContent({
  data,
  role,
  current,
  title,
  section,
  tab,
  branch,
  selectsActiveBranch,
  needsActiveBranch,
  notice,
  error,
  loading,
  onBranchChange,
  switchingBranch,
  onRefresh,
  navigate,
  children,
}: Props) {
  const displayedBranch =
    branch || (role === "administrador" ? "" : data?.usuario.id_sucursal);
  const branchName = data?.sucursales.find(
    (b) => b.id_sucursal === displayedBranch,
  )?.nombre;
  return (
    <main className={styles.content} id="workspace" tabIndex={-1}>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>{data?.usuario.rol || role}</p>
          <h1>{title}</h1>
          <p>
            {section === "cuenta"
              ? "Consulta y actualiza tus datos personales."
              : current?.description}
          </p>
        </div>
        <div className={styles.branchFilter}>
          {data && selectsActiveBranch && (
            <>
              <label htmlFor="branch-filter">Sucursal activa</label>
              <select
                id="branch-filter"
                value={branch}
                onChange={onBranchChange}
                disabled={switchingBranch}
              >
                <option value="" disabled>
                  Seleccionar sucursal
                </option>
                {data.sucursales
                  .filter((b) => b.activa)
                  .map((b) => (
                    <option value={b.id_sucursal} key={b.id_sucursal}>
                      {b.nombre}
                    </option>
                  ))}
              </select>
            </>
          )}
          <small>
            {branchName || "Información actualizada"} ·{" "}
            {new Date().toLocaleDateString("es-BO")}
          </small>
        </div>
      </div>
      {current && current.tabs.length > 0 && !current.submenu ? (
        <div
          className={styles.tabs}
          role="tablist"
          aria-label={`Vistas de ${title}`}
        >
          {current.tabs.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              className={tab === t ? styles.selectedTab : ""}
              onClick={() => navigate(section, t)}
            >
              {tabLabel(current, t)}
            </button>
          ))}
        </div>
      ) : null}
      {needsActiveBranch && (
        <div className={styles.sectionNotice}>
          Seleccione una sucursal activa en el Panel general para registrar
          operaciones.{" "}
          <button
            type="button"
            className={styles.textButton}
            onClick={() => navigate("general")}
          >
            Ir al Panel general
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className={styles.error}>
          {error} <button onClick={onRefresh}>Actualizar</button>
        </div>
      )}
      {loading || switchingBranch ? (
        <div className={styles.loading} role="status">
          Cargando tu espacio de trabajo…
        </div>
      ) : (
        children
      )}
    </main>
  );
}
