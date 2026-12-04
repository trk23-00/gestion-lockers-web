BEGIN;
ALTER TABLE documento ADD COLUMN id_sucursal_destino BIGINT REFERENCES sucursal(id_sucursal);
ALTER TABLE paquete ADD COLUMN dimension_x_cm NUMERIC(6,2),
    ADD COLUMN dimension_y_cm NUMERIC(6,2), ADD COLUMN dimension_z_cm NUMERIC(6,2),
    ADD COLUMN id_locker_reservado BIGINT UNIQUE REFERENCES locker(id_locker);
ALTER TABLE paquete DROP CONSTRAINT paquete_estado_check,
    ADD CONSTRAINT paquete_estado_check CHECK (estado IN ('recibido','almacenado','pendiente_traslado','en_traslado','entregado')),
    ADD CONSTRAINT paquete_reserva_check CHECK (id_locker_reservado IS NULL OR estado IN ('pendiente_traslado','en_traslado'));
ALTER TABLE traslado DROP CONSTRAINT traslado_estado_check,
    ALTER COLUMN estado SET DEFAULT 'pendiente';

ALTER TABLE detalle_traslado ADD COLUMN id_traslado_pendiente BIGINT REFERENCES traslado(id_traslado);
DROP TRIGGER tg_detalle_traslado ON detalle_traslado;
DROP FUNCTION validar_detalle_traslado();
DROP FUNCTION despachar_traslado(BIGINT);
DROP FUNCTION recibir_paquete(BIGINT,VARCHAR,TEXT,SMALLINT,VARCHAR,VARCHAR,VARCHAR,VARCHAR,BIGINT);

CREATE TABLE dimension_locker (
    tamanio SMALLINT PRIMARY KEY CHECK (tamanio BETWEEN 1 AND 3),
    x_cm NUMERIC(6,2) NOT NULL CHECK (x_cm > 0),
    y_cm NUMERIC(6,2) NOT NULL CHECK (y_cm >= x_cm),
    z_cm NUMERIC(6,2) NOT NULL CHECK (z_cm >= y_cm)
);
INSERT INTO dimension_locker VALUES (1,20,30,40),(2,35,45,60),(3,50,60,80);
ALTER TABLE locker ADD FOREIGN KEY (tamanio) REFERENCES dimension_locker(tamanio);
CREATE FUNCTION categoria_paquete(x NUMERIC,y NUMERIC,z NUMERIC) RETURNS SMALLINT
LANGUAGE sql STABLE STRICT AS $$
    SELECT tamanio FROM dimension_locker
    WHERE LEAST(x,y,z) > 0 AND x_cm >= LEAST(x,y,z)
      AND y_cm >= x+y+z-LEAST(x,y,z)-GREATEST(x,y,z)
      AND z_cm >= GREATEST(x,y,z)
    ORDER BY tamanio LIMIT 1
$$;

-- Los tamaños históricos eran datos de prueba. Se les asignan medidas de referencia.
UPDATE paquete p SET dimension_x_cm=d.x_cm, dimension_y_cm=d.y_cm, dimension_z_cm=d.z_cm
FROM dimension_locker d WHERE d.tamanio=p.tamanio;
ALTER TABLE paquete ALTER COLUMN dimension_x_cm SET NOT NULL,
    ALTER COLUMN dimension_y_cm SET NOT NULL, ALTER COLUMN dimension_z_cm SET NOT NULL,
    ADD CHECK (dimension_x_cm > 0 AND dimension_y_cm > 0 AND dimension_z_cm > 0);

UPDATE traslado SET estado=CASE estado WHEN 'preparado' THEN 'pendiente'
    WHEN 'en_traslado' THEN 'en_curso' WHEN 'recibido' THEN 'finalizado' ELSE estado END;
DELETE FROM detalle_traslado d USING traslado t, paquete p
WHERE d.id_traslado=t.id_traslado AND p.id_paquete=d.id_paquete AND t.estado='pendiente'
  AND (p.estado NOT IN ('recibido','almacenado') OR p.id_sucursal_actual IS DISTINCT FROM t.id_sucursal_origen);
UPDATE traslado t SET estado='cancelado' WHERE estado='pendiente'
    AND NOT EXISTS (SELECT FROM detalle_traslado d WHERE d.id_traslado=t.id_traslado);
UPDATE paquete p SET estado='pendiente_traslado',id_locker=NULL FROM detalle_traslado d
JOIN traslado t USING (id_traslado) WHERE d.id_paquete=p.id_paquete AND t.estado='pendiente';
ALTER TABLE traslado ADD CONSTRAINT traslado_estado_check
    CHECK (estado IN ('pendiente','en_curso','finalizado','cancelado'));

