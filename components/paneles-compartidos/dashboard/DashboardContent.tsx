import type { ChangeEvent, ReactNode } from "react";
import { esAdministrador } from "@/lib/roles";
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
  notice: string;
  error: string;
  loading: boolean;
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
  notice,
  error,
  loading,
  onBranchChange,
  onRefresh,
  navigate,
  children,
}: Props) {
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
          {data && esAdministrador(data.usuario.nivel) && (
            <>
              <label className={styles.srOnly} htmlFor="branch-filter">
                Filtrar sucursal
              </label>
              <select
                id="branch-filter"
                value={branch}
                onChange={onBranchChange}
              >
                <option value="">Todas las sucursales</option>
                {data.sucursales.map((b) => (
                  <option value={b.id_sucursal} key={b.id_sucursal}>
                    {b.nombre}
                  </option>
                ))}
              </select>
            </>
          )}
          <small>
            {data?.usuario.id_sucursal
              ? data.sucursales.find(
                  (b) => b.id_sucursal === data.usuario.id_sucursal,
                )?.nombre
              : "Información actualizada"}{" "}
            · {new Date().toLocaleDateString("es-BO")}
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
      {loading ? (
        <div className={styles.loading} role="status">
          Cargando tu espacio de trabajo…
        </div>
      ) : (
        children
      )}
    </main>
  );
}
