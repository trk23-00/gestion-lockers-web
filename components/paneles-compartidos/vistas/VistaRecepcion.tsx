import styles from "../UserDashboard.module.css";
import Card from "../ui/Card";
import { text } from "../ui/FormDialog";
import type { WorkspaceView } from "../workspace-view";

export default function VistaRecepcion({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const { tab, packages, packageTable, open } = workspace;

  if (tab === "Paquetes registrados") {
    return (
      <Card title="Paquetes registrados">
        {packageTable(packages)}
      </Card>
    );
  }

  if (tab === "Corregir registro") {
    const corregibles = packages.filter((p) => p.estado !== "entregado");
    return (
      <>
        <Card title="Registros que pueden corregirse">
          {packageTable(
            corregibles,
            (p) => (
              <button
                className={styles.secondary}
                onClick={() =>
                  open(
                    "Corregir registro",
                    "paquetes",
                    [text("descripcion", "Descripción", true, "textarea")],
                    { id: p.id_paquete, descripcion: p.descripcion },
                    "PATCH",
                    { help: "La corrección actualiza la descripción del paquete." },
                  )
                }
              >
                Corregir Registro
              </button>
            ),
            false,
          )}
        </Card>
      </>
    );
  }

  // El formulario de Nuevo Registro se representa en línea desde Workspace.
  return null;
}
