import Link from "next/link";
import { NIVEL_SUPERADMINISTRADOR } from "@/lib/roles";
import type { Client, Staff } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Table from "../ui/Table";
import Card from "../ui/Card";
import { text, select } from "../ui/FormDialog";
import type { WorkspaceView } from "../workspace-view";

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
  const { tab, data, branch, branchName, customer, nivel, open, allBranches } =
    workspace;
  const superAdmin = nivel === NIVEL_SUPERADMINISTRADOR;
  function createCustomerAccess(c: Client) {
    const parts = c.persona.nombre.trim().split(/\s+/);
    open(
      "Crear acceso de cliente",
      "clientes",
      [
        text("nombre", "Nombre", true),
        text("apellido", "Apellidos (si corresponde)"),
        { ...text("ci", "CI", true), readOnly: !!c.persona.ci },
        text("correo", "Correo de acceso", true, "email"),
        {
          ...text("password", "Contraseña inicial", true, "password"),
          help: "Al menos 8 caracteres. Entregue estas credenciales al cliente por su canal habitual.",
        },
      ],
      {
        id: c.id_cliente,
        accion: "crear_cuenta",
        nombre: parts[0] || "",
        apellido: parts.slice(1).join(" "),
        correo: c.persona.correo || "",
        ci: c.persona.ci || "",
      },
      "PATCH",
      {
        help: "Habilita una cuenta vinculada a esta ficha y a su historial. Verifique la identidad del cliente antes de crearla.",
      },
    );
  }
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
  if (tab === "Nuevo usuario")
    return (
      <>
        <div className={styles.twoColumns}>
          <Card
            title="Crear cuenta de empleado"
            action={
              <Link href="/registerEmpleado" className={styles.primary}>
                Registrar empleado
              </Link>
            }
          >
            <p className={styles.muted}>
              Registre al personal que utilizará el sistema y asigne su cargo y
              sucursal.
              {superAdmin
                ? " También puede crear cuentas de administrador."
                : " La creación de administradores corresponde al SuperAdministrador."}
            </p>
          </Card>
          <Card
            title="Crear cuenta de cliente"
            action={
              <Link href="/registerCliente" className={styles.primary}>
                Registrar cliente
              </Link>
            }
          >
            <p className={styles.muted}>
              Cree una cuenta para un cliente nuevo. Su perfil quedará
              disponible para relacionarlo con sus paquetes.
            </p>
          </Card>
        </div>
        <Card title="Crear acceso a un cliente registrado">
          <p className={styles.muted}>
            Habilite el acceso al sistema para un cliente que ya tiene una
            ficha, sin duplicar su información ni su historial.
          </p>
          <Table
            rows={data.clientes.filter((c) => !c.persona.usuario)}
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
            actions={(c) => (
              <button
                className={styles.textButton}
                disabled={!c.persona.activo}
                onClick={() => createCustomerAccess(c)}
              >
                Crear acceso
              </button>
            )}
            empty="Todos los clientes registrados ya tienen una cuenta de acceso."
          />
        </Card>
      </>
    );
  else if (tab === "Usuarios registrados")
    return (
      <>
        <Card title="Personal registrado">
          <Table
            rows={data.personal.filter(
              (s) => !branch || s.persona.empleado.id_sucursal === branch,
            )}
            rowKey={(s) => String(s.id)}
            columns={[
              { title: "Nombre", value: (s) => `${s.nombre} ${s.apellido}` },
              { title: "CI", value: (s) => s.ci },
              { title: "Correo", value: (s) => s.correo },
              { title: "Cargo", value: (s) => s.rol.nombre_rol },
              {
                title: "Sucursal",
                value: (s) => branchName(s.persona.empleado.id_sucursal),
              },
              {
                title: "Estado",
                value: (s) => (s.activo ? "Activo" : "Inactivo"),
              },
            ]}
          />
        </Card>
        <Card title="Clientes registrados">
          <Table
            rows={data.clientes}
            rowKey={(c) => c.id_cliente}
            columns={[
              { title: "Cliente", value: (c) => c.persona.nombre },
              { title: "CI", value: (c) => c.persona.ci || "—" },
              { title: "Teléfono", value: (c) => c.persona.telefono || "—" },
              { title: "Correo", value: (c) => c.persona.correo || "—" },
              {
                title: "Acceso al sistema",
                value: (c) => (c.persona.usuario ? "Con cuenta" : "Sin cuenta"),
              },
              {
                title: "Estado",
                value: (c) => (c.persona.activo ? "Activo" : "Inactivo"),
              },
            ]}
          />
        </Card>
        <RolesPermissions />
      </>
    );
  else if (tab === "Actualizar usuario")
    return (
      <>
        <Card title="Actualizar datos del personal">
          <Table
            rows={data.personal.filter(
              (s) => !branch || s.persona.empleado.id_sucursal === branch,
            )}
            rowKey={(s) => String(s.id)}
            columns={[
              { title: "Nombre", value: (s) => `${s.nombre} ${s.apellido}` },
              { title: "Correo", value: (s) => s.correo },
              { title: "Cargo", value: (s) => s.rol.nombre_rol },
              {
                title: "Sucursal",
                value: (s) => branchName(s.persona.empleado.id_sucursal),
              },
              {
                title: "Estado",
                value: (s) => (s.activo ? "Activo" : "Inactivo"),
              },
            ]}
            actions={(s) => (
              <button
                className={styles.textButton}
                onClick={() => staffForm(s)}
                disabled={s.rol.nivel === 5 && !superAdmin}
              >
                Editar
              </button>
            )}
          />
        </Card>
        <Card title="Actualizar datos de clientes">
          <Table
            rows={data.clientes}
            rowKey={(c) => c.id_cliente}
            columns={[
              { title: "Cliente", value: (c) => c.persona.nombre },
              { title: "CI", value: (c) => c.persona.ci || "—" },
              { title: "Teléfono", value: (c) => c.persona.telefono || "—" },
              { title: "Correo", value: (c) => c.persona.correo || "—" },
              {
                title: "Acceso",
                value: (c) => (c.persona.usuario ? "Con cuenta" : "Sin cuenta"),
              },
              {
                title: "Estado",
                value: (c) => (c.persona.activo ? "Activo" : "Inactivo"),
              },
            ]}
            actions={(c) => (
              <button className={styles.textButton} onClick={() => customer(c)}>
                Editar
              </button>
            )}
          />
        </Card>
        <p className={styles.muted}>
          Las cuentas y fichas no se eliminan. Para retirar el acceso de un
          usuario, utilice la opción de desactivación del formulario de edición.
        </p>
      </>
    );
  else
    return (
      <Card title="Usuarios">
        <p className={styles.muted}>
          Seleccione una opción del menú Usuarios para crear, consultar o
          actualizar cuentas y fichas del sistema.
        </p>
      </Card>
    );
}
