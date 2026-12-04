import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { DashboardData, Package } from "../sgap-types";
import { debt, money, sizeName, statusName } from "../sgap-types";
import styles from "../UserDashboard.module.css";

export type Option = { value: string; label: string };
export type Field = {
  readOnly?: boolean;
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: Option[];
  emptyLabel?: string;
  min?: string;
  max?: string;
  step?: string;
  help?: string;
};
export type FormState = {
  title: string;
  resource: string;
  method: "POST" | "PATCH" | "DELETE";
  initial: Record<string, unknown>;
  fields: Field[];
  help?: string;
  blocked?: string;
  branchContext?: { label: string; name: string };
  reception?: boolean;
  packageOptions?: Package[];
};
export type Action = (
  resource: string,
  method: string,
  body: Record<string, unknown>,
) => Promise<void>;
export const text = (
  name: string,
  label: string,
  required = false,
  type = "text",
): Field => ({ name, label, required, type });
export const select = (
  name: string,
  label: string,
  options: Option[],
  required = true,
): Field => ({ name, label, options, required });
export const sizes: Option[] = [1, 2, 3].map((n) => ({
  value: String(n),
  label: sizeName(n),
}));
export const payers: Option[] = [
  { value: "destinatario", label: "Destinatario" },
  { value: "cliente", label: "Cliente que dejó el paquete" },
];
export const methods: Option[] = ["efectivo", "qr", "transferencia"].map(
  (x) => ({
    value: x,
    label: x.toUpperCase(),
  }),
);

