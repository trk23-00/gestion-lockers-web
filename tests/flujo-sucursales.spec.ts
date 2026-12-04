import { expect, test, type APIRequestContext } from "@playwright/test";
import type { DashboardData } from "../components/paneles-compartidos/sgap-types";

test("registra destino, reserva el locker y cierra únicamente paquetes despachados", async ({
  playwright,
}) => {
  async function login(correo: string) {
    const api = await playwright.request.newContext({
      baseURL: process.env.TEST_BASE_URL,
    });
    const result = await api.post("/api/auth/login", {
      data: { correo, password: "LockersDemo2026!", captcha: "local-dev" },
    });
    expect(result.ok(), await result.text()).toBeTruthy();
    return api;
  }
  async function write(
    api: APIRequestContext,
    recurso: string,
    data: object,
    status = 200,
    method = "POST",
  ) {
    const result = await api.fetch("/api/sgap/" + recurso, { method, data });
    const json = await result.json();
    expect(result.status(), JSON.stringify(json)).toBe(status);
    return json.result;
  }
  async function panel(api: APIRequestContext): Promise<DashboardData> {
    const result = await api.get("/api/sgap/datos");
    expect(result.ok()).toBeTruthy();
    return result.json();
  }
  const admin = await login("admin@lockers.local");
  const recep = await login("recepcion@lockers.local");
  const almacen = await login("almacen@lockers.local");
  try {
    const first = await panel(admin);
    const central = first.sucursales.find(
      (s) => s.nombre === "Central",
    )!.id_sucursal;
    const norte = first.sucursales.find(
      (s) => s.nombre === "Norte",
    )!.id_sucursal;
    const cliente = first.clientes[0].id_cliente;
    const locker = first.lockers.find(
      (l) => l.id_sucursal === norte && l.tamanio === 2,
    )!;
    const lockerLocal = first.lockers.find(
      (l) => l.id_sucursal === central && l.tamanio === 1,
    )!;
    const datos = {
      id_sucursal: central,
      id_cliente: cliente,
      id_sucursal_destino: norte,
    };
    const chico = {
      dimension_x_cm: 30,
      dimension_y_cm: 15,
      dimension_z_cm: 20,
    };
    const mediano = {
      dimension_x_cm: 35,
      dimension_y_cm: 25,
      dimension_z_cm: 50,
    };
    const pkg = (codigo: string, dimensions = chico) => ({
      ...dimensions,
      codigo,
      descripcion: codigo,
      modalidad_pago: "anticipado",
    });
    await write(
      admin,
      "recepciones",
      { ...datos, paquetes: [pkg("SIN-SUCURSAL")] },
      400,
    );
    await write(
      admin,
      "sucursal_operativa",
      { id_sucursal: central },
      200,
      "PATCH",
    );
    await write(
      recep,
      "recepciones",
      { ...datos, id_sucursal: norte, paquetes: [pkg("OTRO-ORIGEN")] },
      403,
    );
    await write(recep, "recepciones", {
      ...datos,
      id_sucursal_destino: central,
      paquetes: [
        pkg("LOCAL-AUTOMATICO"),
        { ...pkg("RETIRO-LOCAL"), id_locker: lockerLocal.id_locker },
      ],
    });
    await write(recep, "recepciones", {
      ...datos,
      paquetes: [
        {
          ...pkg("CON-RESERVA", mediano),
          id_locker_reservado: locker.id_locker,
        },
        pkg("SIN-RESERVA"),
      ],
    });
    await write(
      recep,
      "recepciones",
      {
        ...datos,
        paquetes: [
          {
            ...pkg("RESERVA-DUPLICADA", mediano),
            id_locker_reservado: locker.id_locker,
          },
        ],
      },
      409,
    );
    let inventory = await panel(almacen);
    const local = inventory.paquetes.find((p) => p.codigo === "RETIRO-LOCAL")!;
    const reservado = inventory.paquetes.find(
      (p) => p.codigo === "CON-RESERVA",
    )!;
    const sinReserva = inventory.paquetes.find(
      (p) => p.codigo === "SIN-RESERVA",
    )!;
    expect(local.estado).toBe("almacenado");
    expect(local.id_locker).toBe(lockerLocal.id_locker);
    const automatico = inventory.paquetes.find(
      (p) => p.codigo === "LOCAL-AUTOMATICO",
    )!;
    expect(automatico.estado).toBe("almacenado");
    expect(automatico.id_locker).not.toBe(lockerLocal.id_locker);
    expect(reservado.estado).toBe("pendiente_traslado");
    expect(
      inventory.lockers.find((l) => l.id_locker === locker.id_locker)?.reserva
        ?.id_paquete,
    ).toBe(reservado.id_paquete);
    expect(
      inventory.paquetes.some((p) => p.codigo === "RESERVA-DUPLICADA"),
    ).toBeFalsy();
    await write(recep, "recepciones", {
      ...datos,
      id_sucursal_destino: central,
      paquetes: [{ ...pkg("PAGO-LOCAL"), modalidad_pago: "pendiente" }],
    });
    const cobro = (await panel(recep)).paquetes.find(
      (p) => p.codigo === "PAGO-LOCAL",
    )!;
    const pago = {
      id_paquete: cobro.id_paquete,
      pagador: "cliente",
      medio: "efectivo",
    };
    await write(recep, "cobros", { ...pago, id_sucursal: norte }, 403);
    await write(recep, "cobros", { ...pago, id_sucursal: central });
    await write(
      recep,
      "entregas",
      { id_sucursal: central, paquetes: [reservado.id_paquete] },
      409,
    );
    await write(
      almacen,
      "traslados",
      {
        id_sucursal_origen: central,
        id_sucursal_destino: norte,
        paquetes: [local.id_paquete],
      },
      409,
    );
    const result = await write(almacen, "traslados", {
      id_sucursal_origen: central,
      id_sucursal_destino: norte,
      paquetes: [reservado.id_paquete, sinReserva.id_paquete],
    });
    inventory = await panel(almacen);
    const transfer = inventory.traslados.find(
      (t) => t.id_traslado === result.id,
    )!;
    expect(transfer.estado).toBe("en_curso");
    for (const detail of transfer.detalle_traslado) {
      await write(
        almacen,
        "traslados",
        {
          id: result.id,
          id_detalle: detail.id_detalle_traslado,
          accion: "recibir",
        },
        200,
        "PATCH",
      );
    }
    inventory = await panel(almacen);
    expect(
      inventory.traslados.find((t) => t.id_traslado === result.id)?.estado,
    ).toBe("finalizado");
    expect(
      inventory.paquetes.find((p) => p.id_paquete === reservado.id_paquete)
        ?.id_locker,
    ).toBe(locker.id_locker);
    expect(
      inventory.paquetes.find((p) => p.id_paquete === sinReserva.id_paquete)
        ?.estado,
    ).toBe("recibido");
    await write(
      admin,
      "entregas",
      { id_sucursal: norte, paquetes: [reservado.id_paquete] },
      403,
    );
    await write(
      admin,
      "sucursal_operativa",
      { id_sucursal: norte },
      200,
      "PATCH",
    );
    await write(admin, "entregas", {
      id_sucursal: norte,
      paquetes: [reservado.id_paquete],
    });
  } finally {
    await Promise.all([admin.dispose(), recep.dispose(), almacen.dispose()]);
  }
});

