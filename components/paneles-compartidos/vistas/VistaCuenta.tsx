import Link from "next/link";
import styles from "../UserDashboard.module.css";
import Card from "../ui/Card";
import { text } from "../ui/FormDialog";
import type { WorkspaceView } from "../workspace-view";

export default function VistaCuenta({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const { open, data, branchName } = workspace;

  return (
    <Card
      title="Mi cuenta"
      action={
        <div className={styles.rowActions}>
          <button
            className={styles.primary}
            onClick={() =>
              open(
                "Actualizar mi cuenta",
                "cuenta",
                [
                  text("nombre", "Nombre", true),
                  text("apellido", "Apellidos", true),
                  text("telefono", "Teléfono"),
                ],
                {
                  nombre: data.usuario.nombre,
                  apellido: data.usuario.apellido,
                  telefono: data.usuario.telefono || "",
                },
                "PATCH",
              )
            }
          >
            Editar mi cuenta
          </button>
          <Link href="/password" className={styles.primary}>
            Cambiar contraseña
          </Link>
        </div>
      }
    >
      <dl className={styles.detailGrid}>
        {[
          ["Nombre", `${data.usuario.nombre} ${data.usuario.apellido}`],
          ["Correo", data.usuario.correo],
          ["CI", data.usuario.ci],
          ["Teléfono", data.usuario.telefono || "Sin registrar"],
          ["Perfil", data.usuario.rol],
          [
            "Sucursal",
            data.usuario.id_sucursal
              ? branchName(data.usuario.id_sucursal)
              : "Mis envíos",
          ],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
