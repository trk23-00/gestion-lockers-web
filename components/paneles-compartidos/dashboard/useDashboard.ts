import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { panelPorNivel, rutaPanel, type PanelRole } from "@/lib/paneles";
import type { DashboardData } from "../sgap-types";
import { navigation, tabLabel } from "../sgap-navigation";

const legacyTransferViews: Record<string, string> = {
  Preparación: "Pendientes",
  Despachos: "Pendientes",
  Recepciones: "En curso",
  "Crear traslado": "Pendientes",
  Despacho: "En curso",
  Despachar: "Pendientes",
  Editar: "En curso",
};
const legacyStorageViews: Record<string, string> = {
  Ocupación: "Nuevo locker",
  Reubicaciones: "Por ubicar",
  "Ubicación de paquetes": "Por ubicar",
  "Administración de lockers": "Actualizar lockers",
};
const legacyPaymentViews: Record<string, string> = {
  "Por cobrar": "Registrar cobro",
  Cobros: "Cobros realizados",
  Devoluciones: "Corregir pagos",
};
const legacyReceptionViews: Record<string, string> = {
  "Nueva recepción": "Nuevo Registro",
  "Documentos registrados": "Paquetes registrados",
  Documentos: "Paquetes registrados",
  "Corregir recepción": "Corregir registro",
  Recepción: "Nuevo Registro",
};

export function useDashboard(role: PanelRole) {
  const router = useRouter();
  const modules = navigation(role);
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [section, setSection] = useState("general");
  const [tab, setTab] = useState("");
  const [switchingBranch, setSwitchingBranch] = useState(false);
  const activeBranch =
    role === "administrador" ? data?.usuario.id_sucursal_operativa || "" : "";
  const operationalSection = ["recepcion", "entregas", "pagos"].includes(
    section,
  );
  const selectsActiveBranch = role === "administrador" && section === "general";
  const branch = selectsActiveBranch || operationalSection ? activeBranch : "";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const current = modules.find((m) => m.id === section);
  const activeTabLabel = tabLabel(current, tab || current?.tabs[0] || "");
  const title =
    section === "cuenta"
      ? "Mi cuenta"
      : current?.submenu && section !== "usuarios"
        ? `${current.label} / ${activeTabLabel}`
        : section === "usuarios"
          ? activeTabLabel || "Usuarios"
          : current?.label || "Panel general";
  const refresh = useCallback(async () => {
    const res = await fetch("/api/sgap/datos", { cache: "no-store" });
    const result = await res.json();
    if (res.status === 401) {
      router.replace("/login");
      throw new Error(result.message);
    }
    if (!res.ok)
      throw new Error(result.message || "No se pudo cargar la información.");
    if (panelPorNivel[result.usuario.nivel] !== role) {
      router.replace(rutaPanel(result.usuario.nivel));
      return;
    }
    setData(result);
    setError("");
  }, [role, router, setData, setError]);
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve()
      .then(refresh)
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refresh]);
  useEffect(() => {
    queueMicrotask(() => {
      if (current?.submenu)
        setExpanded((value) => ({ ...value, [section]: true }));
    });
  }, [current?.submenu, section]);
  useEffect(() => {
    const sync = () => {
      const p = new URLSearchParams(window.location.search);
      const requestedId = p.get("seccion") || "general";
      const requestedTab = p.get("vista") || "";
      const id =
        requestedId === "recepcion" && requestedTab === "Entregas"
          ? "entregas"
          : requestedId;
      const wanted =
        id === "recepcion"
          ? legacyReceptionViews[requestedTab] || requestedTab
          : id === "usuarios" &&
                ["Personal", "Clientes", "Cargos y accesos"].includes(
                  requestedTab,
                )
              ? "Usuarios registrados"
              : id === "pagos"
                ? legacyPaymentViews[requestedTab] || requestedTab
                : id === "almacenes"
                  ? legacyStorageViews[requestedTab] || requestedTab
                  : id === "traslados" && role !== "empleado"
                    ? legacyTransferViews[requestedTab] || requestedTab
                    : requestedTab;
      const mod = navigation(role).find((m) => m.id === id);
      setSection(mod ? id : id === "cuenta" ? "cuenta" : "general");
      setTab(mod?.tabs.includes(wanted) ? wanted : mod?.tabs[0] || "");
    };
    queueMicrotask(sync);
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [role]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(id);
  }, [notice]);
  function navigate(id: string, wanted?: string) {
    const m = modules.find((x) => x.id === id);
    const nextTab =
      wanted && m?.tabs.includes(wanted) ? wanted : m?.tabs[0] || "";
    setSection(id);
    setTab(nextTab);
    setMobileOpen(false);
    const p = new URLSearchParams({ seccion: id });
    if (nextTab) p.set("vista", nextTab);
    window.history.pushState(null, "", `${window.location.pathname}?${p}`);
    document.getElementById("workspace")?.focus();
  }
  async function mutate(
    resource: string,
    method: string,
    body: Record<string, unknown>,
  ) {
    let res: Response;
    try {
      res = await fetch(`/api/sgap/${resource}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error(
        "No hay conexión. Compruebe la red y vuelva a intentarlo.",
      );
    }
    const result = await res.json();
    if (!res.ok) throw new Error(result.message || "No se pudo guardar.");
    setNotice(result.message);
    // El fallo de lectura no debe invitar a repetir una operación confirmada.
    try {
      await refresh();
    } catch {
      setError(
        "El cambio se guardó. No se pudo actualizar la vista; pulse Actualizar.",
      );
    }
  }
  async function setBranch(value: string) {
    if (!selectsActiveBranch || !value) return;
    setSwitchingBranch(true);
    try {
      await mutate("sucursal_operativa", "PATCH", { id_sucursal: value });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo cambiar de sucursal.",
      );
    } finally {
      setSwitchingBranch(false);
    }
  }

  async function logout() {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    if (res.ok) {
      router.replace("/login");
      router.refresh();
    } else setError("No se pudo cerrar la sesión. Inténtelo nuevamente.");
  }

  function retryLoad() {
    setLoading(true);
    refresh()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }

  function toggleSection(id: string) {
    setExpanded((value) => ({ ...value, [id]: !value[id] }));
  }

  return {
    modules,
    data,
    error,
    notice,
    loading,
    section,
    tab,
    branch,
    setBranch,
    selectsActiveBranch,
    needsActiveBranch:
      role === "administrador" && operationalSection && !activeBranch,
    switchingBranch,
    mobileOpen,
    setMobileOpen,
    expanded,
    current,
    activeTabLabel,
    title,
    navigate,
    mutate,
    logout,
    retryLoad,
    refreshData: refresh,
    toggleSection,
  };
}
