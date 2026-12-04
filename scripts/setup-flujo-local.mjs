import "./env.mjs";
import { spawnSync } from "node:child_process";
import pg from "pg";

const localUrl = process.env.LOCAL_DATABASE_URL;
const target = localUrl ? new URL(localUrl) : null;
if (
  !target ||
  !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) ||
  target.pathname !== "/db_ejemplo" ||
  target.port !== "5433"
) {
  console.error(
    "Defina LOCAL_DATABASE_URL para db_ejemplo en el puerto local 5433.",
  );
  process.exit(1);
}
const db = new pg.Client({
  connectionString: localUrl,
  connectionTimeoutMillis: 5000,
});
try {
  await db.connect();
  const {
    rows: [identity],
  } = await db.query("SELECT current_database() AS nombre");
  if (identity.nombre !== "db_ejemplo")
    throw new Error("La conexión no corresponde a db_ejemplo.");
  for (const script of ["setup-db.mjs", "seed.mjs"]) {
    const result = spawnSync(process.execPath, ["scripts/" + script], {
      env: { ...process.env, DB_TARGET: "docker", LOCAL_DATABASE_URL: localUrl },
      stdio: "inherit",
    });
    if (result.status !== 0) throw new Error("Falló " + script + ".");
  }

  await db.query("BEGIN");
  const {
    rows: [contexto],
  } = await db.query(`
    SELECT origen.id_sucursal AS origen,destino.id_sucursal AS destino,
           almacen.id_persona AS empleado,c.id_persona AS cliente
    FROM sucursal origen CROSS JOIN sucursal destino
    CROSS JOIN usuario almacen CROSS JOIN usuario c
    WHERE origen.nombre='Central' AND destino.nombre='Norte'
      AND almacen.correo='recepcion@lockers.local' AND c.correo='cliente@lockers.local'
  `);
  const { origen, destino, empleado, cliente } = contexto;

  const fixtures = [
    {
      codigo: "MOD-LOCAL",
      destino: origen,
      medidas: [15, 25, 30],
      descripcion: "Paquete de retiro local",
    },
    {
      codigo: "MOD-RESERVA",
      destino,
      medidas: [25, 35, 50],
      descripcion: "Traslado pendiente con reserva",
      reservar: true,
    },
    {
      codigo: "MOD-PENDIENTE",
      destino,
      medidas: [40, 50, 70],
      descripcion: "Traslado pendiente sin reserva",
    },
  ];
  for (const fixture of fixtures) {
    if (
      (
        await db.query("SELECT 1 FROM paquete WHERE codigo=$1", [
          fixture.codigo,
        ])
      ).rowCount
    )
      continue;
    const {
      rows: [doc],
    } = await db.query(
      `
      INSERT INTO documento (tipo,id_sucursal,id_sucursal_destino,id_empleado,id_cliente)
      VALUES ('recepcion',$1,$2,$3,$4) RETURNING id_documento
    `,
      [origen, fixture.destino, empleado, cliente],
    );
    const remoto = origen !== fixture.destino;
    const {
      rows: [paquete],
    } = await db.query(
      `
      WITH categoria AS (SELECT categoria_paquete($1,$2,$3) AS talla)
      INSERT INTO paquete (codigo,descripcion,tamanio,dimension_x_cm,dimension_y_cm,dimension_z_cm,
        fecha_ingreso,fecha_limite,id_sucursal_actual,estado,id_locker,modalidad_pago,importe_inicial,recargo_semanal)
      SELECT $4,$5,talla,$1,$2,$3,d.fecha,d.fecha + c.dias_iniciales * INTERVAL '1 day',
        d.id_sucursal,$7::varchar,CASE WHEN $7::varchar='recibido' THEN buscar_locker_libre(d.id_sucursal,talla) END,
        'pendiente',c.importe_inicial,c.recargo_semanal
      FROM categoria,documento d,configuracion c WHERE d.id_documento=$6 AND c.id=1
      RETURNING id_paquete,tamanio
    `,
      [
        ...fixture.medidas,
        fixture.codigo,
        fixture.descripcion,
        doc.id_documento,
        remoto ? "pendiente_traslado" : "recibido",
      ],
    );
    await db.query(
      "INSERT INTO detalle_documento (id_documento,id_paquete) VALUES ($1,$2)",
      [doc.id_documento, paquete.id_paquete],
    );
    if (remoto) {
      const {
        rows: [pendiente],
      } = await db.query(
        `
        INSERT INTO traslado (id_sucursal_origen,id_sucursal_destino,id_empleado)
        VALUES ($1,$2,$3) RETURNING id_traslado
      `,
        [origen, destino, empleado],
      );
      await db.query(
        "INSERT INTO detalle_traslado (id_traslado,id_paquete) VALUES ($1,$2)",
        [pendiente.id_traslado, paquete.id_paquete],
      );
    }
    if (fixture.reservar) {
      const result = await db.query(
        `
        UPDATE paquete SET id_locker_reservado=buscar_locker_libre($2,$3)
        WHERE id_paquete=$1 RETURNING id_locker_reservado
      `,
        [paquete.id_paquete, destino, paquete.tamanio],
      );
      if (!result.rows[0].id_locker_reservado)
        throw new Error(
          "No hay un locker compatible libre en Norte para el ejemplo con reserva.",
        );
    }
  }
  await db.query("COMMIT");
  console.log(
    "Datos de prueba de recepción local y traslado preparados en db_ejemplo.",
  );
} catch (error) {
  await db.query("ROLLBACK").catch(() => {});
  console.error(error.code || error.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
