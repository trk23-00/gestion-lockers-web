import type { DashboardData, Alert } from "../sgap-types";
import { date, money } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Table from "../ui/Table";
import Card from "../ui/Card";
import { text, select } from "../ui/FormDialog";
import type { WorkspaceView } from "../workspace-view";

export default function VistaNotificaciones({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const { client, tab, data, branch, code, open, admin } = workspace;
  function notify(a: Alert) {
    open(
      "Registrar aviso realizado",
      "notificaciones",
      [text("contenido", "Mensaje enviado / comunicado", true, "textarea")],
      {
        id_pago_pendiente: a.id_pago_pendiente,
        tipo: a.tipo,
        telefono: a.telefono,
        contenido: `Recordatorio: el paquete ${a.codigo} tiene un saldo de ${money(a.monto)} con fecha límite ${date(a.vence_en)}.`,
      },
      "POST",
      {
        help: `Destinatario: ${a.nombre_destinatario || "Sin nombre"} · ${a.telefono}. Registre únicamente después de comunicar el aviso por teléfono o su canal habitual. Este formulario no envía mensajes.`,
      },
    );
  }
  return (
    <>
      {!client && tab !== "Realizadas" && (
        <>
          <div className={styles.sectionNotice}>
            Se muestran avisos de pagos sin cobrar que vencen en uno o dos días
            y tienen teléfono de destinatario. No se guardan programaciones.
          </div>
          <Card
            title={
              tab === "Crear notificación"
                ? "Crear notificación"
                : "Avisos por realizar"
            }
          >
            <Table
              rows={data.avisos.filter(
                (a) =>
                  !branch ||
                  data.paquetes.some(
                    (p) =>
                      p.id_paquete === a.id_paquete &&
                      p.id_sucursal_actual === branch,
                  ),
              )}
              rowKey={(a) => `${a.id_pago_pendiente}-${a.tipo}`}
              columns={[
                { title: "Paquete", value: (a) => a.codigo },
                {
                  title: "Destinatario",
                  value: (a) => a.nombre_destinatario || "—",
                },
                { title: "Teléfono", value: (a) => a.telefono },
                { title: "Vence", value: (a) => date(a.vence_en) },
                { title: "Tipo", value: (a) => a.tipo.replaceAll("_", " ") },
                { title: "Estado", value: () => "Por realizar" },
              ]}
              actions={
                tab !== "Por realizar"
                  ? (a) => (
                      <button
                        className={styles.textButton}
                        onClick={() => notify(a)}
                      >
                        {tab === "Editar"
                          ? "Marcar realizada"
                          : "Crear notificación"}
                      </button>
                    )
                  : undefined
              }
            />
          </Card>
        </>
      )}
      {(client || tab === "Editar" || tab === "Realizadas") && (
        <Card
          title={
            client
              ? "Mis avisos recibidos"
              : tab === "Editar"
                ? "Cambiar estado de notificaciones"
                : "Avisos realizados"
          }
        >
          {tab === "Editar" && (
            <p className={styles.muted}>
              Anule los registros incorrectos indicando el motivo. Se conserva
              el historial y el aviso vuelve a Por realizar si todavía cumple la
              fecha, deuda y teléfono requeridos.
            </p>
          )}
          <Table
            rows={data.notificaciones.filter(
              (n) =>
                (tab !== "Realizadas" || !n.anulado_en) &&
                (!branch ||
                  data.paquetes.some(
                    (p) =>
                      p.id_paquete === n.pago_pendiente.id_paquete &&
                      p.id_sucursal_actual === branch,
                  )),
            )}
            rowKey={(n) => n.id_notificacion}
            columns={[
              {
                title: "Paquete",
                value: (n) => code(n.pago_pendiente.id_paquete),
              },
              { title: "Tipo", value: (n) => n.tipo.replaceAll("_", " ") },
              { title: "Mensaje", value: (n) => n.contenido },
              { title: "Realizado", value: (n) => date(n.realizado_en) },
              ...(!client
                ? [
                    {
                      title: "Estado",
                      value: (n: DashboardData["notificaciones"][number]) =>
                        n.anulado_en ? "Anulada" : "Realizada",
                    },
                    ...(tab === "Editar"
                      ? [
                          {
                            title: "Motivo de anulación",
                            value: (
                              n: DashboardData["notificaciones"][number],
                            ) => n.motivo_anulacion || "—",
                          },
                        ]
                      : []),
                  ]
                : []),
              ...(client
                ? [
                    {
                      title: "Lectura",
                      value: (n: DashboardData["notificaciones"][number]) =>
                        n.notificacion_lectura.length ? "Leído" : "Sin leer",
                    },
                  ]
                : [
                    {
                      title: "Teléfono",
                      value: (n: DashboardData["notificaciones"][number]) =>
                        n.telefono,
                    },
                  ]),
            ]}
            actions={
              client
                ? (n) => (
                    <>
                      <button
                        className={styles.textButton}
                        onClick={() =>
                          open(
                            "Marcar aviso como leído",
                            "notificaciones",
                            [],
                            { id: n.id_notificacion },
                            "PATCH",
                            { help: n.contenido },
                          )
                        }
                      >
                        Marcar leído
                      </button>
                      <button
                        className={styles.textButton}
                        onClick={() =>
                          open(
                            "Ocultar aviso de mi bandeja",
                            "notificaciones",
                            [],
                            { id: n.id_notificacion },
                            "DELETE",
                            {
                              help: "El registro del aviso se conserva en el historial de la empresa.",
                            },
                          )
                        }
                      >
                        Ocultar
                      </button>
                    </>
                  )
                : admin && tab === "Editar"
                  ? (n) => (
                      <button
                        className={styles.textButton}
                        disabled={!!n.anulado_en}
                        onClick={() =>
                          open(
                            "Cambiar estado de notificación",
                            "notificaciones",
                            [
                              select("accion", "Nuevo estado", [
                                { value: "anular", label: "Anulada" },
                              ]),
                              text(
                                "motivo",
                                "Motivo de anulación",
                                true,
                                "textarea",
                              ),
                            ],
                            { id: n.id_notificacion, accion: "anular" },
                            "PATCH",
                            {
                              help: "El aviso original se conservará en el historial. Esta acción no retira un mensaje que ya se haya comunicado.",
                            },
                          )
                        }
                      >
                        Cambiar estado
                      </button>
                    )
                  : undefined
            }
          />
        </Card>
      )}
    </>
  );
}
