import { NIVEL_SUPERADMINISTRADOR } from "@/lib/roles";
import type { Client, Staff } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Table, { type Column } from "../ui/Table";
import Card from "../ui/Card";
import { text, select } from "../ui/FormDialog";
import type { WorkspaceView } from "../workspace-view";
import FormularioUsuario from "./FormularioUsuario";

type UnifiedUser = {
  key: string;
  type: "Personal" | "Cliente";
  name: string;
  ci: string;
  phone: string;
  email: string;
  role: string;
  branch: string;
  access: string;
  active: boolean;
  source: Staff | Client;
};

function RolesPermissions() {
  return (
    <details className={styles.listFilters}>
      <summary>Cargos y accesos</summary>
      <Card title="Permisos por cargo">
        <Table
          rows={[
            {
              cargo: "SuperAdministrador",
              alcance: "Todas las sucursales",
              tareas:
                "Mismas operaciones del administrador; además, crea y promueve administradores. Cuenta reservada a admin@lockers.local.",
            },
            {
              cargo: "Administrador",
              alcance: "Todas las sucursales",
              tareas:
                "Recepción, entrega, ubicaciones, traslados, cuentas, caja, avisos y reportes; crea clientes y empleados, sin crear ni promover administradores",
            },
            {
              cargo: "Recepcionista",
              alcance: "Su sucursal",
              tareas:
                "Registrar recepción, cobros completos y entregas; corregir o anular entregas y cobros de su sucursal; crear y editar fichas de clientes; consultar lockers y traslados",
            },
            {
              cargo: "Almacenero",
              alcance: "Su sucursal",
              tareas:
                "Administrar lockers, ubicar paquetes, preparar y despachar traslados, recibir paquetes; consultar clientes vinculados",
            },
            {
              cargo: "Cliente",
              alcance: "Sus propios envíos",
              tareas:
                "Seguimiento, consulta de pagos, leer y ocultar sus avisos, actualizar su cuenta",
            },
          ]}
          rowKey={(r) => r.cargo}
          columns={[
            { title: "Cargo", value: (r) => r.cargo },
            { title: "Alcance", value: (r) => r.alcance },
            { title: "Acceso", value: (r) => r.tareas },
          ]}
        />
        <p className={styles.muted}>
          Los cargos representan reglas del prototipo. Se aplican también en el
          servidor.
        </p>
      </Card>
    </details>
  );
}

export default function VistaUsuarios({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const { tab, data, branchName, customer, nivel, open, allBranches } =
    workspace;
  const superAdmin = nivel === NIVEL_SUPERADMINISTRADOR;
  const esAdministrador = nivel === 1 || superAdmin;

  function staffForm(s: Staff) {
    open(
      "Editar empleado",
      "personal",
      [
        text("nombre", "Nombre", true),
        text("apellido", "Apellidos", true),
        text("ci", "CI", true),
        {
          ...text("correo", "Correo", true, "email"),
          readOnly: s.rol.nivel === 5,
        },
        text("telefono", "Teléfono"),
        select("nivel", "Cargo", [
          ...(s.rol.nivel === 5
            ? [{ value: "5", label: "SuperAdministrador" }]
            : []),
          ...(s.rol.nivel !== 5 && (superAdmin || s.rol.nivel === 1)
            ? [{ value: "1", label: "Administrador" }]
            : []),
          ...(s.rol.nivel !== 5
            ? [
                { value: "2", label: "Recepcionista" },
                { value: "3", label: "Almacenero" },
              ]
            : []),
        ]),
        select("id_sucursal", "Sucursal", allBranches),
        {
          ...text("password", "Nueva contraseña (opcional)", false, "password"),
          help: "Al menos 8 caracteres.",
        },
        ...(s.rol.nivel === 5
          ? []
          : [text("activo", "Cuenta activa", false, "checkbox")]),
      ],
      {
        ...s,
        id: s.id,
        nivel: String(s.rol.nivel),
        id_sucursal: s.persona.empleado.id_sucursal,
      },
      "PATCH",
    );
  }

  const rows: UnifiedUser[] = [
    ...(esAdministrador ? data.personal : []).map((s) => ({
      key: `personal-${s.id}`,
      type: "Personal" as const,
      name: `${s.nombre} ${s.apellido}`.trim() || "-",
      ci: s.ci || "-",
      phone: s.telefono || "-",
      email: s.correo || "-",
      role: s.rol?.nombre_rol || "-",
      branch: branchName(s.persona.empleado.id_sucursal) || "-",
      access: "Con cuenta",
      active: s.activo,
      source: s,
    })),
    ...data.clientes.map((c) => ({
      key: `cliente-${c.id_cliente}`,
      type: "Cliente" as const,
      name: c.persona.nombre || "-",
      ci: c.persona.ci || "-",
      phone: c.persona.telefono || "-",
      email: c.persona.correo || "-",
      role: "Cliente",
      branch: "-",
      access: c.persona.usuario ? "Con cuenta" : "Sin cuenta",
      active: c.persona.activo,
      source: c,
    })),
  ];

  const columns: Column<UnifiedUser>[] = [
    { title: "Tipo", value: (u) => u.type, search: (u) => u.type },
    { title: "Nombre", value: (u) => u.name, search: (u) => u.name },
    { title: "CI", value: (u) => u.ci, search: (u) => u.ci },
    { title: "Teléfono", value: (u) => u.phone, search: (u) => u.phone },
    { title: "Correo", value: (u) => u.email, search: (u) => u.email },
    { title: "Cargo", value: (u) => u.role, search: (u) => u.role },
    { title: "Sucursal", value: (u) => u.branch, search: (u) => u.branch },
    { title: "Acceso", value: (u) => u.access, search: (u) => u.access },
    {
      title: "Estado",
      value: (u) => (u.active ? "Activo" : "Inactivo"),
      search: (u) => (u.active ? "Activo" : "Inactivo"),
    },
  ];

  if (tab === "Nuevo usuario") {
    return <FormularioUsuario workspace={workspace} />;
  }

  if (tab === "Usuarios registrados") {
    return (
      <>
        <Card title="Usuarios registrados">
          <Table
            rows={rows}
            columns={columns}
            rowKey={(user) => user.key}
            empty="No hay usuarios registrados para mostrar."
          />
        </Card>
        {esAdministrador && <RolesPermissions />}
      </>
    );
  }

  if (tab === "Actualizar usuario") {
    return (
      <>
        <Card title="Actualizar usuario">
          <Table
            rows={rows}
            columns={columns}
            rowKey={(user) => user.key}
            empty="No hay usuarios disponibles para actualizar."
            actions={(user) =>
              user.type === "Personal" ? (
                <button
                  className={styles.secondary}
                  onClick={() => staffForm(user.source as Staff)}
                  disabled={
                    !esAdministrador ||
                    ((user.source as Staff).rol.nivel === 5 && !superAdmin)
                  }
                >
                  Actualizar usuario
                </button>
              ) : (
                <button
                  className={styles.secondary}
                  onClick={() => customer(user.source as Client)}
                >
                  Actualizar usuario
                </button>
              )
            }
          />
        </Card>
        <p className={styles.muted}>
          Las cuentas y fichas no se eliminan. Para retirar el acceso de un
          usuario, utilice la opción de desactivación del formulario de edición.
        </p>
      </>
    );
  }

  return (
    <Card title="Gestión Usuarios">
      <p className={styles.muted}>
        Seleccione una opción del menú Gestión Usuarios para crear, consultar o
        actualizar cuentas y fichas del sistema.
      </p>
    </Card>
  );
}
