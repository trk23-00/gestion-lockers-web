import { statusName } from "../sgap-types";
import styles from "../UserDashboard.module.css";

export default function Badge({ value }: { value: string }) {
  return (
    <span
      className={`${styles.badge} ${["entregado", "almacenado", "Disponible", "Pagado", "Activo", "Recibido"].includes(value) ? styles.success : value === "en_traslado" ? styles.transit : styles.warning}`}
    >
      {statusName(value)}
    </span>
  );
}
