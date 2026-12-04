import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { guardarSucursalOperativa, obtenerUsuarioSesion } from "@/lib/sesion";
import {
  esAdministrador,
  nivelOperativo,
  NIVEL_SUPERADMINISTRADOR,
} from "@/lib/roles";

import { imagenCloudinaryValida } from "@/lib/validaciones";

type Sesion = NonNullable<Awaited<ReturnType<typeof obtenerUsuarioSesion>>>;
type Body = Record<string, unknown>;
type Tx = Prisma.TransactionClient;
async function fechaOperacion(tx: Tx) {
  const [reloj] = await tx.$queryRaw<
    { fecha: Date }[]
  >`SELECT CURRENT_TIMESTAMP AS fecha`;
  return reloj.fecha;
}
function jsonAuditoria(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(
    JSON.stringify(value, (_, v) => (typeof v === "bigint" ? String(v) : v)),
  );
}
function camposCorreccion(b: Body, allowed: string[]) {
  exigir(
    Object.keys(b).every((key) =>
      ["id", "accion", "motivo", ...allowed].includes(key),
    ),
    "Solo se pueden corregir los datos de esta operación, no los datos originales de recepción.",
  );
}
export class ErrorOperacion extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
function exigir(value: unknown, message: string, status = 400): asserts value {
  if (!value) throw new ErrorOperacion(message, status);
}
function texto(value: unknown, max = 150, obligatorio = false) {
  const s = typeof value === "string" ? value.trim() : "";
  exigir(
    s.length <= max && (!obligatorio || s.length),
    "Revise los campos obligatorios y su longitud.",
  );
  return s;
}
function id(value: unknown): bigint {
  exigir(
    typeof value === "string" && /^\d{1,18}$/.test(value) && BigInt(value) > 0n,
    "Identificador inválido.",
  );
  return BigInt(value);
}
function opcional(value: unknown) {
  return value ? id(value) : null;
}
function numero(value: unknown, min: number, max: number) {
  const n = Number(value);
  exigir(
    Number.isFinite(n) && n >= min && n <= max,
    `Ingrese un valor entre ${min} y ${max}.`,
  );
  return n;
}
function elegir(value: unknown, opciones: string[]) {
  exigir(
    typeof value === "string" && opciones.includes(value),
    "Seleccione una opción válida.",
  );
  return value;
}
function permitir(s: Sesion, ...niveles: number[]) {
  exigir(
    niveles.includes(nivelOperativo(s.rol.nivel)),
    "Su perfil no permite esta operación.",
    403,
  );
}
function sucursal(s: Sesion, value: unknown) {
  const branch = id(value);
  exigir(
    esAdministrador(s.rol.nivel) || branch === s.persona.empleado?.id_sucursal,
    "La operación pertenece a otra sucursal.",
    403,
  );
  return branch;
}
function sucursalOperativa(s: Sesion, value: unknown) {
  const operativa = esAdministrador(s.rol.nivel)
    ? s.sucursalOperativa
    : s.persona.empleado?.id_sucursal;
  exigir(operativa, "Seleccione una sucursal activa antes de operar.");
  exigir(
    !value || id(value) === operativa,
    "La operación pertenece a otra sucursal.",
    403,
  );
  return operativa;
}
function filtroPaquete(s: Sesion): Prisma.paqueteWhereInput {
  if (esAdministrador(s.rol.nivel) || s.rol.nivel === 3) return {};
  if (s.rol.nivel === 4)
    return {
      OR: [
        { id_destinatario: s.id_persona },
        {
          detalle_documento: {
            some: {
              tipo_documento: "recepcion",
              documento: { id_cliente: s.id_persona },
            },
          },
        },
      ],
    };
  return { id_sucursal_actual: s.persona.empleado!.id_sucursal };
}
async function paqueteVisible(tx: Tx, s: Sesion, value: unknown) {
  const p = await tx.paquete.findFirst({
    where: { AND: [{ id_paquete: id(value) }, filtroPaquete(s)] },
  });
  exigir(p, "Paquete no encontrado en su ámbito.", 404);
  return p;
}
async function branchActiva(tx: Tx, branch: bigint) {
  exigir(
    await tx.sucursal.findFirst({
      where: { id_sucursal: branch, activa: true },
    }),
    "La sucursal no está activa.",
  );
}
const personaSelect = {
  id_persona: true,
  nombre: true,
  ci: true,
  telefono: true,
  correo: true,
  activo: true,
  usuario: { select: { id: true } },
} as const;

