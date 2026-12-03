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
}: {
  form: FormState;
  data: DashboardData;
  close: () => void;
  mutate: Action;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(form.initial);
  const [packages, setPackages] = useState<Record<string, unknown>[]>([
    {
      descripcion: "",
      tamanio: "1",
      modalidad_pago: "pendiente",
      id_locker: "",
      id_destinatario: "",
    },
  ]);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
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
          <select
            {...common}
            value={String(value ?? "")}
            onChange={(e) => change(e.target.value)}
          >
            <option value="">Seleccionar</option>
            {field.options.map((o) => (
              <option value={o.value} key={o.value}>
                {o.label}
              </option>
            ))}
          </select>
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
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else close();
      }}
      aria-labelledby="dialog-title"
    >
      <form onSubmit={submit}>
        <div className={styles.dialogHeader}>
          <div>
            <p className={styles.eyebrow}>
              SGAP ·{" "}
              {form.method === "DELETE" ? "Confirmar eliminación" : "Registro"}
            </p>
            <h2 id="dialog-title">{form.title}</h2>
          </div>
          <button
            type="button"
            className={styles.iconButton}
            disabled={busy}
            onClick={close}
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>
        {form.help && <p className={styles.formHelp}>{form.help}</p>}
        <div className={styles.formGrid}>
          {form.fields.map((f) =>
            control(f, draft[f.name], (v) =>
              setDraft({ ...draft, [f.name]: v }),
            ),
          )}
        </div>
        {form.packageOptions && (
          <fieldset className={styles.packageSelect}>
            <legend>
              Paquetes <span className={styles.requiredMark}>*</span>
            </legend>
            {form.packageOptions.length ? (
              form.packageOptions.map((p) => (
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
            {packages.map((p, index) => {
              const fields: Field[] = [
                text("codigo", "Código (vacío para generar)"),
                text("descripcion", "Descripción", true),
                select("tamanio", "Tamaño", sizes),
                {
                  ...text("peso_kg", "Peso en kg", false, "number"),
                  min: "0.001",
                  step: "0.001",
                },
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
                    .filter((c) => c.persona.activo)
                    .map((c) => ({
                      value: c.id_cliente,
                      label: `${c.persona.nombre} · ${c.persona.ci || "Sin CI"}`,
                    })),
                  false,
                ),
                text("nombre_destinatario", "Nombre del destinatario"),
                text("ci_destinatario", "CI del destinatario"),
                text("telefono_destinatario", "Teléfono del destinatario"),
                select(
                  "id_locker",
                  "Locker (opcional)",
                  data.lockers
                    .filter(
                      (l) =>
                        !l.paquete &&
                        l.habilitado &&
                        l.id_sucursal === draft.id_sucursal &&
                        l.tamanio >= Number(p.tamanio) &&
                        !packages.some(
                          (other, j) =>
                            j !== index && other.id_locker === l.id_locker,
                        ),
                    )
                    .map((l) => ({
                      value: l.id_locker,
                      label: `${l.codigo} · ${sizeName(l.tamanio)}`,
                    })),
                  false,
                ),
              ];
              return (
                <fieldset key={index}>
                  <legend>Paquete {index + 1}</legend>
                  <div className={styles.formGrid}>
                    {fields.map((f) =>
                      control(
                        f,
                        p[f.name],
                        (v) =>
                          setPackages(
                            packages.map((old, j) =>
                              j === index
                                ? {
                                    ...old,
                                    [f.name]: v,
                                    ...(f.name === "tamanio"
                                      ? { id_locker: "" }
                                      : {}),
                                  }
                                : old,
                            ),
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
                    tamanio: "1",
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
          <button
            type="button"
            className={styles.secondary}
            disabled={busy}
            onClick={close}
          >
            Cancelar
          </button>
          <button className={styles.primary} disabled={busy}>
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
    </dialog>
  );
}
