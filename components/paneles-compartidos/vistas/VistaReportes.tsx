import { money } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Table from "../ui/Table";
import Card from "../ui/Card";
import type { WorkspaceView } from "../workspace-view";

export default function VistaReportes({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const {
    tab,
    data,
    branch,
    branchName,
    transferTable,
    scopedTransfers,
    packageTable,
    packages,
  } = workspace;

  if (tab === "Caja")
    return (
      <>
        <Card title="Resumen diario">
          <Table
            rows={data.diarios.filter(
              (r) => !branch || r.id_sucursal === branch,
            )}
            rowKey={(r) => `${r.id_sucursal}-${r.fecha}`}
            exportName="caja-diaria"
            columns={[
              { title: "Sucursal", value: (r) => branchName(r.id_sucursal) },
              { title: "Día", value: (r) => r.fecha?.slice(0, 10) || "" },
              { title: "Entradas", value: (r) => money(r.total_entradas) },
              { title: "Salidas", value: (r) => money(r.total_salidas) },
              { title: "Saldo", value: (r) => money(r.saldo) },
              { title: "Cobros", value: (r) => r.cantidad_cobros },
              {
                title: "Devoluciones",
                value: (r) => r.cantidad_devoluciones,
              },
            ]}
          />
        </Card>
        <Card title="Resumen mensual">
          <Table
            rows={data.mensuales.filter(
              (r) => !branch || r.id_sucursal === branch,
            )}
            rowKey={(r) => `${r.id_sucursal}-${r.periodo}`}
            exportName="caja-mensual"
            columns={[
              { title: "Sucursal", value: (r) => branchName(r.id_sucursal) },
              { title: "Mes", value: (r) => r.periodo?.slice(0, 7) || "" },
              { title: "Entradas", value: (r) => money(r.total_entradas) },
              { title: "Salidas", value: (r) => money(r.total_salidas) },
              { title: "Saldo", value: (r) => money(r.saldo) },
            ]}
          />
          <p className={styles.muted}>
            El saldo representa entradas menos salidas registradas; no equivale
            a utilidad contable.
          </p>
        </Card>
      </>
    );
  else if (tab === "Traslados")
    return (
      <Card title="Reporte de traslados">{transferTable(scopedTransfers)}</Card>
    );
  else if (tab === "Ocupación")
    return (
      <Card title="Ocupación por sucursal">
        <Table
          rows={data.sucursales.filter(
            (b) => !branch || b.id_sucursal === branch,
          )}
          rowKey={(b) => b.id_sucursal}
          exportName="ocupacion"
          columns={[
            { title: "Sucursal", value: (b) => b.nombre },
            {
              title: "Lockers",
              value: (b) =>
                data.lockers.filter((l) => l.id_sucursal === b.id_sucursal)
                  .length,
            },
            {
              title: "Ocupados",
              value: (b) =>
                data.lockers.filter(
                  (l) => l.id_sucursal === b.id_sucursal && l.paquete,
                ).length,
            },
            {
              title: "Disponibles",
              value: (b) =>
                data.lockers.filter(
                  (l) =>
                    l.id_sucursal === b.id_sucursal &&
                    !l.paquete &&
                    l.habilitado,
                ).length,
            },
            {
              title: "Deshabilitados",
              value: (b) =>
                data.lockers.filter(
                  (l) => l.id_sucursal === b.id_sucursal && !l.habilitado,
                ).length,
            },
          ]}
        />
      </Card>
    );
  else
    return <Card title="Reporte de operación">{packageTable(packages)}</Card>;
}
