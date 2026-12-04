import { ErrorImagenEmpleado } from "@/lib/cloudinary-empleados";
import { Prisma } from "@prisma/client";
import { respuestaErrorPrisma } from "@/lib/errores-db";
import { respuestaError } from "@/lib/api";
import { obtenerUsuarioSesion } from "@/lib/sesion";
import { esAdministrador, NIVEL_SUPERADMINISTRADOR } from "@/lib/roles";
import { registrarUsuario } from "@/lib/usuarios";
import { leerDatosUsuario, NIVEL_ROL } from "@/lib/validaciones";

export async function POST(req: Request) {
  try {
    const sesion = await obtenerUsuarioSesion();

    if (!sesion) {
      return respuestaError("No hay sesión", 401);
    }

    if (!esAdministrador(sesion.rol.nivel)) {
      return respuestaError("No tiene permisos para registrar empleados", 403);
    }

    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== req.headers.get("host"))
      return respuestaError("Origen no permitido", 403);

    const contentType = req.headers.get("content-type") || "";
    let body;
    if (contentType.startsWith("multipart/form-data")) {
      try {
        body = Object.fromEntries(await req.formData());
      } catch {
        return respuestaError("Formulario de imagen inválido", 400);
      }
    } else {
      body = await req.json();
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return respuestaError("Formulario inválido", 400);
    }
    const nivel = Number(body.nivel);

    if (
      nivel !== NIVEL_ROL.ADMINISTRADOR &&
      nivel !== NIVEL_ROL.RECEPCIONISTA &&
      nivel !== NIVEL_ROL.ALMACENERO
    ) {
      return respuestaError("El cargo no es válido", 400);
    }
    if (
      nivel === NIVEL_ROL.ADMINISTRADOR &&
      sesion.rol.nivel !== NIVEL_SUPERADMINISTRADOR
    ) {
      return respuestaError(
        "Solo el SuperAdministrador puede crear administradores",
        403,
      );
    }

    return await registrarUsuario(
      leerDatosUsuario(body),
      nivel,
      String(body.id_sucursal || ""),
      body.imagen,
    );
  } catch (error) {
    if (error instanceof ErrorImagenEmpleado)
      return respuestaError(error.message, error.status);
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return respuestaErrorPrisma(error, false);
    }
    if (error instanceof SyntaxError)
      return respuestaError("Formulario inválido", 400);
    console.error("Error al registrar la cuenta");

    return respuestaError("Error interno del servidor", 500);
  }
}
