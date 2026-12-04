import { date, statusName, type Transfer } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Table from "./Table";
import Badge from "./Badge";
import { type FormState } from "./FormDialog";

export default function TransferTable({
  rows,
  mode = "none",
  admin,
  storage,
  branchName,
  open,
}: {
  rows: Transfer[];
  mode?: "none" | "receive";
  admin: boolean;
  storage: boolean;
  branchName: (id: string) => string;
  open: (
    title: string,
    resource: string,
    fields: FormState["fields"],
    initial: FormState["initial"],
    method: FormState["method"],
    extras?: Partial<FormState>,
  ) => void;
}) {
  return (
    <Table
      rows={rows}
      rowKey={(t) => t.id_traslado}
      exportName={admin ? "traslados" : undefined}
      columns={[
        { title: "Traslado", value: (t) => `TR-${t.id_traslado}` },
        { title: "Origen", value: (t) => branchName(t.id_sucursal_origen) },
        { title: "Destino", value: (t) => branchName(t.id_sucursal_destino) },
        {
          title: "Paquetes",
          value: (t) =>
            t.detalle_traslado
              .map((d) => `${d.paquete.codigo}${d.recibido_en ? " ✓" : ""}`)
              .join(", "),
        },
        {
          title: "Estado",
          value: (t) => <Badge value={t.estado} />,
          search: (t) => statusName(t.estado),
        },
        { title: "Fecha", value: (t) => date(t.creado_en) },
      ]}
      actions={
        storage && mode === "receive"
          ? (t) =>
              t.detalle_traslado
                .filter((d) => !d.recibido_en)
                .map((d) => (
                  <button
                    key={d.id_detalle_traslado}
                    className={styles.textButton}
                    onClick={() =>
                      open(
                        "Confirmar llegada de " + d.paquete.codigo,
                        "traslados",
                        [],
                        {
                          id: t.id_traslado,
                          id_detalle: d.id_detalle_traslado,
                          accion: "recibir",
                        },
                        "PATCH",
                        {
                          help:
                            "Destino: " +
                            branchName(t.id_sucursal_destino) +
                            ". Se ocupará el locker reservado, si existe.",
                        },
                      )
                    }
                  >
                    Confirmar llegada de {d.paquete.codigo}
                  </button>
                ))
          : undefined
      }
    />
  );
}
