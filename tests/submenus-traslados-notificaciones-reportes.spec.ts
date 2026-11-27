import {
  test,
  expect as baseExpect,
  type APIRequestContext,
} from "@playwright/test";
import pg from "pg";
import type { DashboardData } from "../components/paneles-compartidos/sgap-types";
const expect = baseExpect.configure({ timeout: 15000 });
test.use({ actionTimeout: 15000 });

test("submenús y cambios de estado conservan paquetes y avisos", async ({
  playwright,
  browser,
}) => {
  if (
    !/^lockers_test_\d+$/.test(
      new URL(process.env.DATABASE_URL!).pathname.slice(1),
    )
  )
    throw Error("Se requiere DB temporal");
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const apis: APIRequestContext[] = [];
  const contexts = [];
  async function login(correo: string) {
    const api = await playwright.request.newContext({
      baseURL: process.env.TEST_BASE_URL,
    });
    apis.push(api);
    const res = await api.post("/api/auth/login", {
      data: { correo, password: "LockersDemo2026!", captcha: "local-dev" },
    });
    expect(res.status(), await res.text()).toBe(200);
    return api;
  }
  async function call(
    api: APIRequestContext,
    resource: string,
    data: object,
    method = "POST",
    status = 200,
  ) {
    const res = await api.fetch(`/api/sgap/${resource}`, { method, data });
    expect(res.status(), await res.text()).toBe(status);
    return res.json();
  }
  try {
    const admin = await login("admin@lockers.local"),
      warehouse = await login("almacen@lockers.local"),
      recep = await login("recepcion@lockers.local"),
      client = await login("cliente@lockers.local");
    const snapshot = async (api = admin): Promise<DashboardData> =>
      (await api.get("/api/sgap/datos")).json();
    let data = await snapshot();
    const central = data.sucursales.find(
      (s) => s.nombre === "Central",
    )!.id_sucursal;
    const norte = data.sucursales.find(
      (s) => s.nombre === "Norte",
    )!.id_sucursal;
    const customer = data.clientes.find(
      (c) => c.persona.correo === "cliente@lockers.local",
    )!.id_cliente;
    const tag = `NAV-${Date.now()}`;
    await call(admin, "recepciones", {
      id_sucursal: central,
      id_cliente: customer,
      paquetes: [
        {
          codigo: `${tag}-T`,
          descripcion: "Carga para traslado",
          tamanio: "1",
          modalidad_pago: "pendiente",
        },
        {
          codigo: `${tag}-N`,
          descripcion: "Carga para aviso",
          tamanio: "1",
          modalidad_pago: "pendiente",
          telefono_destinatario: "70001020",
        },
      ],
    });
    data = await snapshot();
    const transferPackage = data.paquetes.find((p) => p.codigo === `${tag}-T`)!;
    const noticePackage = data.paquetes.find((p) => p.codigo === `${tag}-N`)!;
    await db.query(
      "UPDATE pago_pendiente SET vence_en=((CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')::date+1)::timestamp AT TIME ZONE 'America/La_Paz' WHERE id_paquete=$1",
      [noticePackage.id_paquete],
    );
    await call(warehouse, "traslados", {
      id_sucursal_origen: central,
      id_sucursal_destino: norte,
      paquetes: [transferPackage.id_paquete],
    });
    data = await snapshot();
    const transfer = data.traslados.find((t) =>
      t.detalle_traslado.some(
        (d) => d.paquete.id_paquete === transferPackage.id_paquete,
      ),
    )!;
    const ctx = await browser.newContext({
      storageState: await admin.storageState(),
      viewport: { width: 1440, height: 1000 },
      reducedMotion: "reduce",
    });
    contexts.push(ctx);
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      "/paneles/administrador?seccion=traslados&vista=Crear%20traslado",
    );
    const menu = page.locator("#submenu-traslados");
    for (const label of [
      "Crear traslado",
      "Despacho",
      "Historial",
      "Editar",
      "Despachar",
    ])
      await expect(
        menu.getByRole("button", { name: label, exact: true }),
      ).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);
    await page
      .locator("main")
      .getByRole("button", { name: "Crear traslado", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancelar", exact: true })
      .click();
    await menu.getByRole("button", { name: "Despachar", exact: true }).click();
    const row = page
      .locator("tbody tr")
      .filter({ hasText: `TR-${transfer.id_traslado}` });
    await row.getByRole("button", { name: "Despachar", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Guardar", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await menu.getByRole("button", { name: "Despacho", exact: true }).click();
    await expect(row).toContainText("En traslado");
    await expect(row.getByRole("button")).toHaveCount(0);
    await menu.getByRole("button", { name: "Editar", exact: true }).click();
    await row
      .getByRole("button", { name: `Recibir ${tag}-T`, exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Guardar", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await menu.getByRole("button", { name: "Historial", exact: true }).click();
    await expect(row).toContainText("Recibido");
    await expect(row.getByRole("button")).toHaveCount(0);
    data = await snapshot();
    expect(
      data.paquetes.find((p) => p.id_paquete === transferPackage.id_paquete)!
        .id_sucursal_actual,
    ).toBe(norte);
    await page.goto(
      "/paneles/administrador?seccion=traslados&vista=Recepciones",
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Traslados / Editar",
    );
    await page.goto(
      "/paneles/administrador?seccion=notificaciones&vista=Crear%20notificaci%C3%B3n",
    );
    const noticeMenu = page.locator("#submenu-notificaciones");
    for (const label of [
      "Crear notificación",
      "Editar",
      "Por realizar",
      "Realizadas",
    ])
      await expect(
        noticeMenu.getByRole("button", { name: label, exact: true }),
      ).toBeVisible();
    const pendingRow = page.locator("tbody tr").filter({ hasText: `${tag}-N` });
    await pendingRow
      .getByRole("button", { name: "Crear notificación", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Guardar", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    data = await snapshot();
    const notice = data.notificaciones.find(
      (n) => n.pago_pendiente.id_paquete === noticePackage.id_paquete,
    )!;
    expect(
      (await snapshot(client)).notificaciones.some(
        (n) => n.id_notificacion === notice.id_notificacion,
      ),
    ).toBeTruthy();
    for (const api of [warehouse, recep, client])
      await call(
        api,
        "notificaciones",
        {
          id: notice.id_notificacion,
          accion: "anular",
          motivo: "No permitido",
        },
        "PATCH",
        403,
      );
    await noticeMenu
      .getByRole("button", { name: "Editar", exact: true })
      .click();
    await pendingRow
      .getByRole("button", { name: "Cambiar estado", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByLabel("Motivo de anulación")
      .fill("Registro duplicado en la comunicación");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Confirmar anulación", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      pendingRow.filter({ hasText: "Registro duplicado" }),
    ).toContainText("Anulada");
    expect(
      (await snapshot(client)).notificaciones.some(
        (n) => n.id_notificacion === notice.id_notificacion,
      ),
    ).toBeFalsy();
    expect(
      (
        await db.query(
          "SELECT count(*) AS n FROM auditoria_operacion WHERE entidad='notificacion' AND id_registro=$1",
          [notice.id_notificacion],
        )
      ).rows[0].n,
    ).toBe("1");
    await call(
      admin,
      "notificaciones",
      { id: notice.id_notificacion, accion: "anular", motivo: "Reintento" },
      "PATCH",
      409,
    );
    await noticeMenu
      .getByRole("button", { name: "Por realizar", exact: true })
      .click();
    await expect(pendingRow).toContainText("Por realizar");
    await expect(pendingRow.getByRole("button")).toHaveCount(0);
    await noticeMenu
      .getByRole("button", { name: "Editar", exact: true })
      .click();
    await pendingRow
      .getByRole("button", { name: "Marcar realizada", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Guardar", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(
      Number(
        (
          await db.query(
            "SELECT count(*) AS n FROM notificacion WHERE id_pago_pendiente=$1",
            [noticePackage.pago_pendiente[0].id_pago_pendiente],
          )
        ).rows[0].n,
      ),
    ).toBe(2);
    await noticeMenu
      .getByRole("button", { name: "Realizadas", exact: true })
      .click();
    await expect(pendingRow).toContainText("Realizada");
    await expect(pendingRow).toHaveCount(1);
    await page.goto(
      "/paneles/administrador?seccion=reportes&vista=Operaci%C3%B3n",
    );
    const reportMenu = page.locator("#submenu-reportes");
    for (const label of ["Operación", "Ocupación", "Traslados", "Caja"]) {
      await reportMenu
        .getByRole("button", { name: label, exact: true })
        .click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        `Reportes / ${label}`,
      );
    }
    await expect(page.getByRole("tab")).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Abrir menú" }).click();
    await expect(
      reportMenu.getByRole("button", { name: "Caja", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    expect(errors).toEqual([]);
    for (const [api, role] of [
      [warehouse, "almacenes"],
      [recep, "empleado"],
      [client, "cliente"],
    ] as const) {
      const other = await browser.newContext({
        storageState: await api.storageState(),
      });
      contexts.push(other);
      const tab = await other.newPage();
      await tab.goto(
        `/paneles/${role}?seccion=${role === "cliente" ? "notificaciones" : "traslados"}`,
      );
      if (role === "empleado") {
        await expect(
          tab
            .locator("#submenu-traslados")
            .getByRole("button", { name: "En curso", exact: true }),
        ).toBeVisible();
        await expect(
          tab.getByRole("button", { name: "Despachar", exact: true }),
        ).toHaveCount(0);
      }
      if (role === "almacenes")
        await expect(
          tab
            .locator("#submenu-traslados")
            .getByRole("button", { name: "Crear traslado", exact: true }),
        ).toBeVisible();
      if (role === "cliente") {
        await expect(
          tab
            .locator("#submenu-notificaciones")
            .getByRole("button", { name: "Recibidas", exact: true }),
        ).toBeVisible();
        await expect(
          tab.getByRole("button", { name: "Crear notificación", exact: true }),
        ).toHaveCount(0);
      }
    }
  } finally {
    for (const ctx of contexts) await ctx.close();
    for (const api of apis) await api.dispose();
    await db.end();
  }
});