-- Una recepción antigua pudo incluir paquetes con destinos diferentes.
-- Se divide su documento de prueba por destino y se conserva un original por grupo.
DO $$
DECLARE original documento%ROWTYPE; destino BIGINT; nuevo BIGINT; primero BOOLEAN;
BEGIN
    FOR original IN SELECT * FROM documento WHERE tipo='recepcion' LOOP
        primero := TRUE;
        FOR destino IN
            SELECT DISTINCT COALESCE(r.id_sucursal_destino,p.id_sucursal_actual,original.id_sucursal)
            FROM detalle_documento dd JOIN paquete p USING (id_paquete)
            LEFT JOIN LATERAL (
                SELECT t.id_sucursal_destino FROM detalle_traslado dt JOIN traslado t USING (id_traslado)
                WHERE dt.id_paquete=p.id_paquete AND t.estado<>'cancelado'
                ORDER BY t.creado_en DESC,t.id_traslado DESC LIMIT 1
            ) r ON TRUE WHERE dd.id_documento=original.id_documento
        LOOP
            IF primero THEN
                UPDATE documento SET id_sucursal_destino=destino WHERE id_documento=original.id_documento;
                primero := FALSE;
            ELSE
                INSERT INTO documento (tipo,fecha,id_sucursal,id_sucursal_destino,id_empleado,id_cliente,observaciones)
                VALUES ('recepcion',original.fecha,original.id_sucursal,destino,original.id_empleado,original.id_cliente,original.observaciones)
                RETURNING id_documento INTO nuevo;
                UPDATE detalle_documento dd SET id_documento=nuevo
                FROM paquete p LEFT JOIN LATERAL (
                    SELECT t.id_sucursal_destino FROM detalle_traslado dt JOIN traslado t USING (id_traslado)
                    WHERE dt.id_paquete=p.id_paquete AND t.estado<>'cancelado'
                    ORDER BY t.creado_en DESC,t.id_traslado DESC LIMIT 1
                ) r ON TRUE WHERE p.id_paquete=dd.id_paquete AND dd.id_documento=original.id_documento
                    AND COALESCE(r.id_sucursal_destino,p.id_sucursal_actual,original.id_sucursal)=destino;
            END IF;
        END LOOP;
        IF primero THEN UPDATE documento SET id_sucursal_destino=original.id_sucursal WHERE id_documento=original.id_documento; END IF;
    END LOOP;
END $$;
ALTER TABLE documento ADD CHECK ((tipo='recepcion') = (id_sucursal_destino IS NOT NULL));

CREATE OR REPLACE FUNCTION validar_ubicacion_paquete() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE elegido BIGINT; ubicacion BIGINT; disponible locker%ROWTYPE;
BEGIN
    IF categoria_paquete(NEW.dimension_x_cm,NEW.dimension_y_cm,NEW.dimension_z_cm) IS DISTINCT FROM NEW.tamanio THEN
        RAISE EXCEPTION 'Las dimensiones no coinciden con la categoría compatible';
    END IF;
    IF TG_OP='UPDATE' AND NEW.id_locker IS NOT DISTINCT FROM OLD.id_locker
       AND NEW.id_locker_reservado IS NOT DISTINCT FROM OLD.id_locker_reservado
       AND NEW.estado=OLD.estado AND NEW.id_sucursal_actual IS NOT DISTINCT FROM OLD.id_sucursal_actual
       AND NEW.tamanio=OLD.tamanio THEN RETURN NEW; END IF;
    elegido := COALESCE(NEW.id_locker,NEW.id_locker_reservado);
    IF elegido IS NOT NULL THEN
        ubicacion := NEW.id_sucursal_actual;
        IF NEW.id_locker_reservado IS NOT NULL THEN
            SELECT d.id_sucursal_destino INTO ubicacion
            FROM detalle_documento dd JOIN documento d USING (id_documento)
            WHERE dd.id_paquete=NEW.id_paquete AND dd.tipo_documento='recepcion';
        END IF;
        SELECT * INTO STRICT disponible FROM locker WHERE id_locker=elegido FOR UPDATE;
        IF NOT disponible.habilitado OR disponible.id_sucursal IS DISTINCT FROM ubicacion
           OR disponible.tamanio < NEW.tamanio OR EXISTS (
               SELECT FROM paquete p WHERE p.id_paquete<>NEW.id_paquete
                 AND (p.id_locker=elegido OR p.id_locker_reservado=elegido)
           ) THEN RAISE EXCEPTION 'El locker está ocupado, reservado o es incompatible con este paquete'; END IF;
    END IF;
    IF NEW.id_locker IS NOT NULL THEN
        IF NEW.estado NOT IN ('recibido','almacenado') THEN
            RAISE EXCEPTION 'Este estado del paquete no permite ocupar un locker';
        END IF;
        NEW.estado := 'almacenado';
    ELSIF NEW.estado='almacenado' THEN
        NEW.estado := 'recibido';
    END IF;
    RETURN NEW;