export default function FormDialog({
  form,
  data,
  close,
  mutate,
  inline = false,
}: {
  form: FormState;
  data: DashboardData;
  close: () => void;
  mutate: Action;
  inline?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(form.initial);
  const [searchValues, setSearchValues] = useState<Record<string, string>>({});
  const [packages, setPackages] = useState<Record<string, unknown>[]>([
    {
      descripcion: "",
      modalidad_pago: "pendiente",
      id_destinatario: "",
    },
  ]);
  const packageOptions = form.packageOptions?.filter(
    (p) =>
      form.resource !== "traslados" ||
      (p.id_sucursal_actual === draft.id_sucursal_origen &&
        data.traslados.some(
          (t) =>
            t.estado === "pendiente" &&
            t.id_sucursal_destino === draft.id_sucursal_destino &&
            t.detalle_traslado.some(
              (d) => d.paquete.id_paquete === p.id_paquete,
            ),
        )),
  );
  useEffect(() => {
    const dialog = ref.current;
    if (!inline) dialog?.showModal();
    return () => dialog?.close();
  }, [inline]);
  function control(
    field: Field,
    value: unknown,
    change: (v: string | boolean) => void,
    prefix = "",
  ) {
    if (
      form.resource.startsWith("correcciones_") &&
      draft.accion === "anular" &&
      !["accion", "motivo"].includes(field.name)
    )
      return null;
    const common = {
      id: `${prefix}${field.name}`,
      name: `${prefix}${field.name}`,
      required: field.required,
      disabled: busy,
      readOnly: field.readOnly,
    };
    const searchable =
      form.reception &&
      field.options &&
      ["id_cliente", "id_destinatario"].includes(field.name);
    const searchKey = `${prefix}${field.name}`;
    const options = searchable
      ? field.options!.filter((option) =>
          option.label
            .toLocaleLowerCase()
            .includes((searchValues[searchKey] || "").toLocaleLowerCase()),
        )
      : field.options;
    return (
      <label
        className={field.type === "textarea" ? styles.fullField : ""}
        key={field.name}
        htmlFor={common.id}
      >
        <span>
          {field.label}
          {field.required && (
            <>
              {" "}
              <span className={styles.requiredMark} aria-hidden="true">
                *
              </span>
            </>
          )}
        </span>
        {field.type === "checkbox" ? (
          <input
            {...common}
            type="checkbox"
            checked={Boolean(value)}
            onChange={(e) => change(e.target.checked)}
          />
        ) : field.options ? (
          <>
            {searchable && (
              <input
                type="search"
                value={searchValues[searchKey] || ""}
                placeholder={`Buscar ${field.label.toLocaleLowerCase()}…`}
                aria-label={`Buscar ${field.label.toLocaleLowerCase()}`}
                disabled={busy}
                onChange={(e) =>
                  setSearchValues((current) => ({
                    ...current,
                    [searchKey]: e.target.value,
                  }))
                }
              />
            )}
            <select
              {...common}
              value={String(value ?? "")}
              onChange={(e) => change(e.target.value)}
            >
              <option value="">{field.emptyLabel || "Seleccionar"}</option>
              {options!.map((o) => (
                <option value={o.value} key={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </>
        ) : field.type === "textarea" ? (
          <textarea
            {...common}
            maxLength={2000}
            value={String(value ?? "")}
            onChange={(e) => change(e.target.value)}
          />
        ) : (
          <input
            {...common}
            autoComplete={field.type === "password" ? "new-password" : "off"}
            type={field.type || "text"}
            min={field.min}
            max={field.max}
            step={field.step}
            maxLength={
              field.type === "password"
                ? 200
                : field.name === "ci" || field.name.includes("telefono")
                  ? 30
                  : 150
            }
            value={String(value ?? "")}
            onChange={(e) => change(e.target.value)}
          />
        )}
        {field.help && <small>{field.help}</small>}
      </label>
    );
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await mutate(form.resource, form.method, {
        ...draft,
        ...(form.reception ? { paquetes: packages } : {}),
      });
      if (inline) {
        setDraft(form.initial);
        setPackages([
          { descripcion: "", modalidad_pago: "pendiente", id_destinatario: "" },
        ]);
        setSearchValues({});
      } else {
        close();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }
  const formContent = (
      <form onSubmit={submit}>

        <div className={styles.dialogHeader}>
          <div>
            {!inline && (
              <p className={styles.eyebrow}>
                SGAP ·{" "}
                {form.method === "DELETE" ? "Confirmar eliminación" : "Registro"}
              </p>
            )}
            <h2 id="dialog-title">{form.title}</h2>
          </div>
          {!inline && (
            <button
              type="button"
              className={styles.iconButton}
              disabled={busy}
              onClick={close}
              aria-label="Cerrar"
            >
              ×
            </button>
          )}
        </div>
        {form.blocked && (
          <p className={styles.error} role="alert">
            {form.blocked}
          </p>
        )}
        {form.branchContext && (
          <p className={styles.formHelp}>
            {form.branchContext.label}{" "}
            <strong>{form.branchContext.name}</strong>
          </p>
        )}
        {form.help && <p className={styles.formHelp}>{form.help}</p>}
        <div className={styles.formGrid}>
          {form.fields.map((f) =>
              control(f, draft[f.name], (v) => {
                setDraft({
                  ...draft,
                  [f.name]: v,
                  ...(form.resource === "traslados" &&
                  f.name.startsWith("id_sucursal")
                    ? { paquetes: [] }
                    : {}),
                });
                if (form.reception && f.name === "id_sucursal_destino")
                  setPackages(
                    packages.map((p) => ({
                      ...p,
                      id_locker: "",
                      id_locker_reservado: "",
                    })),
                  );
              }),
            )}
        </div>
        {packageOptions && (
          <fieldset className={styles.packageSelect}>
            <legend>
              Paquetes <span className={styles.requiredMark}>*</span>
            </legend>
            {packageOptions.length ? (
              packageOptions.map((p) => (
                <label key={p.id_paquete}>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={((draft.paquetes as string[]) || []).includes(
                      p.id_paquete,
                    )}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        paquetes: e.target.checked
                          ? [
                              ...((draft.paquetes as string[]) || []),
                              p.id_paquete,
                            ]
                          : ((draft.paquetes as string[]) || []).filter(
                              (x) => x !== p.id_paquete,
                            ),
                      })
                    }
                  />
                  <span>
                    <strong>{p.codigo}</strong> · {p.descripcion}
                    <small>
                      {p.sucursal?.nombre} · {statusName(p.estado)} · Saldo{" "}
                      {money(debt(p))}
                    </small>
                  </span>
                </label>
              ))
            ) : (
              <p>No hay paquetes disponibles para esta operación.</p>
            )}
          </fieldset>
        )}
        {form.reception && (
          <div className={styles.packageDrafts}>
            <p className={styles.muted}>
              Medidas interiores de referencia:{" "}
              {data.dimensiones
                .map((dim) =>
                  [
                    sizeName(dim.tamanio),
                    [dim.x_cm, dim.y_cm, dim.z_cm].join(" × ") + " cm",
                  ].join(" "),
                )
                .join(" · ")}
              . Se permite girar el paquete para que encaje.
            </p>
            {packages.map((p, index) => {
              const axes = ["x", "y", "z"];
              const dimensions = axes
                .map((axis) => Number(p["dimension_" + axis + "_cm"]))
                .sort((a, b) => a - b);
              const validDimensions = dimensions.every(
                (measure) => measure > 0,
              );
              const size = validDimensions
                ? data.dimensiones.find((dim) =>
                    [dim.x_cm, dim.y_cm, dim.z_cm].every(
                      (limit, i) => Number(limit) >= dimensions[i],
                    ),
                  )?.tamanio
                : undefined;
              const remote =
                draft.id_sucursal_destino &&
                draft.id_sucursal_destino !== draft.id_sucursal;
              const lockerField = remote ? "id_locker_reservado" : "id_locker";
              const fields: Field[] = [
                text("codigo", "Código (vacío para generar)"),
                text("descripcion", "Descripción", true),
                ...axes.map((axis) => ({
                  ...text(
                    "dimension_" + axis + "_cm",
                    axis.toUpperCase() + " (cm)",
                    true,
                    "number",
                  ),
                  min: "0.01",
                  step: "0.01",
                })),
                select("modalidad_pago", "Pago", [
                  { value: "pendiente", label: "Paga al recoger" },
                  {
                    value: "anticipado",
                    label: "Anticipado: efectivo recibido",
                  },
                ]),
                select(
                  "id_destinatario",
                  "Cuenta del destinatario (opcional)",
                  data.clientes
                    .filter((c) => c.persona.activo && c.persona.usuario)
                    .map((c) => ({
                      value: c.id_cliente,
                      label: `${c.persona.nombre} · ${c.persona.ci || "Sin CI"}`,
                    })),
                  false,
                ),
                text("nombre_destinatario", "Nombre del destinatario", true),
                text("ci_destinatario", "CI del destinatario", true),
                text("telefono_destinatario", "Teléfono del destinatario", true),
                ...(draft.id_sucursal_destino && size
                  ? [
                      {
                        ...select(
                          lockerField,
                          remote
                            ? "Reservar locker en destino (opcional)"
                            : "Locker en esta sucursal (opcional)",
                          data.lockers
                            .filter(
                              (locker) =>
                                locker.habilitado &&
                                !locker.paquete &&
                                !locker.reserva &&
                                locker.id_sucursal ===
                                  draft.id_sucursal_destino &&
                                locker.tamanio >= size &&
                                !packages.some(
                                  (other, j) =>
                                    j !== index &&
                                    other[lockerField] === locker.id_locker,
                                ),
                            )
                            .map((locker) => ({
                              value: locker.id_locker,
                              label:
                                locker.codigo +
                                " · " +
                                sizeName(locker.tamanio),
                            })),
                          false,
                        ),
                        emptyLabel: remote
                          ? "Sin reserva"
                          : "Asignación automática",
                      },
                    ]
                  : []),
              ];
              return (
                <fieldset key={index}>
                  <legend>Paquete {index + 1}</legend>
                  {validDimensions && (
                    <p className={styles.muted}>
                      {size
                        ? "Tamaño mínimo: " + sizeName(size)
                        : "El paquete supera las dimensiones del locker grande."}
                    </p>
                  )}
                  <div className={styles.formGrid}>
                    {fields.map((f) =>
                      control(
                        f,
                        p[f.name],
                        (v) =>
                          setPackages(
                        packages.map((old, j) => {
                          if (j !== index) return old;
                          const next = { ...old, [f.name]: v };
                          if (f.name === "id_destinatario") {
                            const recipient = data.clientes.find(
                              (client) => client.id_cliente === String(v),
                            );
                            if (recipient) {
                              next.nombre_destinatario = recipient.persona.nombre;
                              next.ci_destinatario = recipient.persona.ci || "";
                              next.telefono_destinatario = recipient.persona.telefono || "";
                            }
                          }
                          if (f.name.startsWith("dimension_")) {
                            next.id_locker = "";
                            next.id_locker_reservado = "";
                          }
                          return next;
                        }),
                      ),
                        `paquete-${index}-`,
                      ),
                    )}
                  </div>
                  {packages.length > 1 && (
                    <button
                      type="button"
                      className={styles.textButton}
                      onClick={() =>
                        setPackages(packages.filter((_, j) => j !== index))
                      }
                    >
                      Quitar paquete
                    </button>
                  )}
                </fieldset>
              );
            })}
            <button
              type="button"
              className={styles.secondary}
              disabled={packages.length >= 50 || busy}
              onClick={() =>
                setPackages([
                  ...packages,
                  {
                    descripcion: "",
                    modalidad_pago: "pendiente",
                  },
                ])
              }
            >
              + Agregar otro paquete
            </button>
            <p className={styles.muted}>
              Cada paquete puede tener un destinatario y un locker diferentes.
              La cuenta del destinatario permite que consulte el envío en su
              panel.
            </p>
          </div>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.dialogFooter}>
          {inline ? (
            <button
              type="button"
              className={styles.secondary}
              disabled={busy}
              onClick={() => {
                setDraft(form.initial);
                setPackages([
                  { descripcion: "", modalidad_pago: "pendiente", id_destinatario: "" },
                ]);
                setSearchValues({});
                setError("");
              }}
            >
              Limpiar formulario
            </button>
          ) : (
            <button
              type="button"
              className={styles.secondary}
              disabled={busy}
              onClick={close}
            >
              Cancelar
            </button>
          )}
          <button
            className={styles.primary}
            disabled={busy || Boolean(form.blocked)}
          >
            {busy
              ? "Guardando…"
              : form.method === "DELETE"
                ? "Eliminar registro"
                : draft.accion === "anular"
                  ? "Confirmar anulación"
                  : "Guardar"}
          </button>
        </div>
      </form>
  );
  return inline ? (
    <section className={styles.inlineForm} aria-labelledby="dialog-title">
      {formContent}
    </section>
  ) : (
    <dialog
      ref={ref}
      className={styles.dialog}
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else close();
      }}
      aria-labelledby="dialog-title"
    >
      {formContent}
    </dialog>
  );
}
