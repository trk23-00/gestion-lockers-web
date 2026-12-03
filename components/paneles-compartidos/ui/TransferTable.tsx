import {
  date,
  sizeName,
  statusName,
  type DashboardData,
  type Transfer,
} from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Table from "./Table";
import Badge from "./Badge";
import { select, type FormState } from "./FormDialog";

export default function TransferTable({
  rows,
  mode = "none",
  admin,
  storage,
  data,
  branchName,
  transfer,
  open,
  remove,
}: {
  rows: Transfer[];
  mode?: "none" | "edit" | "dispatch";
  admin: boolean;
  storage: boolean;
  data: DashboardData;
  branchName: (id: string) => string;
  transfer: (transfer: Transfer) => void;
  open: (
    title: string,
    resource: string,
    fields: FormState["fields"],
    initial: FormState["initial"],
    method: FormState["method"],
    extras?: Partial<FormState>,
  ) => void;
  remove: (
    title: string,
    resource: string,
    initial: FormState["initial"],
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
          value: (t) => (
            <Badge value={t.estado === "recibido" ? "Recibido" : t.estado} />
          ),
          search: (t) =>
            t.estado === "recibido" ? "Recibido" : statusName(t.estado),
        },
        { title: "Fecha", value: (t) => date(t.creado_en) },
      ]}
      actions={
        storage && mode !== "none"
          ? (t) => (
              <>
                {t.estado === "preparado" &&
                  (admin ||
                    t.id_sucursal_origen === data.usuario.id_sucursal) && (
                    <>
                      {mode === "edit" && (
                        <button
                          className={styles.textButton}
                          onClick={() => transfer(t)}
                        >
                          Editar
                        </button>
                      )}
                      <button
                        className={styles.textButton}
                        onClick={() =>
                          open(
                            "Confirmar despacho",
                            "traslados",
                            [],
                            { id: t.id_traslado, accion: "despachar" },
                            "PATCH",
                            {
                              help: `Se despacharán ${t.detalle_traslado.length} paquetes hacia ${branchName(t.id_sucursal_destino)}. Sus lockers quedarán libres.`,
                            },
                          )
                        }
                      >
                        {mode === "edit"
                          ? "Cambiar a en traslado"
                          : "Despachar"}
                      </button>
                      {mode === "edit" && (
                        <button
                          className={styles.textButton}
                          onClick={() =>
                            remove("Eliminar traslado preparado", "traslados", {
                              id: t.id_traslado,
                            })
                          }
                        >
                          Eliminar
                        </button>
                      )}
                    </>
                  )}
                {mode === "edit" &&
                  t.estado === "en_traslado" &&
                  (admin ||
                    t.id_sucursal_destino === data.usuario.id_sucursal) &&
                  t.detalle_traslado
                    .filter((d) => !d.recibido_en)
                    .map((d) => (
                      <button
                        key={d.id_detalle_traslado}
                        className={styles.textButton}
                        onClick={() =>
                          open(
                            `Recibir ${d.paquete.codigo}`,
                            "traslados",
                            [
                              select(
                                "id_locker",
                                "Locker de destino (opcional)",
                                data.lockers
                                  .filter(
                                    (l) =>
                                      l.id_sucursal === t.id_sucursal_destino &&
                                      !l.paquete &&
                                      l.habilitado &&
                                      l.tamanio >= d.paquete.tamanio,
                                  )
                                  .map((l) => ({
                                    value: l.id_locker,
                                    label: `${l.codigo} · ${sizeName(l.tamanio)}`,
                                  })),
                                false,
                              ),
                            ],
                            {
                              id: t.id_traslado,
                              id_detalle: d.id_detalle_traslado,
                              accion: "recibir",
                              id_locker: "",
                            },
                            "PATCH",
                          )
                        }
                      >
                        Recibir {d.paquete.codigo}
                      </button>
                    ))}
              </>
            )
          : undefined
      }
    />
  );
}