END $$;

CREATE FUNCTION proteger_locker_asignado() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT FROM paquete WHERE id_locker=OLD.id_locker OR id_locker_reservado=OLD.id_locker)
       AND (NOT NEW.habilitado OR NEW.tamanio<>OLD.tamanio OR NEW.id_sucursal<>OLD.id_sucursal) THEN
        RAISE EXCEPTION 'Libere la ocupación o reserva antes de modificar el locker';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER tg_proteger_locker BEFORE UPDATE ON locker
FOR EACH ROW EXECUTE FUNCTION proteger_locker_asignado();

CREATE FUNCTION buscar_locker_libre(sucursal_id BIGINT,categoria SMALLINT) RETURNS BIGINT
LANGUAGE sql VOLATILE AS $$
    SELECT l.id_locker FROM locker l
    WHERE l.id_sucursal=sucursal_id AND l.habilitado AND l.tamanio>=categoria
      AND NOT EXISTS (SELECT FROM paquete p WHERE p.id_locker=l.id_locker OR p.id_locker_reservado=l.id_locker)
    ORDER BY l.tamanio,l.codigo LIMIT 1 FOR UPDATE OF l SKIP LOCKED
$$;

CREATE FUNCTION validar_ruta_detalle_traslado() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE t traslado%ROWTYPE; previo traslado%ROWTYPE; origen BIGINT; destino BIGINT; p paquete%ROWTYPE;
BEGIN
    SELECT * INTO STRICT p FROM paquete WHERE id_paquete=NEW.id_paquete FOR UPDATE;
    SELECT * INTO STRICT t FROM traslado WHERE id_traslado=NEW.id_traslado;
    SELECT d.id_sucursal,d.id_sucursal_destino INTO STRICT origen,destino
    FROM detalle_documento dd JOIN documento d USING (id_documento)
    WHERE dd.id_paquete=NEW.id_paquete AND dd.tipo_documento='recepcion';
    IF t.id_sucursal_origen IS DISTINCT FROM p.id_sucursal_actual
       OR t.id_sucursal_origen IS DISTINCT FROM origen OR t.id_sucursal_destino IS DISTINCT FROM destino
       OR p.estado<>'pendiente_traslado' THEN
        RAISE EXCEPTION 'El paquete no está pendiente para esta ruta';
    END IF;
    IF TG_OP='INSERT' THEN
        IF t.estado<>'pendiente' OR EXISTS (
            SELECT FROM detalle_traslado dt JOIN traslado tr USING (id_traslado)
            WHERE dt.id_paquete=p.id_paquete AND dt.recibido_en IS NULL AND tr.estado IN ('pendiente','en_curso')
        ) THEN RAISE EXCEPTION 'El paquete ya está incluido en un traslado activo'; END IF;
    ELSE
        SELECT * INTO STRICT previo FROM traslado WHERE id_traslado=OLD.id_traslado;
        IF previo.estado<>'pendiente' OR t.estado<>'en_curso'
           OR NEW.id_traslado_pendiente IS DISTINCT FROM previo.id_traslado
           OR NEW.id_paquete<>OLD.id_paquete THEN
            RAISE EXCEPTION 'Solo se pueden despachar pendientes de la misma ruta';
        END IF;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER tg_ruta_traslado BEFORE INSERT OR UPDATE OF id_traslado,id_paquete ON detalle_traslado
FOR EACH ROW EXECUTE FUNCTION validar_ruta_detalle_traslado();