export async function consultarDatos(s: Sesion) {
  // El trabajo periódico realiza lo mismo sin depender de que alguien abra el panel.
  await prisma.$queryRaw`SELECT generar_recargos()`;
  const admin = esAdministrador(s.rol.nivel),
    client = s.rol.nivel === 4,
    branch = s.persona.empleado?.id_sucursal;
  const pkgWhere = filtroPaquete(s);
  const transferWhere: Prisma.trasladoWhereInput =
    admin || s.rol.nivel === 3
      ? {}
      : client
        ? { detalle_traslado: { some: { paquete: pkgWhere } } }
        : {
            OR: [
              { id_sucursal_origen: branch },
              { id_sucursal_destino: branch },
            ],
          };
  const [
    paquetes,
    lockers,
    sucursales,
    clientes,
    personal,
    traslados,
    documentos,
    movimientos,
    notificaciones,
    configuracion,
    diarios,
    mensuales,
    avisos,
    auditorias,
    dimensiones,
  ] = await Promise.all([
    prisma.paquete.findMany({
      where: pkgWhere,
      orderBy: { fecha_ingreso: "desc" },
      include: {
        sucursal: true,
        locker: true,
        locker_reservado: { select: { codigo: true } },
        detalle_documento: {
          include: {
            documento: {
              select: {
                id_documento: true,
                tipo: true,
                fecha: true,
                id_cliente: true,
                id_sucursal: true,
                id_sucursal_destino: true,
              },
            },
          },
        },
        pago_pendiente: {
          include: {
            movimiento: { select: { id_movimiento: true, fecha: true } },
          },
        },
        pago_anticipado: { include: { movimiento: true } },
        devolucion: true,
      },
    }),
    client
      ? []
      : prisma.locker.findMany({
          where:
            admin || s.rol.nivel === 3
              ? {}
              : {
                  OR: [
                    { id_sucursal: branch },
                    { habilitado: true, paquete: null, reserva: null },
                  ],
                },
          orderBy: { codigo: "asc" },
          include: {
            paquete: { select: { id_paquete: true, codigo: true } },
            reserva: { select: { id_paquete: true } },
            sucursal: true,
          },
        }),
    prisma.sucursal.findMany({ orderBy: { nombre: "asc" } }),
    client
      ? []
      : prisma.cliente.findMany({
          where:
            s.rol.nivel === 3
              ? {
                  OR: [
                    { documento: { some: { id_sucursal: branch } } },
                    { paquete: { some: { id_sucursal_actual: branch } } },
                  ],
                }
              : {},
          include: { persona: { select: personaSelect } },
          orderBy: { id_cliente: "desc" },
        }),
    admin
      ? prisma.usuario.findMany({
          where: { rol: { nivel: { not: 4 } } },
          select: {
            id: true,
            id_persona: true,
            nombre: true,
            apellido: true,
            correo: true,
            ci: true,
            telefono: true,
            activo: true,
            rol: true,
            persona: {
              select: {
                empleado: { select: { id_sucursal: true, imagen: true } },
              },
            },
          },
        })
      : [],
    prisma.traslado.findMany({
      where: {
        AND: [
          transferWhere,
          {
            OR: [
              { estado: { not: "pendiente" } },
              { detalle_traslado: { some: {} } },
            ],
          },
        ],
      },
      orderBy: { creado_en: "desc" },
      include: {
        detalle_traslado: {
          where: client ? { paquete: pkgWhere } : {},
          include: {
            paquete: {
              select: { codigo: true, id_paquete: true, tamanio: true },
            },
          },
        },
      },
    }),
    client
      ? []
      : prisma.documento.findMany({
          where: admin ? {} : { id_sucursal: branch },
          orderBy: { fecha: "desc" },
          include: {
            detalle_documento: {
              include: {
                paquete: { select: { codigo: true, id_paquete: true } },
              },
            },
            empleado: { select: { persona: { select: { nombre: true } } } },
            cliente: { include: { persona: { select: personaSelect } } },
          },
        }),
    admin || client || s.rol.nivel === 2
      ? prisma.movimiento.findMany({
          where: admin
            ? {}
            : client
              ? { paquete: pkgWhere }
              : { id_sucursal: branch },
          include: {
            paquete: { select: { codigo: true } },
            empleado: { select: { persona: { select: { nombre: true } } } },
          },
          orderBy: { fecha: "desc" },
        })
      : [],
    admin || client
      ? prisma.notificacion.findMany({
          where: {
            pago_pendiente: { paquete: pkgWhere },
            ...(client
              ? {
                  anulado_en: null,
                  NOT: {
                    notificacion_lectura: {
                      some: { id_usuario: s.id, oculta: true },
                    },
                  },
                }
              : {}),
          },
          orderBy: { realizado_en: "desc" },
          include: {
            pago_pendiente: { select: { id_paquete: true } },
            notificacion_lectura: { where: { id_usuario: s.id } },
          },
        })
      : [],
    prisma.configuracion.findUniqueOrThrow({ where: { id: 1 } }),
    admin ? prisma.resumen_diario.findMany({ orderBy: { fecha: "desc" } }) : [],
    admin
      ? prisma.resumen_mensual.findMany({ orderBy: { periodo: "desc" } })
      : [],
    admin
      ? prisma.$queryRaw`SELECT * FROM avisos_por_realizar ORDER BY vence_en`
      : [],
    admin || s.rol.nivel === 2
      ? prisma.auditoria_operacion.findMany({
          where: admin ? {} : { id_sucursal: branch },
          orderBy: { fecha: "desc" },
          include: {
            empleado: { select: { persona: { select: { nombre: true } } } },
          },
        })
      : [],
    prisma.dimension_locker.findMany({ orderBy: { tamanio: "asc" } }),
  ]);
  return {
    usuario: {
      id: s.id,
      nombre: s.nombre,
      apellido: s.apellido,
      correo: s.correo,
      ci: s.ci,
      telefono: s.telefono,
      nivel: s.rol.nivel,
      rol: s.rol.nombre_rol,
      id_persona: s.id_persona,
      id_sucursal: branch,
      id_sucursal_operativa: s.sucursalOperativa,
      imagen: client ? null : s.persona.empleado?.imagen ?? null,
    },
    paquetes,
    lockers,
    sucursales,
    clientes,
    personal,
    traslados,
    documentos,
    movimientos,
    notificaciones,
    configuracion,
    diarios,
    mensuales,
    avisos,
    auditorias,
    dimensiones,
  };
}

