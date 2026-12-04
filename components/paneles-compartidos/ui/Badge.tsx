import { statusName } from "../sgap-types";
import styles from "../UserDashboard.module.css";

export default function Badge({ value }: { value: string }) {
  return (
    <span
      className={`${styles.badge} ${["entregado", "almacenado", "Disponible", "Pagado", "Activo", "Recibido", "finalizado"].includes(value) ? styles.success : ["en_traslado", "en_curso"].includes(value) ? styles.transit : styles.warning}`}
    >
      {statusName(value)}
    </span>
  );
}
