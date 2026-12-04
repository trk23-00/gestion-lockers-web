"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import styles from "../UserDashboard.module.css";
import type { WorkspaceView } from "../workspace-view";

export default function VistaCuenta({
  workspace,
}: {
  workspace: WorkspaceView;
}) {
  const { data, branchName, refreshData } = workspace;
  const [editing, setEditing] = useState(false);
  const [nombre, setNombre] = useState(data.usuario.nombre);
  const [apellido, setApellido] = useState(data.usuario.apellido);
  const [telefono, setTelefono] = useState(data.usuario.telefono || "");
  const [imagen, setImagen] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const employee = data.usuario.nivel !== 4;
  const imageUrl = data.usuario.imagen;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (imagen && imagen.size > 4 * 1024 * 1024) {
        throw new Error("La imagen no puede superar 4 MB.");
      }
      const body = new FormData();
      body.set("nombre", nombre.trim());
      body.set("apellido", apellido.trim());
      body.set("telefono", telefono.trim());
      if (imagen) body.set("imagen", imagen);

      const response = await fetch("/api/sgap/cuenta", {
        method: "PATCH",
        body,
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.message || "No se pudo actualizar la cuenta.");

      await refreshData();
      setEditing(false);
      setImagen(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo actualizar la cuenta.",
      );
    } finally {
      setBusy(false);
    }
  }

  function cancelEdit() {
    setNombre(data.usuario.nombre);
    setApellido(data.usuario.apellido);
    setTelefono(data.usuario.telefono || "");
    setImagen(null);
    setError("");
    setEditing(false);
  }

  return (
    <section className={styles.accountCard} aria-labelledby="account-title">
      <div className={styles.accountHero}>
        {imageUrl && employee ? (
          <Image
            className={styles.accountPhoto}
            src={imageUrl}
            width={104}
            height={104}
            alt={`Foto de perfil de ${data.usuario.nombre}`}
            unoptimized
          />
        ) : (
          <div className={styles.accountPhotoFallback} aria-hidden="true">
            {data.usuario.nombre.charAt(0).toLocaleUpperCase() || "U"}
          </div>
        )}
        <div className={styles.accountHeroText}>
          <h2 id="account-title">{data.usuario.nombre} {data.usuario.apellido}</h2>
          <p>{data.usuario.rol}</p>
          <p>{data.usuario.correo}</p>
        </div>
      </div>

      <div className={styles.accountBody}>
        <div className={styles.accountActions}>
          {!editing && (
            <button
              className={styles.primary}
              onClick={() => setEditing(true)}
            >
              Editar mi cuenta
            </button>
          )}
          <Link href="/password" className={styles.secondary}>
            Cambiar contraseña
          </Link>
        </div>

        {editing ? (
          <form onSubmit={save}>
            <div className={styles.accountEditGrid}>
              <label>
                Nombre <span className={styles.requiredMark}>*</span>
                <input
                  required
                  value={nombre}
                  onChange={(event) => setNombre(event.target.value)}
                  disabled={busy}
                />
              </label>
              <label>
                Apellidos <span className={styles.requiredMark}>*</span>
                <input
                  required
                  value={apellido}
                  onChange={(event) => setApellido(event.target.value)}
                  disabled={busy}
                />
              </label>
              <label>
                Teléfono
                <input
                  type="tel"
                  value={telefono}
                  onChange={(event) => setTelefono(event.target.value)}
                  disabled={busy}
                />
              </label>
              {employee && (
                <label className={styles.fullField}>
                  Foto de perfil
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) =>
                      setImagen(event.currentTarget.files?.[0] ?? null)
                    }
                    disabled={busy}
                  />
                  <small>JPG, PNG o WebP. Máximo 4 MB. Se almacenará en Cloudinary.</small>
                </label>
              )}
            </div>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.dialogFooter}>
              <button
                type="button"
                className={styles.secondary}
                onClick={cancelEdit}
                disabled={busy}
              >
                Cancelar
              </button>
              <button className={styles.primary} disabled={busy}>
                {busy ? "Guardando…" : "Guardar cambios"}
              </button>
            </div>
          </form>
        ) : (
          <dl className={styles.detailGrid}>
            {[
              ["Nombre completo", `${data.usuario.nombre} ${data.usuario.apellido}`],
              ["Correo electrónico", data.usuario.correo || "-"],
              ["Carnet de identidad", data.usuario.ci || "-"],
              ["Teléfono", data.usuario.telefono || "-"],
              ["Perfil", data.usuario.rol],
              [
                "Sucursal",
                data.usuario.id_sucursal
                  ? branchName(data.usuario.id_sucursal)
                  : "Mis envíos",
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