CREATE OR REPLACE FUNCTION confirmar_paquete_traslado(
    p_id_detalle_traslado BIGINT, p_id_empleado BIGINT, p_id_locker BIGINT DEFAULT NULL
) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE d detalle_traslado%ROWTYPE; t traslado%ROWTYPE; p paquete%ROWTYPE;
BEGIN
    SELECT * INTO STRICT d FROM detalle_traslado WHERE id_detalle_traslado=p_id_detalle_traslado;
    SELECT * INTO STRICT t FROM traslado WHERE id_traslado=d.id_traslado FOR UPDATE;
    SELECT * INTO STRICT d FROM detalle_traslado WHERE id_detalle_traslado=p_id_detalle_traslado FOR UPDATE;
    SELECT * INTO STRICT p FROM paquete WHERE id_paquete=d.id_paquete FOR UPDATE;
    IF t.estado<>'en_curso' OR d.recibido_en IS NOT NULL OR p.estado<>'en_traslado' THEN
        RAISE EXCEPTION 'El paquete no está pendiente de recepción';
    END IF;
    UPDATE paquete SET estado='recibido',id_sucursal_actual=t.id_sucursal_destino,
        id_locker=p.id_locker_reservado,id_locker_reservado=NULL WHERE id_paquete=p.id_paquete;
    UPDATE detalle_traslado SET recibido_en=CURRENT_TIMESTAMP,id_empleado_receptor=p_id_empleado,
        id_locker_destino=p.id_locker_reservado WHERE id_detalle_traslado=d.id_detalle_traslado;
    IF NOT EXISTS (SELECT FROM detalle_traslado WHERE id_traslado=t.id_traslado AND recibido_en IS NULL) THEN
        UPDATE traslado SET estado='finalizado',fecha_recepcion=CURRENT_TIMESTAMP WHERE id_traslado=t.id_traslado;
    END IF;
END $$;

CREATE OR REPLACE FUNCTION procesar_detalle_documento() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE v_doc documento%ROWTYPE; v_p paquete%ROWTYPE; v_antic BIGINT;
BEGIN
    SELECT * INTO STRICT v_doc FROM documento WHERE id_documento = NEW.id_documento;
    NEW.tipo_documento := v_doc.tipo;
    SELECT * INTO STRICT v_p FROM paquete WHERE id_paquete = NEW.id_paquete FOR UPDATE;
    IF v_doc.tipo = 'recepcion' THEN
        IF v_p.estado NOT IN ('recibido', 'almacenado', 'pendiente_traslado')
           OR v_p.id_sucursal_actual <> v_doc.id_sucursal
           OR v_p.fecha_ingreso <> v_doc.fecha
           OR (v_p.estado='pendiente_traslado') IS DISTINCT FROM (v_doc.id_sucursal<>v_doc.id_sucursal_destino) THEN
            RAISE EXCEPTION 'La recepcion debe coincidir con la fecha y sucursal de ingreso';
        END IF;
        IF v_p.modalidad_pago = 'pendiente' THEN
            INSERT INTO pago_pendiente
                (id_paquete, concepto, numero_periodo, monto, generado_en, vence_en)
            VALUES (v_p.id_paquete, 'almacenamiento', 0, v_p.importe_inicial,
                v_doc.fecha, v_p.fecha_limite);
        ELSE
            INSERT INTO pago_anticipado (id_paquete, monto, fecha)
            VALUES (v_p.id_paquete, v_p.importe_inicial, v_doc.fecha)
            RETURNING id_pago_anticipado INTO v_antic;
            INSERT INTO movimiento (id_paquete, tipo, monto, fecha, id_sucursal,
                id_empleado, pagador, id_pago_anticipado)
            VALUES (v_p.id_paquete, 'entrada', v_p.importe_inicial, v_doc.fecha,
                v_doc.id_sucursal, v_doc.id_empleado, 'cliente', v_antic);
        END IF;
    ELSE
        IF v_p.estado NOT IN ('recibido', 'almacenado')
           OR v_p.id_sucursal_actual <> v_doc.id_sucursal THEN
            RAISE EXCEPTION 'Paquete no disponible para entregar en esta sucursal';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM detalle_documento d JOIN documento r USING (id_documento)
            WHERE d.id_paquete = NEW.id_paquete AND d.tipo_documento = 'recepcion'
              AND r.id_sucursal_destino = v_doc.id_sucursal) THEN
            RAISE EXCEPTION 'El destino no coincide con la sucursal de entrega';
        END IF;
        PERFORM generar_recargos(v_doc.fecha, v_p.id_paquete);
        IF EXISTS (SELECT 1 FROM pago_pendiente pp WHERE pp.id_paquete = v_p.id_paquete
            AND NOT EXISTS (SELECT 1 FROM movimiento m
                            WHERE m.id_pago_pendiente = pp.id_pago_pendiente)) THEN
            RAISE EXCEPTION 'Debe cobrar el saldo completo antes de entregar';
        END IF;
        UPDATE paquete SET estado = 'entregado', fecha_entrega = v_doc.fecha,
            id_locker = NULL WHERE id_paquete = v_p.id_paquete;
    END IF;
    RETURN NEW;
END; $$;
COMMIT;
