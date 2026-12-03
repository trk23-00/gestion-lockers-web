import { ListFilters, useListFilters } from "../ListFilters";
import { useState } from "react";
import type { ReactNode } from "react";
import styles from "../UserDashboard.module.css";

export type Column<T> = {
  title: string;
  value: (row: T) => ReactNode;
  search?: (row: T) => string;
};
export default function Table<T>({
  rows,
  columns,
  rowKey,
  empty = "No hay registros para esta vista.",
  actions,
  exportName,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  empty?: string;
  actions?: (r: T) => ReactNode;
  exportName?: string;
}) {
  const filters = useListFilters(rows, columns);
  const [page, setPage] = useState(1);
  const filtered = filters.filtered;
  const pages = Math.max(1, Math.ceil(filtered.length / 10)),
    current = Math.min(page, pages);
  function exportCSV() {
    const cell = (v: unknown) =>
      `"${String(v ?? "")
        .replace(/^[=+@\-\t\r]/, "'$&")
        .replaceAll('"', '""')}"`;
    const text = [
      columns.map((c) => cell(c.title)).join(","),
      ...filtered.map((r) =>
        columns.map((c) => cell(c.search ? c.search(r) : c.value(r))).join(","),
      ),
    ].join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${exportName || "registros"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <div className={styles.tableTools}>
        <label>
          Buscar
          <input
            placeholder="Código, nombre o estado…"
            value={filters.search}
            onChange={(e) => {
              filters.setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
        {exportName && (
          <button className={styles.secondary} onClick={exportCSV}>
            Exportar CSV
          </button>
        )}
        <span>{filtered.length} registros</span>
      </div>
      <ListFilters filters={filters} onChange={() => setPage(1)} />
      <div className={styles.tableWrap}>
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.title} scope="col">
                  {c.title}
                </th>
              ))}
              {actions && <th scope="col">Acción</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.slice((current - 1) * 10, current * 10).map((r) => (
              <tr key={rowKey(r)}>
                {columns.map((c) => (
                  <td key={c.title}>{c.value(r)}</td>
                ))}
                {actions && (
                  <td>
                    <div className={styles.rowActions}>{actions(r)}</div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && (
          <div className={styles.empty}>
            <strong>{empty}</strong>
            <p>
              Los registros aparecerán aquí cuando se completen las operaciones
              correspondientes.
            </p>
          </div>
        )}
      </div>
      <div className={styles.pagination}>
        <span>
          Página {current} de {pages}
        </span>
        <button disabled={current <= 1} onClick={() => setPage(current - 1)}>
          Anterior
        </button>
        <button
          disabled={current >= pages}
          onClick={() => setPage(current + 1)}
        >
          Siguiente
        </button>
      </div>
    </>
  );
}
