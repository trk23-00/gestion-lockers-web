import Image from "next/image";
import { useEffect, useRef } from "react";
import type { DashboardData, Package, Document } from "../sgap-types";
import { debt, date, money, sizeName, statusName } from "../sgap-types";
import styles from "../UserDashboard.module.css";
import Badge from "./Badge";

export default function DetailDialog({
  detail,
  qr,
  data,
  close,
}: {
  detail: Package | Document;
  qr: string;
  data: DashboardData;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const isPackage = "codigo" in detail;
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      onCancel={close}
      aria-labelledby="detail-title"
    >
      <div className={styles.dialogHeader}>
        <div>
          <p className={styles.eyebrow}>
            {isPackage ? "Seguimiento de paquete" : "Documento"}
          </p>
          <h2 id="detail-title">
            {isPackage
              ? detail.codigo
              : `${detail.tipo === "recepcion" ? "RC" : "EN"}-${detail.id_documento}`}
          </h2>
        </div>
        <button
          className={styles.iconButton}
          onClick={close}
          aria-label="Cerrar"
        >
          ×
        </button>
      </div>
      {isPackage ? (
        <>
          <div className={styles.detailHero}>
            <div>
              <Badge value={detail.estado} />
              <p>{detail.descripcion}</p>
            </div>
            {qr && (
              <Image
                unoptimized
                src={qr}
                width={140}
                height={140}
                alt={`QR del paquete ${detail.codigo}`}
              />
            )}
          </div>
          <dl className={styles.detailGrid}>
            {[
              ["Sucursal", detail.sucursal?.nombre || "En tránsito"],
              ["Locker", detail.locker?.codigo || "Sin asignar"],
              ["Tamaño", sizeName(detail.tamanio)],
              [
                "Dimensiones",
                [
                  detail.dimension_x_cm,
                  detail.dimension_y_cm,
                  detail.dimension_z_cm,
                ].join(" × ") + " cm",
              ],
              [
                "Destino",
                data.sucursales.find(
                  (b) =>
                    b.id_sucursal ===
                    detail.detalle_documento.find(
                      (d) => d.tipo_documento === "recepcion",
                    )?.documento.id_sucursal_destino,
                )?.nombre || "—",
              ],
              ["Locker reservado", detail.locker_reservado?.codigo || "—"],
              ["Ingreso", date(detail.fecha_ingreso)],
              ["Fecha límite", date(detail.fecha_limite)],
              ["Entrega", date(detail.fecha_entrega)],
              ["Modalidad", detail.modalidad_pago],
              ["Saldo pendiente", money(debt(detail))],
              ["Importe inicial", money(detail.importe_inicial)],
              ["Recargo semanal", money(detail.recargo_semanal)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <h3>Cargos por paquete</h3>
          <ul className={styles.timeline}>
            {detail.pago_anticipado && (
              <li>
                <strong>
                  Pago anticipado · {money(detail.pago_anticipado.monto)}
                </strong>
                <small>
                  {date(detail.pago_anticipado.fecha)} ·{" "}
                  {detail.pago_anticipado.movimiento ? "Pagado" : "Anulado"}
                </small>
              </li>
            )}
            {detail.pago_pendiente.map((p) => (
              <li key={p.id_pago_pendiente}>
                <strong>
                  {p.concepto} {p.numero_periodo || ""} · {money(p.monto)}
                </strong>
                <small>
                  {p.movimiento
                    ? `Pagado · ${date(p.movimiento.fecha)}`
                    : `Pendiente · vence ${date(p.vence_en)}`}
                </small>
              </li>
            ))}
            {detail.devolucion && (
              <li>
                <strong>
                  Devolución monetaria · {money(detail.devolucion.monto)}
                </strong>
                <small>
                  {detail.devolucion.motivo} · {date(detail.devolucion.fecha)}
                </small>
              </li>
            )}
          </ul>
          <h3>Seguimiento</h3>
          <ul className={styles.timeline}>
            <li>
              <strong>Recepción</strong>
              <small>{date(detail.fecha_ingreso)}</small>
            </li>
            {data.traslados
              .filter((t) =>
                t.detalle_traslado.some(
                  (d) => d.paquete.id_paquete === detail.id_paquete,
                ),
              )
              .map((t) => (
                <li key={t.id_traslado}>
                  <strong>
                    TR-{t.id_traslado} ·{" "}
                    {t.estado === "recibido"
                      ? "Recibido"
                      : statusName(t.estado)}
                  </strong>
                  <small>
                    {
                      data.sucursales.find(
                        (b) => b.id_sucursal === t.id_sucursal_origen,
                      )?.nombre
                    }{" "}
                    →{" "}
                    {
                      data.sucursales.find(
                        (b) => b.id_sucursal === t.id_sucursal_destino,
                      )?.nombre
                    }{" "}
                    · {date(t.fecha_recepcion || t.fecha_salida || t.creado_en)}
                  </small>
                </li>
              ))}
            {detail.fecha_entrega && (
              <li>
                <strong>Entrega realizada</strong>
                <small>{date(detail.fecha_entrega)}</small>
              </li>
            )}
          </ul>
        </>
      ) : (
        <>
          <dl className={styles.detailGrid}>
            <div>
              <dt>Fecha</dt>
              <dd>{date(detail.fecha)}</dd>
            </div>
            <div>
              <dt>
                {detail.tipo === "recepcion" ? "Origen" : "Sucursal de entrega"}
              </dt>
              <dd>
                {
                  data.sucursales.find(
                    (b) => b.id_sucursal === detail.id_sucursal,
                  )?.nombre
                }
              </dd>
            </div>
            {detail.id_sucursal_destino && (
              <div>
                <dt>Destino</dt>
                <dd>
                  {
                    data.sucursales.find(
                      (b) => b.id_sucursal === detail.id_sucursal_destino,
                    )?.nombre
                  }
                </dd>
              </div>
            )}
            <div>
              <dt>Cliente</dt>
              <dd>{detail.cliente?.persona.nombre || "Entrega"}</dd>
            </div>
            <div>
              <dt>Observaciones</dt>
              <dd>{detail.observaciones || "—"}</dd>
            </div>
          </dl>
          <ul className={styles.timeline}>
            {detail.detalle_documento.map((d) => (
              <li key={d.paquete.codigo}>
                <strong>{d.paquete.codigo}</strong>
                <small>
                  CI destinatario: {d.ci_destinatario || "Sin registrar"} ·
                  Teléfono: {d.telefono_destinatario || "Sin registrar"}
                </small>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className={styles.dialogFooter}>
        <button className={styles.secondary} onClick={() => window.print()}>
          Imprimir
        </button>
        <button className={styles.primary} onClick={close}>
          Cerrar
        </button>
      </div>
    </dialog>
  );
}
