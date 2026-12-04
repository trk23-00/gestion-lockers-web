import styles from "../UserDashboard.module.css";
import Card from "../ui/Card";
import type { WorkspaceView } from "../workspace-view";

export default function VistaTraslados({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const {
    tab,
    tabTitle,
    storage,
    transfer,
    client,
    transferTable,
    scopedTransfers,
  } = workspace;
  const pending = tab === "Pendientes";
  const inProgress = tab === "En curso";
  const rows = scopedTransfers.filter((t) =>
    pending
      ? t.estado === "pendiente"
      : inProgress
        ? t.estado === "en_curso"
        : tab === "Finalizados"
          ? t.estado === "finalizado"
          : true,
  );
  return (
    <Card
      title={client ? "Traslados de mis paquetes" : tabTitle}
      action={
        pending && storage ? (
          <button className={styles.primary} onClick={transfer}>
            Despachar paquetes
          </button>
        ) : undefined
      }
    >
      {pending && storage && (
        <p className={styles.muted}>
          Seleccione la ruta y los paquetes pendientes para confirmar su salida.
        </p>
      )}
      {inProgress && storage && (
        <p className={styles.muted}>
          Confirme cada llegada en destino. El traslado se finaliza cuando
          llegan todos los paquetes.
        </p>
      )}
      {transferTable(rows, inProgress ? "receive" : "none")}
    </Card>
  );
}
