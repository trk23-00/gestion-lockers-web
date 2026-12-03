import DailyCollections from "../DailyCollections";
import type { ReactNode } from "react";
import type { Movement } from "../sgap-types";
import { debt, date, money } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Table from "../ui/Table";
import Card from "../ui/Card";
import { text, select, payers, methods } from "../ui/FormDialog";
import type { WorkspaceView } from "../workspace-view";

type CollectionRecord = Movement & { total: number; movimientos: Movement[] };

export default function VistaPagos({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const {
    tab,
    code,
    staffReception,
    data,
    admin,
    open,
    branch,
    packageTable,
    packages,
    payment,
    setOperationDetail,
    branchName,
    client,
  } = workspace;
  const collectionGroups = new Map<string, Movement[]>();
  for (const m of data.movimientos.filter(
    (m) => m.tipo === "entrada" && (!branch || m.id_sucursal === branch),
  )) {
    const key = m.id_operacion || m.id_movimiento;
    collectionGroups.set(key, [...(collectionGroups.get(key) || []), m]);
  }
  const collectionRecords: CollectionRecord[] = [
    ...collectionGroups.values(),
  ].map((members) => {
    members.sort((a, b) =>
      Number(BigInt(a.id_movimiento) - BigInt(b.id_movimiento)),
    );
    return {
      ...members[0],
      movimientos: members,
      total:
        members.reduce((sum, m) => sum + Math.round(Number(m.monto) * 100), 0) /
        100,
    };
  });
  function collectionDetails(r: CollectionRecord) {
    setOperationDetail({
      title: "Detalle del cobro",
      fields: [
        ["Paquete", code(r.id_paquete)],
        ["Cobro", `CB-${r.id_movimiento}`],
        ["Fecha", date(r.fecha)],
        ["Sucursal", branchName(r.id_sucursal)],
        ["Importe", money(r.total)],
        ["Quién paga", r.pagador === "cliente" ? "Cliente" : "Destinatario"],
        ["Medio", r.medio],
        ["Registrado por", r.empleado?.persona.nombre || "Personal autorizado"],
        ["Estado", r.anulado_en ? "Anulado" : "Registrado"],
        ["Observaciones", r.observaciones || ""],
      ],
      history: (data.auditorias || []).filter(
        (a) => a.entidad === "pago" && a.id_registro === r.id_movimiento,
      ),
    });
  }
  function correctCollection(r: CollectionRecord) {
    open(
      "Corregir pago",
      "correcciones_pago",
      [
        select("accion", "Operación", [
          { value: "corregir", label: "Corregir datos" },
          { value: "anular", label: "Anular cobro" },
        ]),
        select("pagador", "Quién paga", payers),
        select("medio", "Medio de pago", methods),
        text("observaciones", "Observaciones del pago", false, "textarea"),
        text("motivo", "Motivo de la corrección o anulación", true, "textarea"),
      ],
      {
        id: r.id_movimiento,
        accion: "corregir",
        pagador: r.pagador,
        medio: r.medio,
        observaciones: r.observaciones || "",
        motivo: "",
      },
      "PATCH",
      {
        help: `${code(r.id_paquete)} · ${money(r.total)}. Se conservan paquete, tarifa e importe. Anular corrige un registro incorrecto, no representa una devolución de dinero y reabre el saldo. Si el paquete fue entregado, primero anule la entrega.`,
      },
    );
  }
  let content: ReactNode;
  if (tab === "Corregir pagos")
    content = (
      <Card title="Pagos registrados">
        <p className={styles.muted}>
          Corrige el pagador, el medio y las observaciones, o anula un registro
          incorrecto. Cada cobro se corrige completo, incluidos sus recargos.
        </p>
        <Table
          rows={collectionRecords}
          rowKey={(r) => r.id_movimiento}
          columns={[
            { title: "Cobro", value: (r) => `CB-${r.id_movimiento}` },
            { title: "Paquete", value: (r) => code(r.id_paquete) },
            { title: "Fecha", value: (r) => date(r.fecha) },
            { title: "Importe", value: (r) => money(r.total) },
            { title: "Pagador", value: (r) => r.pagador },
            { title: "Medio", value: (r) => r.medio },
            {
              title: "Estado",
              value: (r) => (r.anulado_en ? "Anulado" : "Registrado"),
            },
          ]}
          actions={(r) => (
            <>
              <button
                className={styles.textButton}
                onClick={() => collectionDetails(r)}
              >
                Ver detalles
              </button>
              {staffReception && (
                <button
                  className={styles.textButton}
                  disabled={
                    !!r.anulado_en ||
                    !data.paquetes.some((p) => p.id_paquete === r.id_paquete)
                  }
                  onClick={() => correctCollection(r)}
                >
                  Corregir
                </button>
              )}
            </>
          )}
        />
      </Card>
    );
  else if (tab === "Tarifas")
    content = (
      <Card
        title="Tarifas de almacenamiento"
        action={
          admin ? (
            <button
              className={styles.primary}
              onClick={() =>
                open(
                  "Editar tarifas",
                  "tarifas",
                  [
                    {
                      ...text(
                        "importe_inicial",
                        "Importe inicial (Bs)",
                        true,
                        "number",
                      ),
                      min: "0.01",
                      step: "0.01",
                    },
                    {
                      ...text(
                        "recargo_semanal",
                        "Recargo por semana iniciada (Bs)",
                        true,
                        "number",
                      ),
                      min: "0.01",
                      step: "0.01",
                    },
                    {
                      ...text(
                        "dias_iniciales",
                        "Días iniciales",
                        true,
                        "number",
                      ),
                      min: "1",
                      max: "365",
                      step: "1",
                    },
                  ],
                  data.configuracion,
                  "PATCH",
                  {
                    help: "Los nuevos valores se aplican únicamente a futuras recepciones. Cada paquete conserva sus tarifas originales.",
                  },
                )
              }
            >
              Editar tarifas
            </button>
          ) : undefined
        }
      >
        <dl className={styles.detailGrid}>
          <div>
            <dt>Importe inicial</dt>
            <dd>{money(data.configuracion.importe_inicial)}</dd>
          </div>
          <div>
            <dt>Plazo inicial</dt>
            <dd>{data.configuracion.dias_iniciales} días</dd>
          </div>
          <div>
            <dt>Recargo semanal</dt>
            <dd>{money(data.configuracion.recargo_semanal)}</dd>
          </div>
        </dl>
        <p className={styles.muted}>
          El recargo se genera automáticamente al pasar la fecha límite, sin
          tolerancia. No se permiten pagos parciales.
        </p>
      </Card>
    );
  else if (["Cobros realizados", "Realizados"].includes(tab))
    content = (
      <Card title="Historial de movimientos">
        <Table
          rows={data.movimientos.filter(
            (m) =>
              (!branch || m.id_sucursal === branch) &&
              (tab !== "Cobros realizados" || m.tipo === "entrada"),
          )}
          rowKey={(m) => m.id_movimiento}
          exportName={staffReception ? "movimientos" : undefined}
          columns={[
            { title: "Movimiento", value: (m) => `MV-${m.id_movimiento}` },
            { title: "Paquete", value: (m) => code(m.id_paquete) },
            { title: "Fecha", value: (m) => date(m.fecha) },
            { title: "Tipo", value: (m) => m.tipo },
            { title: "Importe", value: (m) => money(m.monto) },
            { title: "Pagador / receptor", value: (m) => m.pagador },
            { title: "Medio", value: (m) => m.medio },
            {
              title: "Estado",
              value: (m) => (m.anulado_en ? "Anulado" : "Registrado"),
            },
          ]}
        />
      </Card>
    );
  else
    content = (
      <Card title="Pagos pendientes">
        {packageTable(
          packages.filter((p) => debt(p) > 0),
          staffReception
            ? (p) => (
                <button
                  className={styles.textButton}
                  onClick={() => payment(p)}
                >
                  Cobrar {money(debt(p))}
                </button>
              )
            : undefined,
        )}
      </Card>
    );
  return (
    <>
      {["Cobros realizados", "Realizados"].includes(tab) && (
        <Card title="Cobros de hoy">
          <DailyCollections
            movements={data.movimientos.filter(
              (m) => !branch || m.id_sucursal === branch,
            )}
            scope={
              client
                ? "Cobros de mis paquetes"
                : branch
                  ? `Sucursal ${branchName(branch)}`
                  : admin
                    ? "Todas las sucursales"
                    : "Mi sucursal"
            }
          />
        </Card>
      )}
      {content}
    </>
  );
}
