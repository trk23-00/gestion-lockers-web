import { expect, test } from "@playwright/test";
import pg from "pg";

const imagen =
  "https://res.cloudinary.com/nwplvlm9/image/upload/v1795532976/yalita/1/bd388079-7d06-48e8-8cbb-dfe16b7b80dd.jpg";

test("exige una imagen de Cloudinary y la conserva en el empleado", async ({
  request,
  page,
}) => {
  const credenciales = {
    correo: "admin@lockers.local",
    password: "LockersDemo2026!",
    captcha: "local-dev",
  };
  expect(
    (await request.post("/api/auth/login", { data: credenciales })).ok(),
  ).toBeTruthy();
  const snapshot = await request.get("/api/sgap/datos");
  expect(snapshot.ok()).toBeTruthy();
  const { sucursales } = await snapshot.json();
  const empleado = {
    nombre: "Prueba",
    apellido: "Imagen",
    ci: "86662009",
    correo: "empleado.imagen@lockers.local",
    password: "LockersDemo2026!",
    nivel: 2,
    id_sucursal: sucursales[0].id_sucursal,
  };
  const endpoint = "/api/auth/register-empleado";
  expect((await request.post(endpoint, { data: empleado })).status()).toBe(400);
  expect(
    (
      await request.post(endpoint, {
        data: { ...empleado, imagen: "https://example.com/foto.png" },
      })
    ).status(),
  ).toBe(400);
  const archivoInvalido = await request.post(endpoint, {
    multipart: {
      ...empleado,
      imagen: {
        name: "foto.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("prueba"),
      },
    },
  });
  expect(archivoInvalido.status(), await archivoInvalido.text()).toBe(400);
  const creado = await request.post(endpoint, {
    data: { ...empleado, imagen },
  });
  expect(creado.status(), await creado.text()).toBe(201);
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query(
      "SELECT imagen FROM empleado WHERE usuario=$1",
      [empleado.correo],
    );
    expect(rows).toEqual([{ imagen }]);
  } finally {
    await db.end();
  }

  expect(
    (await page.request.post("/api/auth/login", { data: credenciales })).ok(),
  ).toBeTruthy();
  await page.goto("/registerEmpleado");
  const foto = page.getByLabel("Imagen del empleado");
  await expect(foto).toHaveAttribute("required", "");
  await expect(foto).toHaveAttribute(
    "accept",
    "image/jpeg,image/png,image/webp",
  );
  await foto.setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7ioAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await page.getByLabel("Nombre", { exact: true }).fill("Prueba");
  await page.getByLabel("Apellidos").fill("Formulario");
  await page.getByLabel("Carnet de Identidad").fill("86662010");
  await page
    .getByLabel("Correo Electrónico")
    .fill("empleado.formulario@lockers.local");
  await page.getByLabel("Contraseña").fill("LockersDemo2026!");
  const simularServidor = process.env.SGAP_PRUEBA_CLOUDINARY_SIMULADA !== "1";
  if (simularServidor)
    await page.route("**/api/auth/register-empleado", (route) =>
      route.fulfill({
        status: 503,
        json: { message: "Cloudinary de prueba no disponible." },
      }),
    );
  const submit = page.waitForRequest(
    (req) => req.url().endsWith(endpoint) && req.method() === "POST",
  );
  const upload = page.waitForResponse(
    (res) => res.url().endsWith(endpoint) && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Crear Cuenta" }).click();
  expect((await submit).headers()["content-type"]).toContain(
    "multipart/form-data",
  );
  const respuesta = await upload;
  if (simularServidor) {
    expect(respuesta.status()).toBe(503);
    await expect(
      page.getByText("Cloudinary de prueba no disponible."),
    ).toBeVisible();
  } else {
    expect(respuesta.status(), await respuesta.text()).toBe(201);
    await page.waitForURL("**/paneles/administrador?**");
    const verify = new pg.Client({
      connectionString: process.env.DATABASE_URL,
    });
    await verify.connect();
    try {
      const { rows } = await verify.query(
        "SELECT imagen FROM empleado WHERE usuario=$1",
        ["empleado.formulario@lockers.local"],
      );
      expect(rows).toEqual([
        {
          imagen:
            "https://res.cloudinary.com/pruebas-sgap/image/upload/v1/empleados/simulada.png",
        },
      ]);
    } finally {
      await verify.end();
    }
  }
});

test("muestra el icono de empleado y ubica el pie debajo de ambas columnas", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route("https://res.cloudinary.com/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jG2kAAAAASUVORK5CYII=",
        "base64",
      ),
    }),
  );
  async function entrar(correo: string, panel: string) {
    const login = await page.request.post("/api/auth/login", {
      data: { correo, password: "LockersDemo2026!", captcha: "local-dev" },
    });
    expect(login.ok()).toBeTruthy();
    await page.goto(panel);
  }

  await entrar("recepcion@lockers.local", "/paneles/empleado");
  const topbar = page.getByRole("banner");
  const avatar = topbar.locator("button img");
  await expect(avatar).toHaveAttribute("src", imagen);
  await expect
    .poll(() => avatar.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  const footer = page.getByRole("contentinfo");
  await expect(footer).toHaveText(
    "© 2026 Cofre Express. Todos los derechos reservados.",
  );
  await footer.scrollIntoViewIfNeeded();
  const footerBox = (await footer.boundingBox())!;
  const sidebarBox = (await page
    .getByRole("complementary", { name: "Navegación principal" })
    .boundingBox())!;
  const mainBox = (await page.getByRole("main").boundingBox())!;
  expect(footerBox.x).toBeCloseTo(sidebarBox.x);
  expect(footerBox.x + footerBox.width).toBeCloseTo(mainBox.x + mainBox.width);
  expect(footerBox.y).toBeGreaterThanOrEqual(
    Math.max(sidebarBox.y + sidebarBox.height, mainBox.y + mainBox.height) - 1,
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await entrar("cliente@lockers.local", "/paneles/cliente");
  await expect(
    topbar.getByRole("button", { name: "C", exact: true }),
  ).toBeVisible();
  await expect(avatar).toHaveCount(0);
  await expect(footer).toBeVisible();
  expect((await footer.boundingBox())!.width).toBeCloseTo(
    await page.evaluate(() => document.documentElement.clientWidth),
  );
});
