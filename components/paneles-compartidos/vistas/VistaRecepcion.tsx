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
          Solo se pueden corregir la descripción y el peso de los paquetes
          recibidos o almacenados. La recepción y su documento se conservan; no
          se permite eliminar registros.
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
                      {
                        ...text("peso_kg", "Peso en kg", false, "number"),
                        min: "0.001",
                        step: "0.001",
                      },
                    ],
                    {
                      id: p.id_paquete,
                      descripcion: p.descripcion,
                      peso_kg: p.peso_kg || "",
                    },
                    "PATCH",
                    {
                      help: "La corrección está limitada a la descripción y al peso. No cambia el código, la fecha, la sucursal, el destinatario ni el documento original.",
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
          destinatarios y lockers.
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
              ["recibido", "almacenado"].includes(p.estado),
            ),
          )}
        </Card>
      </>
    );
  }
}
