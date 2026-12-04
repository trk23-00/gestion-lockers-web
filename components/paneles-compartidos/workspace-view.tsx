import { esAdministrador } from "@/lib/roles";
import type { ReactNode } from "react";
import type {
  DashboardData,
  Package,
  Client,
  Transfer,
  Document,
} from "./sgap-types";
import { debt, money } from "./sgap-types";
import PackageTable from "./ui/PackageTable";
import TransferTable from "./ui/TransferTable";
import type { Field, FormState, Action } from "./ui/FormDialog";
import { text, select, payers, methods } from "./ui/FormDialog";
import type { OperationView } from "./ui/OperationDetailDialog";

export type WorkspaceProps = {
  data: DashboardData;
  section: string;
  tab: string;
  tabTitle: string;
  branch: string;
  mutate: Action;
  navigate: (section: string, tab?: string) => void;
};
export function createWorkspaceView(
  { data, tab, tabTitle, branch, navigate }: WorkspaceProps,
  dialogs: {
    setForm: (form: FormState) => void;
    setDetail: (detail: Package | Document) => void;
    setQr: (qr: string) => void;
    setOperationDetail: (view: OperationView) => void;
  },
) {
  const { setForm, setDetail, setQr, setOperationDetail } = dialogs;
  const nivel = data.usuario.nivel,
    admin = esAdministrador(nivel),
    staffReception = admin || nivel === 2,
    storage = admin || nivel === 3,
    client = nivel === 4;
  const branchId =
    branch ||
    data.usuario.id_sucursal ||
    data.sucursales.find((b) => b.activa)?.id_sucursal ||
    "";
  const operationBranch =
    (admin ? data.usuario.id_sucursal_operativa : data.usuario.id_sucursal) ||
    "";
  const operationBranchName = data.sucursales.find(
    (b) => b.activa && b.id_sucursal === operationBranch,
  )?.nombre;
  const branchContext = (label: string) =>
    operationBranchName ? { label, name: operationBranchName } : undefined;
  const missingBranch = operationBranchName
    ? undefined
    : "Seleccione una sucursal activa en el Panel general para realizar esta operación.";
  const packages = data.paquetes.filter(
      (p) => !branch || p.id_sucursal_actual === branch,
    ),
    lockers = data.lockers.filter(
      (l) =>
        !(branch || (nivel === 2 && operationBranch)) ||
        l.id_sucursal === (branch || operationBranch),
    );
  const branchOptions = data.sucursales
    .filter(
      (b) => b.activa && (admin || b.id_sucursal === data.usuario.id_sucursal),
    )
    .map((b) => ({ value: b.id_sucursal, label: b.nombre }));
  const allBranches = data.sucursales
    .filter((b) => b.activa)
    .map((b) => ({ value: b.id_sucursal, label: b.nombre }));
  const branchName = (id: string) =>
    data.sucursales.find((b) => b.id_sucursal === id)?.nombre || "—";
  const code = (id: string) =>
    data.paquetes.find((p) => p.id_paquete === id)?.codigo ||
    data.movimientos.find((m) => m.id_paquete === id)?.paquete?.codigo ||
    `Paquete ${id}`;
  const clientName = (p: Package) =>
    data.clientes.find(
      (c) =>
        c.id_cliente ===
        p.detalle_documento.find((d) => d.tipo_documento === "recepcion")
          ?.documento.id_cliente,
    )?.persona.nombre ||
    p.detalle_documento.find((d) => d.tipo_documento === "recepcion")
      ?.nombre_destinatario ||
    "—";
  function open(
    title: string,
    resource: string,
    fields: Field[],
    initial: Record<string, unknown> = {},
    method: FormState["method"] = "POST",
    extras: Partial<FormState> = {},
  ) {
    setForm({ title, resource, fields, initial, method, ...extras });
  }
  function reception() {
    open(
      "Nueva recepción",
      "recepciones",
      [
        select("id_sucursal_destino", "Sucursal de destino", allBranches),
        text("cliente_nuevo", "Registrar un cliente nuevo", false, "checkbox"),
        text("cliente_nombre", "Nombre del cliente", true),
        text("cliente_ci", "CI del cliente", true),
        text("cliente_telefono", "Teléfono del cliente"),
        select(
          "id_cliente",
          "Cliente que deja los paquetes",
          data.clientes
            .filter((c) => c.persona.activo)
            .map((c) => ({
              value: c.id_cliente,
              label: `${c.persona.nombre} · ${c.persona.ci || "Sin CI"}`,
            })),
        ),
        text("observaciones", "Observaciones", false, "textarea"),
      ],
      { id_sucursal: operationBranch },
      "POST",
      {
        reception: true,
        branchContext: branchContext("Sucursal de origen"),
        blocked: missingBranch,
        help: "Un documento agrupa todos los paquetes de esta recepción. El pago anticipado registra el ingreso efectivo de dinero.",
      },
    );
  }
  const deliveryPackages = packages.filter(
    (p) =>
      ["recibido", "almacenado"].includes(p.estado) &&
      p.id_sucursal_actual === operationBranch &&
      p.detalle_documento.some(
        (d) =>
          d.tipo_documento === "recepcion" &&
          d.documento.id_sucursal_destino === operationBranch,
      ),
  );
  function delivery(p?: Package) {
    open(
      "Registrar entrega",
      "entregas",
      [
        text("ci_destinatario", "CI de quien recoge"),
        text("nombre_destinatario", "Nombre (opcional)"),
        text("telefono_destinatario", "Teléfono (opcional)"),
        text("observaciones", "Observaciones", false, "textarea"),
      ],
      {
        id_sucursal: operationBranch,
        paquetes: p ? [p.id_paquete] : [],
      },
      "POST",
      {
        blocked: missingBranch,
        branchContext: branchContext("Sucursal de entrega"),
        packageOptions: deliveryPackages,
        help: "Todos los paquetes deben pertenecer a la sucursal elegida y tener saldo cero. El sistema libera sus lockers al entregar.",
      },
    );
  }
  function payment(p: Package, refund = false) {
    open(
      refund ? "Devolución monetaria total" : "Registrar cobro completo",
      refund ? "devoluciones" : "cobros",
      [
        select(
          "pagador",
          refund ? "Receptor del dinero" : "Quién paga",
          payers,
        ),
        select("medio", "Medio de pago", methods),
        ...(refund
          ? [text("motivo", "Motivo de devolución", true, "textarea")]
          : []),
      ],
      {
        id_paquete: p.id_paquete,
        id_sucursal: operationBranch,
        pagador: refund ? "cliente" : "destinatario",
        medio: "efectivo",
      },
      "POST",
      {
        blocked: missingBranch,
        branchContext: branchContext("Sucursal de caja"),
        help: `${p.codigo} · ${refund ? "Se devuelve la totalidad del dinero cobrado. Esta operación no devuelve físicamente el paquete." : `Saldo mostrado: ${money(debt(p))}. Los recargos se recalculan al confirmar. Registre el cobro después de recibir el dinero.`}`,
      },
    );
  }
  function customer(c: Client) {
    open(
      "Editar cliente",
      "clientes",
      [
        text("nombre", "Nombre completo", true),
        text("ci", "CI"),
        text("correo", "Correo", false, "email"),
        text("telefono", "Teléfono"),
        text("observaciones", "Observaciones", false, "textarea"),
        ...(admin ? [text("activo", "Cliente activo", false, "checkbox")] : []),
      ],
      { id: c.id_cliente, ...c.persona, observaciones: c.observaciones },
      "PATCH",
      {
        help: "La ficha no crea una cuenta. El administrador puede habilitarla con Crear acceso. Si ya tiene cuenta, su nombre se modifica desde Mi cuenta y se conservan su CI y correo.",
      },
    );
  }
  function transfer() {
    open(
      "Despachar paquetes pendientes",
      "traslados",
      [
        select("id_sucursal_origen", "Sucursal de origen", allBranches),
        select("id_sucursal_destino", "Sucursal de destino", allBranches),
        text("observaciones", "Observaciones", false, "textarea"),
      ],
      {
        id_sucursal_origen: branch || data.usuario.id_sucursal || "",
        paquetes: [],
      },
      "POST",
      {
        packageOptions: data.paquetes.filter(
          (p) => p.estado === "pendiente_traslado",
        ),
      },
    );
  }
  async function packageDetail(p: Package) {
    setQr("");
    setDetail(p);
    const QRCode = (await import("qrcode")).default;
    setQr(await QRCode.toDataURL(p.codigo, { width: 180, margin: 1 }));
  }
  function packageTable(
    rows: Package[],
    action?: (item: Package) => ReactNode,
  ) {
    return (
      <PackageTable
        rows={rows}
        admin={admin}
        clientName={clientName}
        onDetail={packageDetail}
        action={action}
      />
    );
  }
  const scopedTransfers = data.traslados.filter(
    (t) =>
      !branch ||
      t.id_sucursal_origen === branch ||
      t.id_sucursal_destino === branch,
  );
  function transferTable(rows: Transfer[], mode: "none" | "receive" = "none") {
    return (
      <TransferTable
        rows={rows}
        mode={mode}
        admin={admin}
        storage={storage}
        branchName={branchName}
        open={open}
      />
    );
  }
  return {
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
    deliveryPackages,
    navigate,
    packageDetail,
    packageTable,
    tab,
    tabTitle,
    branch,
    setDetail,
    open,
    payment,
    setOperationDetail,
    branchName,
    storage,
    branchOptions,
    branchId,
    transfer,
    transferTable,
    code,
    customer,
    allBranches,
  };
}

export type WorkspaceView = ReturnType<typeof createWorkspaceView>;
