import { cookies } from "next/headers";
import { esAdministrador } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import {
  COOKIES,
  crearTokenConDato,
  leerTokenConDato,
  opcionesCookie,
} from "@/lib/seguridad";

const COOKIE_SUCURSAL = "sgap_sucursal";
const VIGENCIA_SESION_SEGUNDOS = 60 * 60 * 24;

export async function iniciarSesion(id: number) {
  const cookieStore = await cookies();

  cookieStore.delete(COOKIE_SUCURSAL);
  cookieStore.set(
    COOKIES.SESION,
    crearTokenConDato("sesion", String(id), VIGENCIA_SESION_SEGUNDOS),
    opcionesCookie(VIGENCIA_SESION_SEGUNDOS),
  );
}

export async function cerrarSesion() {
  const cookieStore = await cookies();

  cookieStore.delete(COOKIES.SESION);
  cookieStore.delete(COOKIE_SUCURSAL);
}

export async function guardarSucursalOperativa(
  usuario: number,
  sucursal: bigint | null,
) {
  const store = await cookies();
  if (!sucursal) {
    store.delete(COOKIE_SUCURSAL);
    return;
  }
  store.set(
    COOKIE_SUCURSAL,
    crearTokenConDato(
      "sucursal:" + usuario,
      String(sucursal),
      VIGENCIA_SESION_SEGUNDOS,
    ),
    opcionesCookie(VIGENCIA_SESION_SEGUNDOS),
  );
}

export async function obtenerUsuarioSesion() {
  const cookieStore = await cookies();
  const dato = leerTokenConDato(
    cookieStore.get(COOKIES.SESION)?.value,
    "sesion",
  );
  const id = Number(dato);

  if (!dato || !Number.isInteger(id)) return null;

  const usuario = await prisma.usuario.findUnique({
    where: { id },
    select: {
      id: true,
      nombre: true,
      apellido: true,
      ci: true,
      correo: true,
      telefono: true,
      activo: true,
      id_persona: true,
      persona: {
        select: {
          activo: true,
          empleado: { select: { id_sucursal: true, activo: true, imagen: true } },
        },
      },
      rol: { select: { nombre_rol: true, nivel: true } },
    },
  });
  return usuario?.activo &&
    usuario.persona.activo &&
    (usuario.rol.nivel === 4 || usuario.persona.empleado?.activo)
    ? {
        ...usuario,
        sucursalOperativa: obtenerSucursalOperativa(
          cookieStore.get(COOKIE_SUCURSAL)?.value,
          usuario,
        ),
      }
    : null;
}

function obtenerSucursalOperativa(
  token: string | undefined,
  usuario: { id: number; rol: { nivel: number } },
) {
  if (!esAdministrador(usuario.rol.nivel)) return null;
  const dato = leerTokenConDato(token, "sucursal:" + usuario.id);
  return dato && /^\d{1,18}$/.test(dato) ? BigInt(dato) : null;
}
