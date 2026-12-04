import { date } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Table from "../ui/Table";
import Card from "../ui/Card";
import { text } from "../ui/FormDialog";
import type { WorkspaceView } from "../workspace-view";

export default function VistaRecepcion({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const {
    tab,
    data,
    branch,
    setDetail,
    packageTable,
    packages,
    open,
    reception,
    branchName,
  } = workspace;

  if (tab === "Documentos registrados") {
    return (
      <Card title="Documentos registrados">
        <Table
          rows={data.documentos.filter(
            (d) => !branch || d.id_sucursal === branch,
          )}
          rowKey={(d) => d.id_documento}
          columns={[
            {
              title: "Documento",
              value: (d) =>
                `${d.tipo === "recepcion" ? "RC" : "EN"}-${d.id_documento}`,
            },
            { title: "Tipo", value: (d) => d.tipo },
            { title: "Fecha", value: (d) => date(d.fecha) },
            { title: "Origen", value: (d) => branchName(d.id_sucursal) },
            { title: "Destino", value: (d) => d.id_sucursal_destino ? branchName(d.id_sucursal_destino) : "—" },
            {
              title: "Cliente",
              value: (d) => d.cliente?.persona.nombre || "Entrega",
            },
            {
              title: "Paquetes",
              value: (d) =>
                d.detalle_documento.map((x) => x.paquete.codigo).join(", "),
            },
          ]}
          actions={(d) => (
            <button className={styles.textButton} onClick={() => setDetail(d)}>
              Ver documento →
            </button>
          )}
        />
      </Card>
    );
  } else if (tab === "Corregir recepción") {
    return (
      <>
        <div className={styles.sectionNotice}>
          Puede corregir la descripción de los paquetes recibidos o almacenados.
        </div>
        <Card title="Recepciones que pueden corregirse">
          {packageTable(
            packages.filter((p) =>
              ["recibido", "almacenado"].includes(p.estado),
            ),
            (p) => (
              <button
                className={styles.textButton}
                onClick={() =>
                  open(
                    "Corregir recepción",
                    "paquetes",
                    [
                      text("descripcion", "Descripción", true, "textarea"),
                    ],
                    {
                      id: p.id_paquete,
                      descripcion: p.descripcion,
                    },
                    "PATCH",
                    {
                      help: "La corrección actualiza la descripción del paquete.",
                    },
                  )
                }
              >
                Corregir
              </button>
            ),
          )}
        </Card>
      </>
    );
  } else {
    return (
      <>
        <div className={styles.sectionNotice}>
          Un documento puede contener varios paquetes con diferentes
          destinatarios y lockers. Comparten la misma sucursal de origen y de destino.
        </div>
        <Card
          title="Paquetes recibidos"
          action={
            <button className={styles.primary} onClick={reception}>
              Nueva recepción
            </button>
          }
        >
          {packageTable(
            packages.filter((p) =>
              ["recibido", "almacenado", "pendiente_traslado"].includes(p.estado),
            ),
          )}
        </Card>
      </>
    );
  }
}
