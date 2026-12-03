import { useEffect, useRef } from "react";
import type { OperationAudit } from "../sgap-types";
import { date } from "../sgap-types";
import styles from "../UserDashboard.module.css";

export type OperationView = {
  title: string;
  fields: [string, string][];
  history: OperationAudit[];
};

export default function OperationDetailDialog({
  view,
  close,
}: {
  view: OperationView;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      onCancel={close}
      aria-labelledby="operation-detail-title"
    >
      <div className={styles.dialogHeader}>
        <h2 id="operation-detail-title">{view.title}</h2>
      </div>
      <dl className={styles.detailGrid}>
        {view.fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "Sin registrar"}</dd>
          </div>
        ))}
      </dl>
      <h3>Historial de correcciones</h3>
      {!view.history.length && (
        <p className={styles.muted}>
          No se registraron correcciones ni anulaciones.
        </p>
      )}
      {view.history.map((a, i) => (
        <p key={i}>
          <strong>{a.accion === "anular" ? "Anulación" : "Corrección"}</strong>{" "}
          · {date(a.fecha)} ·{" "}
          {a.empleado?.persona.nombre || "Personal autorizado"}
          <br />
          {a.motivo}
        </p>
      ))}
      <div className={styles.dialogFooter}>
        <button className={styles.primary} onClick={close}>
          Cerrar
        </button>
      </div>
    </dialog>
  );
}
