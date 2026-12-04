import { ListFilters, useListFilters } from "../ListFilters";
import type { Package, Locker } from "../sgap-types";
import { sizeName } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Table from "../ui/Table";
import Card from "../ui/Card";
import { text, select, sizes } from "../ui/FormDialog";
import type { WorkspaceView } from "../workspace-view";

export default function VistaAlmacenes({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const {
    tab,
    tabTitle,
    packageTable,
    packages,
    storage,
    admin,
    lockers,
    open,
    data,
    packageDetail,
    branchOptions,
    branchId,
  } = workspace;
  const canManage = (branch: string | null) =>
    storage && (admin || branch === data.usuario.id_sucursal);
  const lockerListing = useListFilters(lockers, [
    { title: "Locker", value: (l) => l.codigo },
    { title: "Sucursal", value: (l) => l.sucursal.nombre },
    { title: "Tamaño", value: (l) => sizeName(l.tamanio) },
    {
      title: "Estado",
      value: (l) =>
        !l.habilitado
          ? "Deshabilitado"
          : l.paquete
            ? "Ocupado"
            : l.reserva
              ? "Reservado"
              : "Disponible",
    },
  ]);
  function locate(p: Package) {
    open(
      p.id_locker ? "Reubicar paquete" : "Asignar locker",
      "ubicaciones",
      [
        select(
          "id_locker",
          "Locker compatible",
          data.lockers
            .filter(
              (l) =>
                l.id_sucursal === p.id_sucursal_actual &&
                l.habilitado &&
                !l.reserva &&
                (!l.paquete || l.paquete.id_paquete === p.id_paquete) &&
                l.tamanio >= p.tamanio,
            )
            .map((l) => ({
              value: l.id_locker,
              label: `${l.codigo} · ${sizeName(l.tamanio)}`,
            })),
          false,
        ),
      ],
      { id: p.id_paquete, id_locker: p.id_locker || "" },
      "PATCH",
      {
        help: "Deje el locker vacío para retirar la ubicación. El paquete permanece en la sucursal.",
      },
    );
  }
  function lockerForm(l?: Locker) {
    open(
      l ? "Editar locker" : "Nuevo locker",
      "lockers",
      [
        select("id_sucursal", "Sucursal", branchOptions),
        text("codigo", "Código del locker", true),
        select("tamanio", "Tamaño", sizes),
        text("habilitado", "Habilitado", false, "checkbox"),
      ],
      l
        ? {
            id: l.id_locker,
            id_sucursal: l.id_sucursal,
            codigo: l.codigo,
            tamanio: String(l.tamanio),
            habilitado: l.habilitado,
          }
        : {
            id_sucursal: admin
              ? (branchOptions.find(
                  (b) => b.label === lockerListing.selected.Sucursal,
                )?.value ?? branchId)
              : data.usuario.id_sucursal,
            tamanio: "1",
            habilitado: true,
          },
      l ? "PATCH" : "POST",
    );
  }
  if (["Por ubicar", "Reubicaciones", "Ubicación de paquetes"].includes(tab))
    return (
      <Card title={tabTitle}>
        {packageTable(
          packages.filter((p) => ["recibido", "almacenado"].includes(p.estado)),
          storage
            ? (p) =>
                canManage(p.id_sucursal_actual) && (
                  <button
                    className={styles.textButton}
                    onClick={() => locate(p)}
                  >
                    {p.id_locker ? "Reubicar" : "Asignar locker"}
                  </button>
                )
            : undefined,
        )}
      </Card>
    );
  else
    return (
      <>
        <div className={styles.legend}>
          <span>
            <i className={styles.freeDot} />
            Disponible:{" "}
            {
              lockers.filter((l) => l.habilitado && !l.reserva && !l.paquete)
                .length
            }
          </span>
          <span>
            <i className={styles.occupiedDot} />
            Ocupado: {lockers.filter((l) => l.paquete).length}
          </span>
          <span>
            <i className={styles.reservedDot} />
            Reservado: {lockers.filter((l) => l.reserva).length}
          </span>
          <span>
            <i className={styles.disabledDot} />
            Deshabilitado: {lockers.filter((l) => !l.habilitado).length}
          </span>
        </div>
        <Card
          title={
            tab === "Actualizar lockers"
              ? "Actualizar lockers"
              : tab === "Nuevo locker"
                ? "Nuevo locker"
                : "Disponibilidad de lockers"
          }
          action={
            storage &&
            tab === "Nuevo locker" && (
              <button className={styles.primary} onClick={() => lockerForm()}>
                Nuevo locker
              </button>
            )
          }
        >
          {tab === "Actualizar lockers" ? (
            <Table
              rows={lockers}
              rowKey={(l) => l.id_locker}
              columns={[
                { title: "Locker", value: (l) => l.codigo },
                { title: "Sucursal", value: (l) => l.sucursal.nombre },
                { title: "Tamaño", value: (l) => sizeName(l.tamanio) },
                {
                  title: "Estado",
                  value: (l) =>
                    !l.habilitado
                      ? "Deshabilitado"
                      : l.paquete
                        ? "Ocupado"
                        : l.reserva
                          ? "Reservado"
                          : "Disponible",
                },
              ]}
              actions={(l) => (
                <>
                  <button
                    className={styles.textButton}
                    disabled={
                      Boolean(l.paquete || l.reserva) ||
                      !canManage(l.id_sucursal)
                    }
                    onClick={() => lockerForm(l)}
                  >
                    Editar
                  </button>
                  <button
                    className={styles.textButton}
                    disabled={
                      Boolean(l.paquete || l.reserva) ||
                      !l.habilitado ||
                      !canManage(l.id_sucursal)
                    }
                    onClick={() =>
                      open(
                        "Deshabilitar locker",
                        "lockers",
                        [],
                        {
                          id: l.id_locker,
                          accion: "deshabilitar",
                        },
                        "PATCH",
                        {
                          help: `${l.codigo} dejará de estar disponible para nuevas asignaciones. Se conservarán el locker y su historial.`,
                        },
                      )
                    }
                  >
                    Deshabilitar
                  </button>
                </>
              )}
            />
          ) : (
            <>
              <div className={styles.tableTools}>
                <label>
                  Buscar
                  <input
                    placeholder="Código, sucursal o estado…"
                    value={lockerListing.search}
                    onChange={(e) => lockerListing.setSearch(e.target.value)}
                  />
                </label>
                <span>{lockerListing.filtered.length} registros</span>
              </div>
              <ListFilters filters={lockerListing} />
              <div className={styles.lockerGrid}>
                {lockerListing.filtered.map((l) => (
                  <button
                    key={l.id_locker}
                    className={`${styles.locker} ${!l.habilitado ? styles.disabledLocker : l.paquete ? styles.occupiedLocker : l.reserva ? styles.reservedLocker : styles.freeLocker}`}
                    onClick={() => {
                      const p = data.paquetes.find(
                        (p) =>
                          p.id_paquete ===
                          (l.paquete?.id_paquete || l.reserva?.id_paquete),
                      );
                      if (p) packageDetail(p);
                      else if (canManage(l.id_sucursal) && !l.reserva)
                        lockerForm(l);
                    }}
                  >
                    <span>{l.sucursal.nombre}</span>
                    <strong>{l.codigo}</strong>
                    <small>{sizeName(l.tamanio)}</small>
                    <b>
                      {!l.habilitado
                        ? "Deshabilitado"
                        : l.reserva
                          ? "Reservado"
                          : l.paquete?.codigo || "Disponible"}
                    </b>
                  </button>
                ))}
                {!lockerListing.filtered.length && (
                  <p className={styles.muted}>
                    No hay lockers que coincidan con la búsqueda y los filtros.
                  </p>
                )}
              </div>
            </>
          )}
        </Card>
      </>
    );
}
