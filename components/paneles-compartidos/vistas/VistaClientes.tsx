import Link from "next/link";
import styles from "../UserDashboard.module.css";
import Table from "../ui/Table";
import Card from "../ui/Card";
import type { WorkspaceView } from "../workspace-view";

export default function VistaClientes({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const { tab, packageTable, packages, staffReception, data, customer } =
    workspace;

  if (tab === "Historial")
    return (
      <Card title="Historial de paquetes por cliente">
        {packageTable(packages)}
      </Card>
    );
  else
    return (
      <Card
        title="Directorio de clientes"
        action={
          staffReception && (
            <Link href="/registerCliente" className={styles.primary}>
              Nuevo cliente
            </Link>
          )
        }
      >
        <Table
          rows={data.clientes}
          rowKey={(c) => c.id_cliente}
          columns={[
            { title: "Cliente", value: (c) => c.persona.nombre },
            { title: "CI", value: (c) => c.persona.ci || "—" },
            { title: "Teléfono", value: (c) => c.persona.telefono || "—" },
            { title: "Correo", value: (c) => c.persona.correo || "—" },
            {
              title: "Estado",
              value: (c) => (c.persona.activo ? "Activo" : "Inactivo"),
            },
          ]}
          actions={
            staffReception
              ? (c) => (
                  <button
                    className={styles.textButton}
                    onClick={() => customer(c)}
                  >
                    Editar
                  </button>
                )
              : undefined
          }
        />
      </Card>
    );
}
