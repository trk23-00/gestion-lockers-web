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
    packageTable,
    packages,
    data,
    client,
    transferTable,
    scopedTransfers,
    admin,
  } = workspace;

  return tab === "Crear traslado" && storage ? (
    <Card
      title="Crear traslado"
      action={
        <button className={styles.primary} onClick={() => transfer()}>
          Crear traslado
        </button>
      }
    >
      <p className={styles.muted}>
        Seleccione la sucursal de origen, el destino y los paquetes al crear el
        traslado. La salida se confirma en Despachar.
      </p>
      {packageTable(
        packages.filter(
          (p) =>
            ["recibido", "almacenado"].includes(p.estado) &&
            !data.traslados.some(
              (t) =>
                ["preparado", "en_traslado"].includes(t.estado) &&
                t.detalle_traslado.some(
                  (d) =>
                    d.paquete.id_paquete === p.id_paquete && !d.recibido_en,
                ),
            ),
        ),
      )}
    </Card>
  ) : (
    <Card title={client ? "Traslados de mis paquetes" : tabTitle}>
      {tab === "Editar" && (
        <p className={styles.muted}>
          Los traslados preparados pueden pasar a En traslado. Confirme cada
          paquete en destino para completar el estado Recibido; los lockers y
          ubicaciones se actualizan con cada operación.
        </p>
      )}
      {transferTable(
        scopedTransfers.filter((t) =>
          tab === "Despachar"
            ? t.estado === "preparado" &&
              (admin || t.id_sucursal_origen === data.usuario.id_sucursal)
            : tab === "Despacho"
              ? t.estado === "en_traslado"
              : tab === "Editar" || tab === "En curso"
                ? t.estado !== "recibido"
                : true,
        ),
        tab === "Editar" ? "edit" : tab === "Despachar" ? "dispatch" : "none",
      )}
    </Card>
  );
}
