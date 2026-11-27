BEGIN;
ALTER TABLE notificacion ADD COLUMN anulado_en TIMESTAMPTZ;
ALTER TABLE notificacion ADD COLUMN motivo_anulacion TEXT;
ALTER TABLE notificacion ADD CONSTRAINT notificacion_anulacion_check CHECK (
  (anulado_en IS NULL AND motivo_anulacion IS NULL) OR
  (anulado_en IS NOT NULL AND anulado_en >= realizado_en AND btrim(motivo_anulacion) <> '' AND motivo_anulacion IS NOT NULL));
ALTER TABLE notificacion DROP CONSTRAINT notificacion_id_pago_pendiente_tipo_key;
CREATE UNIQUE INDEX notificacion_activa_key ON notificacion(id_pago_pendiente,tipo) WHERE anulado_en IS NULL;
CREATE INDEX notificacion_id_pago_pendiente_tipo_idx ON notificacion(id_pago_pendiente,tipo);
ALTER TABLE auditoria_operacion DROP CONSTRAINT auditoria_operacion_entidad_check;
ALTER TABLE auditoria_operacion ADD CONSTRAINT auditoria_operacion_entidad_check CHECK (entidad IN ('entrega','pago','notificacion'));

CREATE OR REPLACE VIEW avisos_por_realizar AS
SELECT pp.id_pago_pendiente, p.id_paquete, p.codigo,
    d.nombre_destinatario, d.telefono_destinatario AS telefono, pp.monto, pp.vence_en,
    CASE WHEN (pp.vence_en AT TIME ZONE 'America/La_Paz')::DATE
                   - (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')::DATE = 2
         THEN 'recordatorio_2_dias' ELSE 'recordatorio_1_dia' END AS tipo
FROM pago_pendiente pp JOIN paquete p USING (id_paquete)
JOIN detalle_documento d ON d.id_paquete = p.id_paquete AND d.tipo_documento = 'recepcion'
WHERE p.estado <> 'entregado' AND NULLIF(btrim(d.telefono_destinatario),'') IS NOT NULL
  AND (pp.vence_en AT TIME ZONE 'America/La_Paz')::DATE
      - (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')::DATE IN (1, 2)
  AND NOT EXISTS (SELECT 1 FROM movimiento m WHERE m.id_pago_pendiente = pp.id_pago_pendiente)
  AND NOT EXISTS (SELECT 1 FROM notificacion n
      WHERE n.anulado_en IS NULL AND n.id_pago_pendiente = pp.id_pago_pendiente AND n.tipo =
          CASE WHEN (pp.vence_en AT TIME ZONE 'America/La_Paz')::DATE
                    - (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')::DATE = 2
               THEN 'recordatorio_2_dias' ELSE 'recordatorio_1_dia' END);

CREATE FUNCTION proteger_historial_notificacion() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.anulado_en IS NOT NULL OR NEW.anulado_en IS NULL
    OR ROW(NEW.id_notificacion,NEW.id_pago_pendiente,NEW.tipo,NEW.telefono,NEW.contenido,NEW.realizado_en,NEW.id_empleado)
       IS DISTINCT FROM ROW(OLD.id_notificacion,OLD.id_pago_pendiente,OLD.tipo,OLD.telefono,OLD.contenido,OLD.realizado_en,OLD.id_empleado) THEN
    RAISE EXCEPTION 'Solo se permite anular un aviso activo, conservando su información original';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER tg_historial_notificacion BEFORE UPDATE ON notificacion
FOR EACH ROW EXECUTE FUNCTION proteger_historial_notificacion();
COMMIT;
