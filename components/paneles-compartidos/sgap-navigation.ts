import { type PanelRole } from "@/lib/paneles";

export type DashboardSection = {
  id: string;
  label: string;
  icon: string;
  group: string;
  // Las claves de tabs se usan en la URL y en las condiciones de cada vista.
  tabs: string[];
  tabLabels?: Record<string, string>;
  submenu?: boolean;
  description: string;
};

const sections: Record<string, DashboardSection> = {
  general: {
    id: "general",
    label: "Panel general",
    icon: "imgSvg1.svg",
    group: "GENERAL",
    tabs: [],
    description: "La información que necesitas para continuar tu jornada.",
  },
  recepcion: {
    id: "recepcion",
    submenu: true,
    label: "Registrar Paquetes",
    icon: "imgSvg.svg",
    group: "OPERACIÓN",
    tabs: ["Nuevo Registro", "Paquetes registrados", "Corregir registro"],
    description:
      "Registra paquetes, consulta sus documentos y corrige los datos permitidos.",
  },
  entregas: {
    id: "entregas",
    submenu: true,
    label: "Entrega",
    icon: "imgSvg3.svg",
    group: "OPERACIÓN",
    tabs: ["Registrar entrega", "Documentos registrados", "Corregir entrega"],
    description:
      "Registra entregas, consulta documentos y corrige los datos del retiro.",
  },
  almacenes: {
    id: "almacenes",
    submenu: true,
    label: "Almacenes y lockers",
    icon: "imgSvg2.svg",
    group: "OPERACIÓN",
    tabs: ["Nuevo locker", "Por ubicar", "Actualizar lockers"],
    description:
      "Consulta la disponibilidad y organiza las ubicaciones de los paquetes.",
  },
  traslados: {
    id: "traslados",
    submenu: true,
    label: "Control de envios",
    icon: "imgSvg3.svg",
    group: "OPERACIÓN",
    tabs: ["Pendientes", "En curso", "Finalizados", "Historial"],
    description:
      "Despacha paquetes pendientes y confirma su llegada a la sucursal de destino.",
  },
  pagos: {
    id: "pagos",
    submenu: true,
    label: "Pagos",
    icon: "imgSvg4.svg",
    group: "GESTIÓN",
    tabs: ["Registrar cobro", "Cobros realizados", "Corregir pagos", "Tarifas"],
    description:
      "Registra cobros, consulta el historial y corrige las operaciones de pago.",
  },
  usuarios: {
    id: "usuarios",
    submenu: true,
    label: "Gestión Usuarios",
    icon: "imgSvg5.svg",
    group: "GESTIÓN",
    tabs: ["Nuevo usuario", "Usuarios registrados", "Actualizar usuario"],
    description: "Administra clientes, personal y accesos al sistema.",
  },
  clientes: {
    id: "clientes",
    label: "Clientes",
    icon: "imgSvg5.svg",
    group: "GESTIÓN",
    tabs: ["Directorio", "Historial"],
    description:
      "Consulta los datos de contacto y los paquetes de cada cliente.",
  },
  notificaciones: {
    id: "notificaciones",
    submenu: true,
    label: "Notificaciones",
    icon: "imgSvg6.svg",
    group: "GESTIÓN",
    tabs: ["Crear notificación", "Editar", "Por realizar", "Realizadas"],
    description:
      "Registra los avisos realizados cuando existe un teléfono del destinatario.",
  },
  reportes: {
    id: "reportes",
    submenu: true,
    label: "Reportes",
    icon: "imgSvg7.svg",
    group: "GESTIÓN",
    tabs: ["Operación", "Ocupación", "Traslados", "Caja"],
    description:
      "Consulta los resultados de la operación y exporta la información.",
  },
  paquetes: {
    id: "paquetes",
    label: "Mis paquetes",
    icon: "imgSvg.svg",
    group: "MI ACTIVIDAD",
    tabs: ["Activos", "Historial", "Traslados"],
    description:
      "Sigue tus paquetes y consulta su ubicación y sus movimientos.",
  },
};

export function tabLabel(section: DashboardSection | undefined, tab: string) {
  return section?.tabLabels?.[tab] ?? tab;
}

export function navigation(role: PanelRole): DashboardSection[] {
  const ids =
    role === "administrador"
      ? [
          "general",
          "recepcion",
          "entregas",
          "almacenes",
          "traslados",
          "pagos",
          "usuarios",
          "notificaciones",
          "reportes",
        ]
      : role === "empleado"
        ? [
            "general",
            "recepcion",
            "entregas",
            "pagos",
            "almacenes",
            "traslados",
            "usuarios",
          ]
        : role === "almacenes"
          ? ["general", "almacenes", "traslados", "usuarios"]
          : ["general", "paquetes", "pagos", "notificaciones"];

  return ids.map((id) => {
    const item = { ...sections[id], tabs: [...sections[id].tabs] };

    if (role === "empleado" && id === "pagos") item.group = "OPERACIÓN";

    if (role === "empleado" && id === "almacenes")
      item.tabs = ["Disponibilidad", "Por ubicar"];
    if (role === "empleado" && id === "traslados")
      item.tabs = ["En curso", "Historial"];
    if (role === "almacenes" && id === "almacenes")
      item.tabs = item.tabs.filter((t) => t !== "Sucursales");
    if (role === "cliente" && id === "pagos") {
      item.label = "Mis pagos";
      item.tabs = ["Pendientes", "Realizados"];
      item.description =
        "Consulta tus saldos y el historial de pagos de tus paquetes.";
    }
    if (role === "cliente" && id === "notificaciones") {
      item.label = "Mis notificaciones";
      item.tabs = ["Recibidas"];
      item.description =
        "Consulta los recordatorios que se realizaron para tus paquetes.";
    }
    return item;
  });
}