test("muestra la sucursal activa y calcula la talla al registrar", async ({
  page,
}) => {
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(45000);
  const login = await page.request.post("/api/auth/login", {
    data: {
      correo: "admin@lockers.local",
      password: "LockersDemo2026!",
      captcha: "local-dev",
    },
  });
  expect(login.ok()).toBeTruthy();
  await page.goto("/paneles/administrador?seccion=recepcion");
  const main = page.getByRole("main");
  const sidebar = page.getByRole("complementary", {
    name: "Navegación principal",
  });
  await expect(
    main.getByRole("button", { name: "Ir al Panel general" }),
  ).toBeVisible();
  await expect(main.getByLabel("Sucursal activa")).toHaveCount(0);
  await main.getByRole("button", { name: "Ir al Panel general" }).click();
  const selector = main.getByLabel("Sucursal activa");
  await expect(
    selector.getByRole("option", { name: "Todas las sucursales" }),
  ).toHaveCount(0);
  await expect(
    selector.getByRole("option", { name: "Seleccionar sucursal" }),
  ).toBeDisabled();
  await selector.selectOption({ label: "Central" });
  await expect(
    page.getByRole("status").filter({ hasText: "Operación guardada" }),
  ).toBeVisible();
  await expect(selector).toBeEnabled();
  await sidebar
    .getByRole("button", { name: "Nueva recepción", exact: true })
    .click();
  await expect(main.locator("#branch-filter")).toHaveCount(0);
  await main
    .getByRole("button", { name: "Nueva recepción", exact: true })
    .click();
  const form = page.getByRole("dialog");
  await expect(form.getByText("Sucursal de origen Central")).toBeVisible();
  await expect(
    form.getByRole("combobox", { name: "Sucursal de origen" }),
  ).toHaveCount(0);
  await form.getByLabel("Sucursal de destino").selectOption({ label: "Norte" });
  await form.getByLabel("X (cm)").fill("30");
  await form.getByLabel("Y (cm)").fill("15");
  await form.getByLabel("Z (cm)").fill("20");
  await expect(form.getByText("Tamaño mínimo: Pequeño")).toBeVisible();
  await expect(
    form.getByLabel("Reservar locker en destino (opcional)"),
  ).toBeVisible();
  await form
    .getByLabel("Sucursal de destino")
    .selectOption({ label: "Central" });
  const localLocker = form.getByLabel("Locker en esta sucursal (opcional)");
  await expect(
    localLocker.getByRole("option", { name: "Asignación automática" }),
  ).toHaveCount(1);
  const customLocker = await localLocker
    .locator("option")
    .last()
    .getAttribute("value");
  expect(customLocker).toBeTruthy();
  await localLocker.selectOption(customLocker!);
  await form.getByLabel("Sucursal de destino").selectOption({ label: "Norte" });
  await expect(
    form.getByLabel("Reservar locker en destino (opcional)"),
  ).toHaveValue("");
  await form
    .getByLabel("Sucursal de destino")
    .selectOption({ label: "Central" });
  await expect(localLocker).toHaveValue("");
  await localLocker.selectOption(customLocker!);
  await form
    .getByLabel("Cliente que deja los paquetes")
    .selectOption({ index: 1 });
  await form
    .getByLabel("Código (vacío para generar)")
    .fill("LOCKER-EN-RECEPCION");
  await form.getByLabel("Descripción").fill("Recepción con locker elegido");
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(
    main.getByRole("row").filter({ hasText: "LOCKER-EN-RECEPCION" }),
  ).toBeVisible();
  const checkReceipt = await page.request.get("/api/sgap/datos");
  const receiptData: DashboardData = await checkReceipt.json();
  expect(
    receiptData.paquetes.find((p) => p.codigo === "LOCKER-EN-RECEPCION")
      ?.id_locker,
  ).toBe(customLocker);
  await sidebar
    .getByRole("button", { name: "Almacenes y lockers", exact: true })
    .click();
  await sidebar
    .getByRole("button", { name: "Nuevo locker", exact: true })
    .click();
  await expect(main.locator("#branch-filter")).toHaveCount(0);
  await main.locator("summary").click();
  await main
    .getByRole("combobox", { name: "Sucursal", exact: true })
    .selectOption({ label: "Norte" });
  await expect(
    main.getByRole("button", { name: /^Norte L-/ }).first(),
  ).toBeVisible();
  await expect(main.getByRole("button", { name: /^Central L-/ })).toHaveCount(
    0,
  );
  await main.getByRole("button", { name: "Nuevo locker", exact: true }).click();
  await expect(
    form.getByLabel("Sucursal").locator("option:checked"),
  ).toHaveText("Norte");
  await form.getByRole("button", { name: "Cancelar" }).click();

  const panel = await page.request.get("/api/sgap/datos");
  expect(panel.ok()).toBeTruthy();
  const data: DashboardData = await panel.json();
  const origen = data.sucursales.find((branch) => branch.nombre === "Central")!;
  const destino = data.sucursales.find((branch) => branch.nombre === "Norte")!;
  const pending = await page.request.post("/api/sgap/recepciones", {
    data: {
      id_sucursal: origen.id_sucursal,
      id_sucursal_destino: destino.id_sucursal,
      id_cliente: data.clientes[0].id_cliente,
      paquetes: [
        {
          codigo: "FILTRO-RUTA",
          descripcion: "Paquete para filtro",
          dimension_x_cm: 20,
          dimension_y_cm: 25,
          dimension_z_cm: 30,
          modalidad_pago: "pendiente",
        },
      ],
    },
  });
  expect(pending.ok(), await pending.text()).toBeTruthy();
  await sidebar.locator('[aria-controls="submenu-traslados"]').click();
  await sidebar
    .locator("#submenu-traslados")
    .getByRole("button", { name: "Pendientes" })
    .click();
  await page.reload();
  await expect(
    main.getByRole("row").filter({ hasText: "FILTRO-RUTA" }),
  ).toBeVisible();
  await expect(main.locator("#branch-filter")).toHaveCount(0);
  await main.locator("summary").click();
  await main
    .getByRole("combobox", { name: "Origen", exact: true })
    .selectOption({ label: "Central" });
  await main
    .getByRole("combobox", { name: "Destino", exact: true })
    .selectOption({ label: "Norte" });
  await expect(
    main.getByRole("row").filter({ hasText: "FILTRO-RUTA" }),
  ).toBeVisible();

  await sidebar
    .getByRole("button", { name: "Panel general", exact: true })
    .click();
  await expect(selector.locator("option:checked")).toHaveText("Central");
  await page.goto("/paneles/administrador?seccion=reportes&vista=Ocupación");
  await expect(
    main.getByRole("row").filter({ hasText: "Central" }),
  ).toBeVisible();
  await expect(
    main.getByRole("row").filter({ hasText: "Norte" }),
  ).toBeVisible();
  await expect(main.locator("#branch-filter")).toHaveCount(0);

  const receptionLogin = await page.request.post("/api/auth/login", {
    data: {
      correo: "recepcion@lockers.local",
      password: "LockersDemo2026!",
      captcha: "local-dev",
    },
  });
  expect(receptionLogin.ok()).toBeTruthy();
  await page.goto("/paneles/empleado?seccion=recepcion");
  await main
    .getByRole("button", { name: "Nueva recepción", exact: true })
    .click();
  await expect(main.locator("#branch-filter")).toHaveCount(0);
  await expect(form.getByText("Sucursal de origen Central")).toBeVisible();

  const warehouseLogin = await page.request.post("/api/auth/login", {
    data: {
      correo: "almacen@lockers.local",
      password: "LockersDemo2026!",
      captcha: "local-dev",
    },
  });
  expect(warehouseLogin.ok()).toBeTruthy();
  await page.goto(
    "/paneles/almacenes?seccion=almacenes&vista=Actualizar%20lockers",
  );
  await expect(main.locator("#branch-filter")).toHaveCount(0);
  await main.locator("summary").click();
  const warehouseFilter = main.getByRole("combobox", {
    name: "Sucursal",
    exact: true,
  });
  await warehouseFilter.selectOption({ label: "Norte" });
  const remoteRows = main
    .getByRole("row")
    .filter({ has: page.getByRole("cell", { name: "Norte", exact: true }) });
  await expect(
    remoteRows.first().getByRole("button", { name: "Editar", exact: true }),
  ).toBeDisabled();
  await expect(
    main.getByRole("cell", { name: "Central", exact: true }),
  ).toHaveCount(0);
  await warehouseFilter.selectOption({ label: "Central" });
  const available = main
    .getByRole("row")
    .filter({ hasText: "Disponible" })
    .first();
  await expect(
    available.getByRole("button", { name: "Editar", exact: true }),
  ).toBeEnabled();
});
