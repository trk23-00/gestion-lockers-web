import { debt, date, money, statusName } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Card from "../ui/Card";
import type { WorkspaceView } from "../workspace-view";

export default function VistaGeneral({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const {
    packages,
    client,
    data,
    lockers,
    scopedTransfers,
    admin,
    nivel,
    staffReception,
    reception,
    delivery,
    navigate,
    packageDetail,
    packageTable,
  } = workspace;

  const active = packages.filter((p) => p.estado !== "entregado"),
    unlocated = active.filter(
      (p) => !p.id_locker && p.estado !== "en_traslado",
    );
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/La_Paz",
  });
  const deliveredToday = packages.filter(
    (p) =>
      p.fecha_entrega &&
      new Date(p.fecha_entrega).toLocaleDateString("en-CA", {
        timeZone: "America/La_Paz",
      }) === today,
  ).length;
  const stats = client
    ? [
        [
          "Mis paquetes activos",
          active.length,
          "Sigue el estado de cada envío",
        ],
        [
          "Paquetes entregados",
          packages.length - active.length,
          "Historial de entregas",
        ],
        [
          "Saldo pendiente",
          money(packages.reduce((a, p) => a + debt(p), 0)),
          "Consulta el detalle de tus cargos",
        ],
        [
          "Avisos recibidos",
          data.notificaciones.length,
          "Recordatorios registrados",
        ],
      ]
    : [
        [
          "Paquetes en custodia",
          active.length,
          "Distribuidos en tu ámbito de trabajo",
        ],
        ["Entregas de hoy", deliveredToday, "Operaciones registradas"],
        [
          "Lockers disponibles",
          lockers.filter((l) => l.habilitado && !l.paquete).length,
          "Consulta por tamaño",
        ],
        [
          "Traslados en curso",
          scopedTransfers.filter((t) => t.estado === "en_traslado").length,
          "Consulta su avance",
        ],
      ];
  return (
    <>
      <div className={styles.banner}>
        <h2>
          {client
            ? "Tus paquetes, siempre a la vista."
            : admin
              ? "Toda la operación, en un solo lugar."
              : nivel === 3
                ? "Cada paquete, en su lugar."
                : "Tu jornada comienza aquí."}
        </h2>
        <p>
          {client
            ? "Consulta el seguimiento, tus pagos y los avisos de tus envíos."
            : "Accede a las tareas pendientes y al estado de tu sucursal."}
        </p>
      </div>
      <div className={styles.stats}>
        {stats.map(([label, value, help]) => (
          <section key={label} className={styles.stat}>
            <p>{label}</p>
            <strong>{value}</strong>
            <small>{help}</small>
          </section>
        ))}
      </div>
      <div className={styles.quickActions}>
        {staffReception && (
          <>
            <button className={styles.primary} onClick={reception}>
              Nueva recepción
            </button>
            <button className={styles.secondary} onClick={() => delivery()}>
              Registrar entrega
            </button>
          </>
        )}
        {nivel === 3 && (
          <button
            className={styles.primary}
            onClick={() => navigate("almacenes", "Por ubicar")}
          >
            Ubicar paquetes
          </button>
        )}
        <button
          className={styles.secondary}
          onClick={() =>
            navigate(
              client ? "paquetes" : "almacenes",
              client
                ? "Activos"
                : nivel === 2
                  ? "Ubicación de paquetes"
                  : "Por ubicar",
            )
          }
        >
          {client ? "Ver mis paquetes" : "Buscar paquete"}
        </button>
      </div>
      <div className={styles.twoColumns}>
        <Card title={client ? "Mis pendientes" : "Requieren atención"}>
          <div className={styles.activity}>
            <button
              onClick={() =>
                navigate(
                  client ? "pagos" : "almacenes",
                  client ? "Pendientes" : "Por ubicar",
                )
              }
            >
              <strong>
                {client
                  ? `${money(packages.reduce((a, p) => a + debt(p), 0))} por pagar`
                  : `${unlocated.length} paquetes sin ubicación`}
              </strong>
              <small>
                {client
                  ? "Consulta tus cargos pendientes"
                  : "Asigna un casillero compatible"}
              </small>
            </button>
            <button
              onClick={() =>
                navigate(
                  client ? "paquetes" : "traslados",
                  client ? "Traslados" : "Historial",
                )
              }
            >
              <strong>
                {
                  scopedTransfers.filter((t) => t.estado === "en_traslado")
                    .length
                }{" "}
                traslados en camino
              </strong>
              <small>Consulta el avance de cada paquete</small>
            </button>
          </div>
        </Card>
        <Card title="Actividad reciente">
          <div className={styles.activity}>
            {packages.slice(0, 3).map((p) => (
              <button key={p.id_paquete} onClick={() => packageDetail(p)}>
                <strong>
                  {p.codigo} · {statusName(p.estado)}
                </strong>
                <small>
                  {p.descripcion} · {date(p.fecha_ingreso)}
                </small>
              </button>
            ))}
            {!packages.length && (
              <p className={styles.muted}>Aún no se registraron paquetes.</p>
            )}
          </div>
        </Card>
      </div>
      <Card title="Paquetes recientes">
        {packageTable(packages.slice(0, 10))}
      </Card>
    </>
  );
}
