import type { Document } from "../sgap-types";
import { debt, date } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Table from "../ui/Table";
import Card from "../ui/Card";
import { text, select } from "../ui/FormDialog";
import type { WorkspaceView } from "../workspace-view";

type DeliveryRecord = Document["detalle_documento"][number] & {
  documento: Document;
};

function DeliveryRecords({
  rows,
  correction,
  onDetails,
  onCorrect,
}: {
  rows: DeliveryRecord[];
  correction: boolean;
  onDetails: (row: DeliveryRecord) => void;
  onCorrect: (row: DeliveryRecord) => void;
}) {
  return (
    <Card
      title={correction ? "Entregas para corregir" : "Entregas registradas"}
    >
      <Table
        rows={rows}
        rowKey={(r) => r.id_detalle}
        columns={[
          { title: "Paquete", value: (r) => r.paquete.codigo },
          {
            title: "Documento",
            value: (r) => `EN-${r.documento.id_documento}`,
          },
          { title: "Fecha de entrega", value: (r) => date(r.documento.fecha) },
          {
            title: "Quien recoge",
            value: (r) =>
              r.nombre_destinatario || r.ci_destinatario || "Sin registrar",
          },
          {
            title: "Estado",
            value: (r) => (r.anulado_en ? "Anulada" : "Registrada"),
          },
        ]}
        actions={(row) => (
          <>
            <button
              className={styles.textButton}
              onClick={() => onDetails(row)}
            >
              Ver detalles
            </button>
            {correction && (
              <button
                className={styles.textButton}
                disabled={!!row.anulado_en}
                onClick={() => onCorrect(row)}
              >
                Corregir
              </button>
            )}
          </>
        )}
      />
    </Card>
  );
}

export default function VistaEntregas({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const {
    tab,
    delivery,
    packageTable,
    packages,
    payment,
    data,
    branch,
    setOperationDetail,
    branchName,
    open,
  } = workspace;
  const deliveryRecords: DeliveryRecord[] = data.documentos
    .filter(
      (d) => d.tipo === "entrega" && (!branch || d.id_sucursal === branch),
    )
    .flatMap((documento) =>
      documento.detalle_documento.map((r) => ({ ...r, documento })),
    )
    .sort(
      (a, b) =>
        Date.parse(b.documento.fecha) - Date.parse(a.documento.fecha) ||
        Number(BigInt(b.id_detalle) - BigInt(a.id_detalle)),
    );
  function deliveryDetails(r: DeliveryRecord) {
    setOperationDetail({
      title: "Detalle de la entrega",
      fields: [
        ["Paquete", r.paquete.codigo],
        ["Documento", `EN-${r.documento.id_documento}`],
        ["Fecha", date(r.documento.fecha)],
        ["Sucursal", branchName(r.documento.id_sucursal)],
        [
          "Registrado por",
          r.documento.empleado?.persona.nombre || r.documento.id_empleado,
        ],
        ["Estado", r.anulado_en ? "Anulada" : "Registrada"],
        ["Quien recoge", r.nombre_destinatario || ""],
        ["CI", r.ci_destinatario || ""],
        ["Teléfono", r.telefono_destinatario || ""],
        [
          "Observaciones de entrega",
          r.observaciones ?? r.documento.observaciones ?? "",
        ],
      ],
      history: (data.auditorias || []).filter(
        (a) => a.entidad === "entrega" && a.id_registro === r.id_detalle,
      ),
    });
  }
  function correctDelivery(r: DeliveryRecord) {
    open(
      "Corregir entrega",
      "correcciones_entrega",
      [
        select("accion", "Operación", [
          { value: "corregir", label: "Corregir datos" },
          { value: "anular", label: "Anular entrega" },
        ]),
        text("nombre_destinatario", "Nombre de quien recoge"),
        text("ci_destinatario", "CI de quien recoge"),
        text("telefono_destinatario", "Teléfono de quien recoge"),
        text(
          "observaciones",
          "Observaciones del paquete al entregar",
          false,
          "textarea",
        ),
        text("motivo", "Motivo de la corrección o anulación", true, "textarea"),
      ],
      {
        id: r.id_detalle,
        accion: "corregir",
        nombre_destinatario: r.nombre_destinatario || "",
        ci_destinatario: r.ci_destinatario || "",
        telefono_destinatario: r.telefono_destinatario || "",
        observaciones: r.observaciones ?? r.documento.observaciones ?? "",
        motivo: "",
      },
      "PATCH",
      {
        help: `${r.paquete.codigo} · Los datos de recepción se conservan. Anule únicamente si el paquete continúa bajo custodia de la empresa; quedará por ubicar en la sucursal de entrega.`,
      },
    );
  }
  return ["Documentos registrados", "Corregir entrega"].includes(tab) ? (
    <>
      <div className={styles.sectionNotice}>
        {tab === "Corregir entrega"
          ? "Corrige los datos del retiro o anula una entrega registrada por error. La recepción original se conserva."
          : "Consulta las últimas entregas y los detalles de cada paquete. Se muestran diez registros por página."}
      </div>
      <DeliveryRecords
        key={tab}
        rows={deliveryRecords}
        correction={tab === "Corregir entrega"}
        onDetails={deliveryDetails}
        onCorrect={correctDelivery}
      />
    </>
  ) : (
    <>
      <div className={styles.sectionNotice}>
        Verifica el código, la sucursal y el saldo completo antes de entregar.
      </div>
      <Card
        title="Paquetes por entregar"
        action={
          <button className={styles.primary} onClick={() => delivery()}>
            Registrar entrega
          </button>
        }
      >
        {packageTable(
          packages.filter((p) => ["recibido", "almacenado"].includes(p.estado)),
          (p) => (
            <button
              className={styles.textButton}
              onClick={() => (debt(p) > 0 ? payment(p) : delivery(p))}
            >
              {debt(p) > 0 ? "Cobrar para entregar" : "Entregar"}
            </button>
          ),
        )}
      </Card>
    </>
  );
}