export async function modificar(
  s: Sesion,
  recurso: string,
  method: string,
  b: Body,
) {
  const metodos: Record<string, string[]> = {
    clientes: ["POST", "PATCH"],
    personal: ["POST", "PATCH"],
    sucursales: ["POST", "PATCH", "DELETE"],
    lockers: ["POST", "PATCH"],
    recepciones: ["POST"],
    paquetes: ["PATCH"],
    ubicaciones: ["PATCH"],
    entregas: ["POST"],
    correcciones_entrega: ["PATCH"],
    correcciones_pago: ["PATCH"],
    traslados: ["POST", "PATCH"],
    sucursal_operativa: ["PATCH"],
    cobros: ["POST"],
    devoluciones: ["POST"],
    tarifas: ["PATCH"],
    notificaciones: ["POST", "PATCH", "DELETE"],
    cuenta: ["PATCH"],
  };
  exigir(metodos[recurso], "Recurso inexistente.", 404);
  exigir(
    metodos[recurso].includes(method),
    "Método no permitido para este recurso.",
    405,
  );
  return prisma.$transaction(
    async (tx) => {
      const nivel = nivelOperativo(s.rol.nivel);
      if (recurso === "sucursal_operativa") {
        permitir(s, 1);
        exigir(method === "PATCH", "Método inválido.", 405);
        const branch = opcional(b.id_sucursal);
        if (branch) await branchActiva(tx, branch);
        await guardarSucursalOperativa(s.id, branch);
        return { id_sucursal: branch };
      }
      if (recurso === "correcciones_entrega") {
        permitir(s, 1, 2);
        camposCorreccion(b, [
          "ci_destinatario",
          "nombre_destinatario",
          "telefono_destinatario",
          "observaciones",
        ]);
        const accion = elegir(b.accion, ["corregir", "anular"]);
        const motivo = texto(b.motivo, 2000, true);
        const initial = await tx.detalle_documento.findUnique({
          where: { id_detalle: id(b.id) },
        });
        exigir(
          initial?.tipo_documento === "entrega",
          "Entrega inexistente.",
          404,
        );
        await paqueteVisible(tx, s, String(initial.id_paquete));
        await tx.$queryRaw`SELECT id_paquete FROM paquete WHERE id_paquete=${initial.id_paquete} FOR UPDATE`;
        const before = await tx.detalle_documento.findUniqueOrThrow({
          where: { id_detalle: initial.id_detalle },
          include: { documento: true, paquete: true },
        });
        const branch = sucursalOperativa(
          s,
          String(before.documento.id_sucursal),
        );
        await branchActiva(tx, branch);
        exigir(!before.anulado_en, "Esta entrega ya fue anulada.", 409);
        exigir(
          before.paquete.estado === "entregado",
          "El paquete ya no corresponde a una entrega vigente.",
          409,
        );
        let after;
        if (accion === "anular") {
          after = await tx.detalle_documento.update({
            where: { id_detalle: before.id_detalle },
            data: { anulado_en: await fechaOperacion(tx) },
          });
          await tx.paquete.update({
            where: { id_paquete: before.id_paquete },
            data: {
              estado: "recibido",
              fecha_entrega: null,
              id_locker: null,
              id_sucursal_actual: before.documento.id_sucursal,
            },
          });
          await tx.$queryRaw`SELECT generar_recargos(CURRENT_TIMESTAMP, ${before.id_paquete})`;
        } else {
          after = await tx.detalle_documento.update({
            where: { id_detalle: before.id_detalle },
            data: {
              ci_destinatario: texto(b.ci_destinatario, 30) || null,
              nombre_destinatario: texto(b.nombre_destinatario, 150) || null,
              telefono_destinatario: texto(b.telefono_destinatario, 30) || null,
              observaciones: texto(b.observaciones, 2000),
            },
          });
        }
        await tx.auditoria_operacion.create({
          data: {
            entidad: "entrega",
            id_registro: before.id_detalle,
            accion,
            motivo,
            antes: jsonAuditoria(before),
            despues: jsonAuditoria({
              detalle: after,
              paquete: await tx.paquete.findUniqueOrThrow({
                where: { id_paquete: before.id_paquete },
              }),
            }),
            id_empleado: s.id_persona,
            id_sucursal: before.documento.id_sucursal,
            fecha: await fechaOperacion(tx),
          },
        });
        return { id: after.id_detalle };
      }
      if (recurso === "correcciones_pago") {
        permitir(s, 1, 2);
        camposCorreccion(b, ["pagador", "medio", "observaciones"]);
        const accion = elegir(b.accion, ["corregir", "anular"]);
        const motivo = texto(b.motivo, 2000, true);
        const initial = await tx.movimiento.findUnique({
          where: { id_movimiento: id(b.id) },
        });
        exigir(initial?.tipo === "entrada", "Cobro inexistente.", 404);
        await paqueteVisible(tx, s, String(initial.id_paquete));
        const branch = sucursalOperativa(s, String(initial.id_sucursal));
        await branchActiva(tx, branch);
        await tx.$queryRaw`SELECT id_paquete FROM paquete WHERE id_paquete=${initial.id_paquete} FOR UPDATE`;
        const before = await tx.movimiento.findMany({
          where: { id_operacion: initial.id_operacion, tipo: "entrada" },
          orderBy: { id_movimiento: "asc" },
        });
        exigir(
          before.length && before.every((m) => !m.anulado_en),
          "El cobro ya fue anulado.",
          409,
        );
        const paquete = await tx.paquete.findUniqueOrThrow({
          where: { id_paquete: initial.id_paquete },
        });
        const ids = before.map((m) => m.id_movimiento);
        if (accion === "anular") {
          exigir(
            paquete.estado !== "entregado",
            "Anule primero la entrega antes de anular su cobro.",
            409,
          );
          exigir(
            !(await tx.movimiento.count({
              where: {
                id_paquete: paquete.id_paquete,
                tipo: "salida",
                anulado_en: null,
              },
            })),
            "El paquete tiene una devolución registrada; requiere revisión administrativa.",
            409,
          );
          if (before.some((m) => m.id_pago_anticipado)) {
            await tx.pago_pendiente.upsert({
              where: {
                id_paquete_concepto_numero_periodo: {
                  id_paquete: paquete.id_paquete,
                  concepto: "almacenamiento",
                  numero_periodo: 0,
                },
              },
              create: {
                id_paquete: paquete.id_paquete,
                concepto: "almacenamiento",
                numero_periodo: 0,
                monto: paquete.importe_inicial,
                generado_en: paquete.fecha_ingreso,
                vence_en: paquete.fecha_limite,
              },
              update: {},
            });
          }
          await tx.movimiento.updateMany({
            where: { id_movimiento: { in: ids } },
            data: {
              anulado_en: await fechaOperacion(tx),
              id_pago_pendiente: null,
              id_pago_anticipado: null,
            },
          });
        } else {
          await tx.movimiento.updateMany({
            where: { id_movimiento: { in: ids } },
            data: {
              pagador: elegir(b.pagador, ["cliente", "destinatario"]),
              medio: elegir(b.medio, ["efectivo", "qr", "transferencia"]),
              observaciones: texto(b.observaciones, 2000) || null,
            },
          });
        }
        const after = await tx.movimiento.findMany({
          where: { id_movimiento: { in: ids } },
          orderBy: { id_movimiento: "asc" },
        });
        await tx.auditoria_operacion.create({
          data: {
            entidad: "pago",
            id_registro: before[0].id_movimiento,
            accion,
            motivo,
            antes: jsonAuditoria({ movimientos: before, paquete }),
            despues: jsonAuditoria(after),
            id_empleado: s.id_persona,
            id_sucursal: initial.id_sucursal,
            fecha: await fechaOperacion(tx),
          },
        });
        return { id: before[0].id_movimiento };
      }
      if (recurso === "clientes") {
        permitir(s, 1, 2);
        if (method === "POST") {
          const p = await tx.persona.create({
            data: {
              nombre: texto(b.nombre, 150, true),
              ci: texto(b.ci, 30) || null,
              telefono: texto(b.telefono, 30) || null,
              correo: texto(b.correo, 150) || null,
            },
          });
          return tx.cliente.create({
            data: {
              id_cliente: p.id_persona,
              observaciones: texto(b.observaciones, 1000) || null,
            },
          });
        }
        const c = await tx.cliente.findUnique({
          where: { id_cliente: id(b.id) },
          include: { persona: { include: { usuario: true } } },
        });
        exigir(c, "Cliente inexistente.", 404);
        if (b.accion === "crear_cuenta" && method === "PATCH") {
          permitir(s, 1);
          exigir(
            !c.persona.usuario && c.persona.activo,
            "El cliente ya tiene una cuenta o está inactivo.",
          );
          const nombre = texto(b.nombre, 100, true),
            apellido = texto(b.apellido, 100);
          exigir(
            `${nombre} ${apellido}`.length <= 150,
            "El nombre completo no debe superar 150 caracteres.",
          );
          const correo = texto(b.correo, 150, true).toLowerCase();
          exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo), "Correo inválido.");
          const ci = texto(b.ci ?? c.persona.ci, 20, true);
          exigir(
            !c.persona.ci || ci === c.persona.ci,
            "El CI registrado del cliente debe conservarse.",
          );
          const password = texto(b.password, 200, true);
          exigir(
            password.length >= 8,
            "La contraseña requiere al menos 8 caracteres.",
          );
          const rol = await tx.rol.findUniqueOrThrow({ where: { nivel: 4 } });
          await tx.usuario.create({
            data: {
              nombre,
              apellido,
              ci,
              correo,
              telefono: c.persona.telefono,
              password: await bcrypt.hash(password, 10),
              rolId: rol.id_rol,
              id_persona: c.id_cliente,
            },
          });
          await tx.persona.update({
            where: { id_persona: c.id_cliente },
            data: { nombre: `${nombre} ${apellido}`.trim(), correo, ci },
          });
          return { id: c.id_cliente };
        }
        const data = {
          nombre: texto(b.nombre, 150, true),
          ci: texto(b.ci, 30) || null,
          telefono: texto(b.telefono, 30) || null,
          correo: texto(b.correo, 150) || null,
          ...(nivel === 1 && typeof b.activo === "boolean"
            ? { activo: b.activo }
            : {}),
        };
        // Los clientes con cuenta conservan los identificadores usados para autenticarse.
        exigir(
          !c.persona.usuario ||
            (data.ci === c.persona.ci &&
              data.correo === c.persona.correo &&
              data.nombre === c.persona.nombre),
          "El nombre de una cuenta se cambia desde Mi cuenta; su CI y correo se conservan.",
        );
        await tx.persona.update({ where: { id_persona: c.id_cliente }, data });
        if (c.persona.usuario)
          await tx.usuario.update({
            where: { id: c.persona.usuario.id },
            data: {
              telefono: data.telefono,
              ...(typeof b.activo === "boolean" && nivel === 1
                ? { activo: b.activo }
                : {}),
            },
          });
        return tx.cliente.update({
          where: { id_cliente: c.id_cliente },
          data: { observaciones: texto(b.observaciones, 1000) || null },
        });
      }
      if (recurso === "personal") {
        permitir(s, 1);
        const account =
          method === "PATCH"
            ? await tx.usuario.findUnique({
                where: { id: Number(b.id) },
                include: { rol: true },
              })
            : null;
        if (method === "PATCH")
          exigir(
            account && account.rol.nivel !== 4,
            "Empleado inexistente.",
            404,
          );
        const level = numero(b.nivel, 1, 5);
        exigir([1, 2, 3, 5].includes(level), "Cargo inválido.");
        const superAdmin = s.rol.nivel === NIVEL_SUPERADMINISTRADOR;
        exigir(
          level !== 5 || (account?.rol.nivel === 5 && superAdmin),
          "No se pueden crear ni promover cuentas a SuperAdministrador.",
          403,
        );
        exigir(
          account?.rol.nivel !== 5 || superAdmin,
          "Solo el SuperAdministrador puede modificar su cuenta.",
          403,
        );
        exigir(
          account?.rol.nivel !== 5 ||
            (level === 5 &&
              b.activo !== false &&
              texto(b.correo, 150, true).toLowerCase() === account.correo),
          "El SuperAdministrador debe conservar su rol, correo y acceso activo.",
        );
        exigir(
          level !== 1 ||
            superAdmin ||
            (method === "PATCH" && account?.rol.nivel === 1),
          "Solo el SuperAdministrador puede crear o promover administradores.",
          403,
        );
        const branch = id(b.id_sucursal);
        await branchActiva(tx, branch);
        const role = await tx.rol.findUniqueOrThrow({
          where: { nivel: level },
        });
        const job = await tx.cargo.findUniqueOrThrow({
          where: {
            nombre: esAdministrador(level)
              ? "administrador"
              : level === 2
                ? "recepcionista"
                : "encargado_almacenes",
          },
        });
        const nombre = texto(b.nombre, 100, true),
          apellido = texto(b.apellido, 100, true),
          correo = texto(b.correo, 150, true).toLowerCase(),
          ci = texto(b.ci, 20, true),
          telefono = texto(b.telefono, 20) || null;
        exigir(
          `${nombre} ${apellido}`.length <= 150,
          "El nombre completo no debe superar 150 caracteres.",
        );
        exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo), "Correo inválido.");
        if (method === "POST") {
          const imagen = b.imagen;
          exigir(
            imagenCloudinaryValida(imagen),
            "Indique una imagen válida de Cloudinary.",
          );
          const password = texto(b.password, 200, true);
          exigir(
            password.length >= 8,
            "La contraseña requiere al menos 8 caracteres.",
          );
          const hash = await bcrypt.hash(password, 10);
          const p = await tx.persona.create({
            data: { nombre: `${nombre} ${apellido}`, ci, correo, telefono },
          });
          await tx.empleado.create({
            data: {
              id_empleado: p.id_persona,
              imagen,
              id_sucursal: branch,
              id_cargo: job.id_cargo,
              usuario: correo,
              password_hash: hash,
            },
          });
          await tx.usuario.create({
            data: {
              nombre,
              apellido,
              ci,
              correo,
              telefono,
              password: hash,
              rolId: role.id_rol,
              id_persona: p.id_persona,
            },
          });
          return { id: p.id_persona };
        }
        exigir(
          account && account.rol.nivel !== 4,
          "Empleado inexistente.",
          404,
        );
        exigir(
          account.id !== s.id || (b.activo !== false && esAdministrador(level)),
          "No puede quitarse su propio acceso de administrador.",
        );
        const activo = b.activo !== false;
        const password = texto(b.password, 200);
        exigir(
          !password || password.length >= 8,
          "La contraseña requiere al menos 8 caracteres.",
        );
        const hash = password ? await bcrypt.hash(password, 10) : undefined;
        await tx.persona.update({
          where: { id_persona: account.id_persona },
          data: {
            nombre: `${nombre} ${apellido}`,
            ci,
            correo,
            telefono,
            activo,
          },
        });
        await tx.empleado.update({
          where: { id_empleado: account.id_persona },
          data: {
            id_sucursal: branch,
            id_cargo: job.id_cargo,
            usuario: correo,
            activo,
            ...(hash ? { password_hash: hash } : {}),
          },
        });
        await tx.usuario.update({
          where: { id: account.id },
          data: {
            nombre,
            apellido,
            ci,
            correo,
            telefono,
            rolId: role.id_rol,
            activo,
            ...(hash ? { password: hash } : {}),
          },
        });
        return { id: account.id };
      }
      if (recurso === "sucursales") {
        permitir(s, 1);
        if (method === "DELETE")
          return tx.sucursal.delete({ where: { id_sucursal: id(b.id) } });
        const data = {
          nombre: texto(b.nombre, 100, true),
          direccion: texto(b.direccion, 500) || null,
          activa: b.activa !== false,
        };
        return method === "POST"
          ? tx.sucursal.create({ data })
          : tx.sucursal.update({ where: { id_sucursal: id(b.id) }, data });
      }
      if (recurso === "lockers") {
        permitir(s, 1, 3);
        if (b.accion === "deshabilitar") {
          exigir(method === "PATCH", "Método inválido.", 405);
          const locker = await tx.locker.findUnique({
            where: { id_locker: id(b.id) },
            include: { paquete: true, reserva: true },
          });
          exigir(locker, "Locker inexistente.", 404);
          sucursal(s, String(locker.id_sucursal));
          exigir(
            !locker.paquete && !locker.reserva,
            "Reubique el paquete antes de deshabilitar este locker.",
            409,
          );
          return tx.locker.update({
            where: { id_locker: locker.id_locker },
            data: { habilitado: false },
          });
        }
        const branch = sucursal(s, b.id_sucursal);
        await branchActiva(tx, branch);
        const size = numero(b.tamanio, 1, 3);
        exigir(Number.isInteger(size), "Tamaño inválido.");
        if (method === "POST")
          return tx.locker.create({
            data: {
              id_sucursal: branch,
              codigo: texto(b.codigo, 30, true),
              tamanio: size,
              habilitado: b.habilitado !== false,
            },
          });
        const l = await tx.locker.findUnique({
          where: { id_locker: id(b.id) },
          include: { paquete: true, reserva: true },
        });
        exigir(l, "Locker inexistente.", 404);
        sucursal(s, String(l.id_sucursal));
        exigir(
          !l.paquete && !l.reserva,
          "Libere o reubique el paquete antes de modificar este locker.",
        );
        return tx.locker.update({
          where: { id_locker: l.id_locker },
          data: {
            id_sucursal: branch,
            codigo: texto(b.codigo, 30, true),
            tamanio: size,
            habilitado: b.habilitado !== false,
          },
        });
      }
      if (recurso === "recepciones") {
        permitir(s, 1, 2);
        exigir(method === "POST", "Método inválido.", 405);
        const branch = sucursalOperativa(s, b.id_sucursal);
        const destino = id(b.id_sucursal_destino);
        await branchActiva(tx, destino);
        await branchActiva(tx, branch);
        const c =
          b.cliente_nuevo === true
            ? await tx.cliente.create({
                data: {
                  persona: {
                    create: {
                      nombre: texto(b.cliente_nombre, 150, true),
                      ci: texto(b.cliente_ci, 30, true),
                      telefono: texto(b.cliente_telefono, 30) || null,
                    },
                  },
                },
                include: { persona: true },
              })
            : await tx.cliente.findUnique({
                where: { id_cliente: id(b.id_cliente) },
                include: { persona: true },
              });
        exigir(c?.persona.activo, "Seleccione un cliente activo.");
        exigir(
          Array.isArray(b.paquetes) &&
            b.paquetes.length > 0 &&
            b.paquetes.length <= 50,
          "Registre entre 1 y 50 paquetes.",
        );
        const config = await tx.configuracion.findUniqueOrThrow({
          where: { id: 1 },
        });
        const fecha = await fechaOperacion(tx);
        const doc = await tx.documento.create({
          data: {
            tipo: "recepcion",
            fecha,
            id_sucursal: branch,
            id_sucursal_destino: destino,
            id_empleado: s.id_persona,
            id_cliente: c.id_cliente,
            observaciones: texto(b.observaciones, 2000) || null,
          },
        });
        const pendiente =
          branch === destino
            ? null
            : await tx.traslado.create({
                data: {
                  id_sucursal_origen: branch,
                  id_sucursal_destino: destino,
                  id_empleado: s.id_persona,
                },
              });
        const porAsignar: { id: bigint; size: number }[] = [];
        for (const raw of b.paquetes) {
          exigir(
            raw && typeof raw === "object" && !Array.isArray(raw),
            "Revise los datos del paquete.",
          );
          const row = raw as Body;
          const recipientId = opcional(row.id_destinatario);
          const recipient = recipientId
            ? await tx.cliente.findUnique({
                where: { id_cliente: recipientId },
                include: { persona: true },
              })
            : null;
          exigir(
            !recipientId || recipient?.persona.activo,
            "Destinatario inválido.",
          );
          const x = numero(row.dimension_x_cm, 0.01, 9999.99);
          const y = numero(row.dimension_y_cm, 0.01, 9999.99);
          const z = numero(row.dimension_z_cm, 0.01, 9999.99);
          exigir(
            [x, y, z].every(
              (n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-7,
            ),
            "Use hasta dos decimales para las dimensiones.",
          );
          const [{ size }] = await tx.$queryRaw<
            { size: number | null }[]
          >`SELECT categoria_paquete(${x}::numeric,${y}::numeric,${z}::numeric) AS size`;
          exigir(size, "El paquete supera las dimensiones del locker grande.");
          const lockerId = opcional(row.id_locker);
          const reserva = opcional(row.id_locker_reservado);
          exigir(
            pendiente ? !lockerId : !reserva,
            "Seleccione el locker según la sucursal de destino.",
          );
          const p = await tx.paquete.create({
            data: {
              codigo:
                texto(row.codigo, 60) ||
                `PK-${randomUUID().slice(0, 12).toUpperCase()}`,
              descripcion: texto(row.descripcion, 2000, true),
              tamanio: size,
              dimension_x_cm: x,
              dimension_y_cm: y,
              dimension_z_cm: z,
              estado: pendiente ? "pendiente_traslado" : "recibido",
              fecha_ingreso: fecha,
              fecha_limite: new Date(
                fecha.getTime() + config.dias_iniciales * 86400000,
              ),
              id_sucursal_actual: branch,
              id_locker: lockerId,
              modalidad_pago: elegir(row.modalidad_pago, [
                "anticipado",
                "pendiente",
              ]),
              importe_inicial: config.importe_inicial,
              recargo_semanal: config.recargo_semanal,
              id_destinatario: recipientId,
            },
          });
          await tx.detalle_documento.create({
            data: {
              id_documento: doc.id_documento,
              tipo_documento: "recepcion",
              id_paquete: p.id_paquete,
              nombre_destinatario:
                recipient?.persona.nombre ||
                texto(row.nombre_destinatario, 150) ||
                null,
              ci_destinatario:
                recipient?.persona.ci || texto(row.ci_destinatario, 30) || null,
              telefono_destinatario:
                recipient?.persona.telefono ||
                texto(row.telefono_destinatario, 30) ||
                null,
            },
          });
          if (pendiente) {
            await tx.detalle_traslado.create({
              data: {
                id_traslado: pendiente.id_traslado,
                id_paquete: p.id_paquete,
              },
            });
            if (reserva)
              await tx.paquete.update({
                where: { id_paquete: p.id_paquete },
                data: { id_locker_reservado: reserva },
              });
          } else if (!lockerId) {
            porAsignar.push({ id: p.id_paquete, size });
          }
        }
        // Las asignaciones manuales tienen prioridad sobre la búsqueda automática.
        for (const paquete of porAsignar) {
          const [{ locker }] = await tx.$queryRaw<
            { locker: bigint | null }[]
          >`SELECT buscar_locker_libre(${branch},${paquete.size}::smallint) AS locker`;
          if (locker)
            await tx.paquete.update({
              where: { id_paquete: paquete.id },
              data: { id_locker: locker },
            });
        }
        return { id: doc.id_documento };
      }
      if (recurso === "paquetes" || recurso === "ubicaciones") {
        permitir(s, ...(recurso === "ubicaciones" ? [1, 3] : [1, 2]));
        const visible = await paqueteVisible(tx, s, b.id);
        await tx.$queryRaw`SELECT id_paquete FROM paquete WHERE id_paquete=${visible.id_paquete} FOR UPDATE`;
        const p = await paqueteVisible(tx, s, b.id);
        if (!esAdministrador(s.rol.nivel))
          sucursal(s, String(p.id_sucursal_actual));
        exigir(
          ["recibido", "almacenado"].includes(p.estado),
          "El paquete ya fue entregado o está en traslado.",
        );
        if (recurso === "ubicaciones") {
          const l = opcional(b.id_locker);
          exigir(p.id_sucursal_actual, "El paquete no está en una sucursal.");
          if (l)
            exigir(
              await tx.locker.findFirst({
                where: {
                  id_locker: l,
                  id_sucursal: p.id_sucursal_actual,
                  habilitado: true,
                },
              }),
              "Locker no disponible en la sucursal actual.",
            );
          return tx.paquete.update({
            where: { id_paquete: p.id_paquete },
            data: { id_locker: l },
          });
        }
        return tx.paquete.update({
          where: { id_paquete: p.id_paquete },
          data: {
            descripcion: texto(b.descripcion, 2000, true),
          },
        });
      }
      if (recurso === "entregas") {
        permitir(s, 1, 2);
        exigir(method === "POST", "Método inválido.", 405);
        const branch = sucursalOperativa(s, b.id_sucursal);
        await branchActiva(tx, branch);
        const fecha = await fechaOperacion(tx);
        exigir(
          Array.isArray(b.paquetes) &&
            b.paquetes.length > 0 &&
            b.paquetes.length <= 50,
          "Seleccione los paquetes a entregar.",
        );
        const doc = await tx.documento.create({
          data: {
            tipo: "entrega",
            fecha,
            id_empleado: s.id_persona,
            id_sucursal: branch,
            observaciones: texto(b.observaciones, 2000) || null,
          },
        });
        for (const value of b.paquetes) {
          const p = await paqueteVisible(tx, s, value);
          exigir(
            p.id_sucursal_actual === branch,
            "Los paquetes deben estar en la sucursal de entrega.",
          );
          await tx.detalle_documento.create({
            data: {
              id_documento: doc.id_documento,
              tipo_documento: "entrega",
              id_paquete: p.id_paquete,
              ci_destinatario: texto(b.ci_destinatario, 30) || null,
              nombre_destinatario: texto(b.nombre_destinatario, 150) || null,
              telefono_destinatario: texto(b.telefono_destinatario, 30) || null,
            },
          });
        }
        return { id: doc.id_documento };
      }
      if (recurso === "traslados") {
        permitir(s, 1, 3);
        if (method === "POST") {
          const origen = id(b.id_sucursal_origen);
          const destino = id(b.id_sucursal_destino);
          exigir(origen !== destino, "Seleccione otra sucursal de destino.");
          await branchActiva(tx, origen);
          await branchActiva(tx, destino);
          exigir(
            Array.isArray(b.paquetes) &&
              b.paquetes.length > 0 &&
              b.paquetes.length <= 50,
            "Seleccione entre 1 y 50 paquetes pendientes.",
          );
          const ids = [...new Set(b.paquetes.map(id))];
          await tx.$queryRaw`SELECT id_paquete FROM paquete WHERE id_paquete IN (${Prisma.join(ids)}) ORDER BY id_paquete FOR UPDATE`;
          const detalles = await tx.detalle_traslado.findMany({
            where: {
              id_paquete: { in: ids },
              paquete: {
                estado: "pendiente_traslado",
                id_sucursal_actual: origen,
              },
              traslado: {
                estado: "pendiente",
                id_sucursal_origen: origen,
                id_sucursal_destino: destino,
              },
            },
          });
          exigir(
            detalles.length === ids.length &&
              new Set(detalles.map((d) => d.id_paquete)).size === ids.length,
            "La selección contiene paquetes que ya no están pendientes para esta ruta.",
            409,
          );
          const fecha = await fechaOperacion(tx);
          const envio = await tx.traslado.create({
            data: {
              id_sucursal_origen: origen,
              id_sucursal_destino: destino,
              id_empleado: s.id_persona,
              estado: "en_curso",
              fecha_salida: fecha,
              observaciones: texto(b.observaciones, 2000) || null,
            },
          });
          for (const detalle of detalles) {
            await tx.detalle_traslado.update({
              where: { id_detalle_traslado: detalle.id_detalle_traslado },
              data: {
                id_traslado: envio.id_traslado,
                id_traslado_pendiente: detalle.id_traslado,
              },
            });
          }
          await tx.paquete.updateMany({
            where: { id_paquete: { in: ids } },
            data: {
              estado: "en_traslado",
              id_sucursal_actual: null,
              id_locker: null,
            },
          });
          return { id: envio.id_traslado };
        }
        exigir(
          method === "PATCH" && b.accion === "recibir",
          "Operación de traslado inválida.",
          405,
        );
        const traslado = await tx.traslado.findUnique({
          where: { id_traslado: id(b.id) },
        });
        exigir(traslado, "Traslado inexistente.", 404);
        await branchActiva(tx, traslado.id_sucursal_destino);
        const detalle = await tx.detalle_traslado.findFirst({
          where: {
            id_detalle_traslado: id(b.id_detalle),
            id_traslado: traslado.id_traslado,
          },
        });
        exigir(detalle, "Detalle inexistente.");
        await tx.$queryRaw`SELECT confirmar_paquete_traslado(${detalle.id_detalle_traslado},${s.id_persona})::text`;
        return { id: traslado.id_traslado };
      }
      if (recurso === "cobros" || recurso === "devoluciones") {
        permitir(s, 1, 2);
        exigir(
          method === "POST",
          "Los movimientos conservan su historial.",
          405,
        );
        const p = await paqueteVisible(tx, s, b.id_paquete);
        const branch = sucursalOperativa(s, b.id_sucursal);
        await branchActiva(tx, branch);
        const payer = elegir(b.pagador, ["cliente", "destinatario"]),
          medio = elegir(b.medio, ["efectivo", "qr", "transferencia"]);
        if (recurso === "cobros")
          return tx.$queryRaw`SELECT cobrar_paquete(${p.id_paquete},${s.id_persona},${branch},${payer}::varchar,${medio}::varchar) AS total`;
        return tx.$queryRaw`SELECT devolver_pago_paquete(${p.id_paquete},${s.id_persona},${branch},${texto(b.motivo, 2000, true)},${medio}::varchar,${payer}::varchar) AS id`;
      }
      if (recurso === "tarifas") {
        permitir(s, 1);
        exigir(method === "PATCH", "Método inválido.", 405);
        const dias = numero(b.dias_iniciales, 1, 365);
        exigir(Number.isInteger(dias), "Los días deben ser enteros.");
        return tx.configuracion.update({
          where: { id: 1 },
          data: {
            importe_inicial: numero(b.importe_inicial, 0.01, 9999999),
            recargo_semanal: numero(b.recargo_semanal, 0.01, 9999999),
            dias_iniciales: dias,
            actualizado_en: new Date(),
          },
        });
      }
      if (recurso === "notificaciones") {
        if (method === "PATCH" && esAdministrador(s.rol.nivel)) {
          camposCorreccion(b, []);
          elegir(b.accion, ["anular"]);
          const motivo = texto(b.motivo, 2000, true);
          const notificationId = id(b.id);
          await tx.$queryRaw`SELECT id_notificacion FROM notificacion WHERE id_notificacion=${notificationId} FOR UPDATE`;
          const before = await tx.notificacion.findUnique({
            where: { id_notificacion: notificationId },
            include: { pago_pendiente: { include: { paquete: true } } },
          });
          exigir(before, "Aviso inexistente.", 404);
          exigir(!before.anulado_en, "El aviso ya está anulado.", 409);
          const after = await tx.notificacion.update({
            where: { id_notificacion: notificationId },
            data: {
              anulado_en: await fechaOperacion(tx),
              motivo_anulacion: motivo,
            },
          });
          await tx.auditoria_operacion.create({
            data: {
              entidad: "notificacion",
              id_registro: notificationId,
              accion: "anular",
              motivo,
              antes: jsonAuditoria(before),
              despues: jsonAuditoria(after),
              id_empleado: s.id_persona,
              id_sucursal:
                before.pago_pendiente.paquete.id_sucursal_actual ||
                s.persona.empleado!.id_sucursal,
              fecha: await fechaOperacion(tx),
            },
          });
          return { id: notificationId };
        }
        if (method === "POST") {
          permitir(s, 1);
          // Prisma calcula algunos defaults de fecha en el cliente; el registro
          // del aviso debe usar el reloj de la transacción de PostgreSQL.
          const [reloj] = await tx.$queryRaw<
            { fecha: Date }[]
          >`SELECT CURRENT_TIMESTAMP AS fecha`;
          return tx.notificacion.create({
            data: {
              realizado_en: reloj.fecha,
              id_pago_pendiente: id(b.id_pago_pendiente),
              tipo: elegir(b.tipo, [
                "recordatorio_1_dia",
                "recordatorio_2_dias",
              ]),
              telefono: texto(b.telefono, 30, true),
              contenido: texto(b.contenido, 4000, true),
              id_empleado: s.id_persona,
            },
          });
        }
        if (b.accion) permitir(s, 1);
        permitir(s, 4);
        const n = await tx.notificacion.findFirst({
          where: {
            anulado_en: null,
            id_notificacion: id(b.id),
            pago_pendiente: { paquete: filtroPaquete(s) },
          },
        });
        exigir(n, "Aviso inexistente.", 404);
        return tx.notificacion_lectura.upsert({
          where: {
            id_usuario_id_notificacion: {
              id_usuario: s.id,
              id_notificacion: n.id_notificacion,
            },
          },
          create: {
            id_usuario: s.id,
            id_notificacion: n.id_notificacion,
            oculta: method === "DELETE",
          },
          update: { leido_en: new Date(), oculta: method === "DELETE" },
        });
      }
      if (recurso === "cuenta") {
        exigir(method === "PATCH", "Método inválido.", 405);
        const nombre = texto(b.nombre, 100, true),
          apellido = texto(b.apellido, 100, true),
          telefono = texto(b.telefono, 20) || null;
        const data = { nombre, apellido, telefono };
        const password = texto(b.password, 200);
        if (password) {
          const account = await tx.usuario.findUniqueOrThrow({
            where: { id: s.id },
          });
          exigir(
            await bcrypt.compare(
              texto(b.password_actual, 200, true),
              account.password,
            ),
            "La contraseña actual es incorrecta.",
          );
          exigir(
            password.length >= 8,
            "La nueva contraseña requiere al menos 8 caracteres.",
          );
          const hash = await bcrypt.hash(password, 10);
          await tx.usuario.update({
            where: { id: s.id },
            data: { password: hash },
          });
          if (nivel !== 4)
            await tx.empleado.update({
              where: { id_empleado: s.id_persona },
              data: { password_hash: hash },
            });
        }
        await tx.persona.update({
          where: { id_persona: s.id_persona },
          data: { nombre: `${nombre} ${apellido}`, telefono },
        });
        if (b.imagen !== undefined && nivel !== 4) {
          exigir(
            imagenCloudinaryValida(b.imagen),
            "La fotografía debe ser una imagen válida de Cloudinary.",
          );
          await tx.empleado.update({
            where: { id_empleado: s.id_persona },
            data: { imagen: b.imagen },
          });
        }
        await tx.usuario.update({ where: { id: s.id }, data });
        return { id: s.id };
      }
      throw new ErrorOperacion("Recurso inexistente.", 404);
    },
    { maxWait: 10000, timeout: 20000 },
  );
}

export function serializar(value: unknown) {
  return JSON.parse(
    JSON.stringify(value, (_, v) => (typeof v === "bigint" ? String(v) : v)),
  );
}
