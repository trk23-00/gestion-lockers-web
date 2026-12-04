"use client";

import { BranchFilterContext } from "./ListFilters";
import { useEffect, useState } from "react";
import type { Package, Document } from "./sgap-types";
import FormDialog from "./ui/FormDialog";
import type { FormState } from "./ui/FormDialog";
import DetailDialog from "./ui/DetailDialog";
import OperationDetailDialog from "./ui/OperationDetailDialog";
import type { OperationView } from "./ui/OperationDetailDialog";
import { createWorkspaceView } from "./workspace-view";
import VistaGeneral from "./vistas/VistaGeneral";
import VistaRecepcion from "./vistas/VistaRecepcion";
import VistaEntregas from "./vistas/VistaEntregas";
import VistaAlmacenes from "./vistas/VistaAlmacenes";
import VistaTraslados from "./vistas/VistaTraslados";
import VistaPagos from "./vistas/VistaPagos";
import VistaUsuarios from "./vistas/VistaUsuarios";
import VistaClientes from "./vistas/VistaClientes";
import VistaNotificaciones from "./vistas/VistaNotificaciones";
import VistaReportes from "./vistas/VistaReportes";
import VistaCuenta from "./vistas/VistaCuenta";
import VistaPaquetes from "./vistas/VistaPaquetes";
import type { WorkspaceProps } from "./workspace-view";

const views: Record<string, typeof VistaPaquetes> = {
  general: VistaGeneral,
  recepcion: VistaRecepcion,
  entregas: VistaEntregas,
  almacenes: VistaAlmacenes,
  traslados: VistaTraslados,
  pagos: VistaPagos,
  usuarios: VistaUsuarios,
  clientes: VistaClientes,
  notificaciones: VistaNotificaciones,
  reportes: VistaReportes,
  cuenta: VistaCuenta,
  paquetes: VistaPaquetes,
};

export default function Workspace(props: WorkspaceProps) {
  const { data, section, tab, mutate } = props;
  const branchLookup = Object.fromEntries(
    data.sucursales.map((b) => [b.id_sucursal, b.nombre]),
  );
  const [form, setForm] = useState<FormState | null>(null);
  const [detail, setDetail] = useState<Package | Document | null>(null);
  const [qr, setQr] = useState("");
  const [operationDetail, setOperationDetail] = useState<OperationView | null>(
    null,
  );
  const workspace = createWorkspaceView(props, {
    setForm,
    setDetail,
    setQr,
    setOperationDetail,
  });
  useEffect(() => {
    if (section === "recepcion" && tab === "Nuevo Registro" && !form) {
      workspace.reception();
    }
  }, [section, tab, form]);
  const viewId =
    section === "paquetes" && tab === "Traslados" ? "traslados" : section;
  const View = views[viewId] ?? VistaPaquetes;
  return (
    <BranchFilterContext.Provider value={branchLookup}>
      <View workspace={workspace} />
      {operationDetail && (
        <OperationDetailDialog
          view={operationDetail}
          close={() => setOperationDetail(null)}
        />
      )}
      {form && (
        <FormDialog
          key={`${form.resource}-${form.title}`}
          form={form}
          data={data}
          close={() => setForm(null)}
          mutate={mutate}
          inline={Boolean(form.reception)}
        />
      )}
      {detail && (
        <DetailDialog
          detail={detail}
          qr={qr}
          data={data}
          close={() => {
            setDetail(null);
            setQr("");
          }}
        />
      )}
    </BranchFilterContext.Provider>
  );
}
