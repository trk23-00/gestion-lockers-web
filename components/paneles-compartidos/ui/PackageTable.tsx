import type { ReactNode } from "react";
import { debt, money, statusName, type Package } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Table, { type Column } from "./Table";
import Badge from "./Badge";

export default function PackageTable({
  rows,
  admin,
  clientName,
  onDetail,
  action,
  showDetail = true,
}: {
  rows: Package[];
  admin: boolean;
  clientName: (item: Package) => string;
  onDetail: (item: Package) => Promise<void>;
  action?: (item: Package) => ReactNode;
  showDetail?: boolean;
}) {
  const packageColumns: Column<Package>[] = [
    { title: "Paquete", value: (p) => p.codigo },
    { title: "Cliente / destinatario", value: clientName },
    {
      title: "Estado",
      value: (p) => <Badge value={p.estado} />,
      search: (p) => statusName(p.estado),
    },
    {
      title: "Sucursal / locker",
      value: (p) =>
        `${p.sucursal?.nombre || "En tránsito"} · ${p.locker?.codigo || "Sin locker"}`,
    },
    { title: "Saldo", value: (p) => money(debt(p)) },
  ];
  return (
    <Table
      rows={rows}
      columns={packageColumns}
      rowKey={(p) => p.id_paquete}
      exportName={admin ? "paquetes" : undefined}
      actions={(p) => (
        <>
          {showDetail && (
            <button className={styles.secondary} onClick={() => onDetail(p)}>
              Ver Detalle
            </button>
          )}
          {action?.(p)}
        </>
      )}
    />
  );
}
