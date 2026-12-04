import { randomUUID } from "node:crypto";
import { imagenCloudinaryValida } from "@/lib/validaciones";

export class ErrorImagenEmpleado extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function cloudinary(action: "upload" | "destroy", form: FormData) {
  const {
    CLOUDINARY_CLOUD_NAME: cloud,
    CLOUDINARY_API_KEY: key,
    CLOUDINARY_API_SECRET: secret,
  } = process.env;
  if (!cloud || !/^[\w-]+$/.test(cloud) || !key || !secret) {
    throw new ErrorImagenEmpleado("Cloudinary no está configurado.", 503);
  }
  try {
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloud}/image/${action}`,
      {
        method: "POST",
        headers: {
          Authorization:
            "Basic " + Buffer.from(key + ":" + secret).toString("base64"),
        },
        body: form,
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!response.ok) {
      console.error("Cloudinary rechazó la operación", {
        action,
        status: response.status,
      });
      throw new ErrorImagenEmpleado(
        "Cloudinary no pudo procesar la imagen.",
        502,
      );
    }
    return await response.json();
  } catch (error) {
    if (error instanceof ErrorImagenEmpleado) throw error;
    throw new ErrorImagenEmpleado("No se pudo conectar con Cloudinary.", 502);
  }
}

export async function subirImagenEmpleado(file: File) {
  if (
    !file.size ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw new ErrorImagenEmpleado(
      "Seleccione una imagen JPG, PNG o WebP.",
      400,
    );
  if (file.size > 4 * 1024 * 1024)
    throw new ErrorImagenEmpleado("La imagen no puede superar 4 MB.", 413);

  const publicId = "empleados/" + randomUUID();
  const form = new FormData();
  form.set("file", file);
  form.set("public_id", publicId);
  form.set("overwrite", "false");
  form.set("allowed_formats", "jpg,png,webp");
  const { secure_url } = await cloudinary("upload", form);
  if (!imagenCloudinaryValida(secure_url)) {
    await quitarImagenEmpleado(publicId);
    throw new ErrorImagenEmpleado(
      "Cloudinary no devolvió una URL de imagen válida.",
      502,
    );
  }
  return { url: secure_url, publicId };
}

export async function quitarImagenEmpleado(publicId: string) {
  const form = new FormData();
  form.set("public_id", publicId);
  try {
    await cloudinary("destroy", form);
  } catch {
    console.error("No se pudo limpiar la imagen del registro de empleado.");
  }
}
