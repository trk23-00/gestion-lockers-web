"use client";

import { useState, type FormEvent } from "react";
import { postJson } from "@/lib/api";
import { NIVEL_ROL, validarUsuario } from "@/lib/validaciones";
import type { WorkspaceView } from "../workspace-view";
import styles from "../UserDashboard.module.css";

type Mode = "cliente" | "empleado";
type FormValues = {
  nombre: string;
  apellido: string;
  ci: string;
  correo: string;
  telefono: string;
  password: string;
};

const EMPTY: FormValues = {
  nombre: "",
  apellido: "",
  ci: "",
  correo: "",
  telefono: "",
  password: "",
};

export default function FormularioUsuario({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const { nivel, data, allBranches, refreshData } = workspace;
  const puedeCrearPersonal = nivel === 1 || nivel === 5;
  const puedeCrearAdministrador = nivel === NIVEL_ROL.SUPERADMINISTRADOR;
  const [mode, setMode] = useState<Mode>("cliente");
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [roleLevel, setRoleLevel] = useState<number>(NIVEL_ROL.RECEPCIONISTA);
  const [branch, setBranch] = useState(
    data.usuario.id_sucursal_operativa ||
      data.usuario.id_sucursal ||
      allBranches[0]?.value ||
      "",
  );
  const [image, setImage] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  function update(field: keyof FormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function changeMode(next: Mode) {
    setMode(next);
    setError("");
    setSuccess("");
    setValues(EMPTY);
    setImage(null);
  }

  function requiredLabel(label: string, required = true) {
    return (
      <span>
        {label}
        {required && (
          <span className={styles.requiredMark} aria-hidden="true">
            {" "}*
          </span>
        )}
      </span>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const validation = validarUsuario(values, mode === "cliente");
    if (validation) {
      setError(validation);
      return;
    }

    if (mode === "empleado" && !puedeCrearPersonal) {
      setError("Su perfil solo puede crear cuentas de clientes.");
      return;
    }
    if (mode === "empleado" && !branch) {
      setError("Seleccione la sucursal del empleado.");
      return;
    }
    if (mode === "empleado" && !image) {
      setError("Seleccione la fotografía del empleado.");
      return;
    }
    if (image && image.size > 4 * 1024 * 1024) {
      setError("La imagen no puede superar 4 MB.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "cliente") {
        const result = await postJson("/api/auth/register", values);
        if (!result.ok) throw new Error(result.message);
      } else {
        const body = new FormData();
        Object.entries(values).forEach(([key, value]) => body.set(key, value));
        body.set("nivel", String(roleLevel));
        body.set("id_sucursal", branch);
        body.set("imagen", image!);
        const response = await fetch("/api/auth/register-empleado", {
          method: "POST",
          body,
        });
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.message || "No se pudo registrar al empleado.");
      }

      await refreshData();
      setValues(EMPTY);
      setImage(null);
      setSuccess(
        mode === "cliente"
          ? "La cuenta del cliente se creó correctamente."
          : "La cuenta del empleado se creó correctamente.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo completar el registro.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.inlineForm} aria-labelledby="new-user-title">
      <div className={styles.dialogHeader}>
        <div>
          <h2 id="new-user-title">Nuevo usuario</h2>
          <p className={styles.muted}>
            Registra una cuenta y vincúlala al perfil correspondiente.
          </p>
        </div>
      </div>

      {puedeCrearPersonal && (
        <div className={styles.modeSwitch} role="group" aria-label="Tipo de cuenta">
          <button
            type="button"
            className={mode === "cliente" ? styles.modeSelected : ""}
            aria-pressed={mode === "cliente"}
            onClick={() => changeMode("cliente")}
            disabled={busy}
          >
            Crear cliente
          </button>
          <button
            type="button"
            className={mode === "empleado" ? styles.modeSelected : ""}
            aria-pressed={mode === "empleado"}
            onClick={() => changeMode("empleado")}
            disabled={busy}
          >
            Crear empleado
          </button>
        </div>
      )}

      <form onSubmit={submit}>
        <div className={styles.formGrid}>
          <label>
            {requiredLabel("Nombre")}
            <input
              required
              autoComplete="given-name"
              value={values.nombre}
              onChange={(event) => update("nombre", event.target.value)}
              disabled={busy}
            />
          </label>
          <label>
            {requiredLabel("Apellidos")}
            <input
              required
              autoComplete="family-name"
              value={values.apellido}
              onChange={(event) => update("apellido", event.target.value)}
              disabled={busy}
            />
          </label>
          <label>
            {requiredLabel("Carnet de identidad")}
            <input
              required
              inputMode="numeric"
              value={values.ci}
              onChange={(event) => update("ci", event.target.value)}
              disabled={busy}
            />
          </label>
          <label>
            {requiredLabel("Correo electrónico")}
            <input
              required
              type="email"
              autoComplete="email"
              value={values.correo}
              onChange={(event) => update("correo", event.target.value)}
              disabled={busy}
            />
          </label>
          <label>
            {requiredLabel("Teléfono", mode === "cliente")}
            <input
              type="tel"
              autoComplete="tel"
              required={mode === "cliente"}
              value={values.telefono}
              onChange={(event) => update("telefono", event.target.value)}
              disabled={busy}
            />
          </label>
          <label>
            {requiredLabel("Contraseña")}
            <input
              required
              type="password"
              autoComplete="new-password"
              minLength={6}
              value={values.password}
              onChange={(event) => update("password", event.target.value)}
              disabled={busy}
            />
          </label>

          {mode === "empleado" && (
            <>
              <label>
                {requiredLabel("Cargo")}
                <select
                  required
                  value={roleLevel}
                  onChange={(event) => setRoleLevel(Number(event.target.value))}
                  disabled={busy}
                >
                  {puedeCrearAdministrador && (
                    <option value={NIVEL_ROL.ADMINISTRADOR}>Administrador</option>
                  )}
                  <option value={NIVEL_ROL.RECEPCIONISTA}>Recepcionista</option>
                  <option value={NIVEL_ROL.ALMACENERO}>Almacenero</option>
                </select>
              </label>
              <label>
                {requiredLabel("Sucursal")}
                <select
                  required
                  value={branch}
                  onChange={(event) => setBranch(event.target.value)}
                  disabled={busy}
                >
                  <option value="">Seleccionar sucursal</option>
                  {allBranches.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.fullField}>
                {requiredLabel("Foto de perfil")}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  required
                  disabled={busy}
                  onChange={(event) => setImage(event.currentTarget.files?.[0] ?? null)}
                />
                <small>JPG, PNG o WebP. Tamaño máximo: 4 MB. Se guardará en Cloudinary.</small>
              </label>
            </>
          )}
        </div>

        {error && <p className={styles.error} role="alert">{error}</p>}
        {success && <p className={styles.successText} role="status">{success}</p>}
        <div className={styles.dialogFooter}>
          <button
            type="button"
            className={styles.secondary}
            disabled={busy}
            onClick={() => {
              setValues(EMPTY);
              setImage(null);
              setError("");
              setSuccess("");
            }}
          >
            Limpiar
          </button>
          <button className={styles.primary} disabled={busy || (mode === "empleado" && !allBranches.length)}>
            {busy ? "Guardando…" : mode === "cliente" ? "Crear cliente" : "Crear empleado"}
          </button>
        </div>
      </form>
    </section>
  );
}
