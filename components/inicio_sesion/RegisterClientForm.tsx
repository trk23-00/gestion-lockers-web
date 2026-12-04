"use client";

import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "@/components/inicio_sesion/RegisterClientForm.module.css";
import AuthButton from "./AuthButton";
import AuthLayout from "./AuthLayout";
import { postJson } from "@/lib/api";
import { validarUsuario } from "@/lib/validaciones";

const FORMULARIO_INICIAL = {
  nombre: "",
  apellido: "",
  ci: "",
  telefono: "",
  correo: "",
  password: "",
};

const RegisterClientForm = ({ volver }: { volver: string }) => {
  const router = useRouter();

  const [formulario, setFormulario] = useState(FORMULARIO_INICIAL);
  const [errorMessage, setErrorMessage] = useState("");
  const [cargando, setCargando] = useState(false);

  function actualizar(campo: keyof typeof FORMULARIO_INICIAL) {
    return (e: ChangeEvent<HTMLInputElement>) =>
      setFormulario((actual) => ({ ...actual, [campo]: e.target.value }));
  }

  async function register() {
    const error = validarUsuario(formulario, true);

    if (error) {
      setErrorMessage(error);
      return;
    }

    setErrorMessage("");
    setCargando(true);

    const respuesta = await postJson("/api/auth/register", formulario);

    setCargando(false);

    if (!respuesta.ok) {
      setErrorMessage(respuesta.message);
      return;
    }

    router.push(volver);
  }

  return (
    <AuthLayout title="CREAR CUENTA DE CLIENTE" onSubmit={register} variant="wide" centered showWelcome={false}>
      <div className={styles.fieldsGrid}>
        <div className={styles.inputGroup}>
          <label className={styles.label} htmlFor="nombre">
            Nombre <span className={styles.requiredMark} aria-hidden="true">*</span>
          </label>
          <input
            id="nombre"
            type="text"
            autoComplete="given-name"
            placeholder="Nombres"
            value={formulario.nombre}
            onChange={actualizar("nombre")}
          />
        </div>

        <div className={styles.inputGroup}>
          <label className={styles.label} htmlFor="apellido">
            Apellidos <span className={styles.requiredMark} aria-hidden="true">*</span>
          </label>
          <input
            id="apellido"
            type="text"
            autoComplete="family-name"
            placeholder="Apellidos"
            value={formulario.apellido}
            onChange={actualizar("apellido")}
          />
        </div>

        <div className={styles.inputGroup}>
          <label className={styles.label} htmlFor="ci">
            Carnet de Identidad <span className={styles.requiredMark} aria-hidden="true">*</span>
          </label>
          <input
            id="ci"
            type="text"
            inputMode="numeric"
            placeholder="CI del cliente"
            value={formulario.ci}
            onChange={actualizar("ci")}
          />
        </div>

        <div className={styles.inputGroup}>
          <label className={styles.label} htmlFor="telefono">
            Número de Celular <span className={styles.requiredMark} aria-hidden="true">*</span>
          </label>
          <input
            id="telefono"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="Ej: 63262594"
            value={formulario.telefono}
            onChange={actualizar("telefono")}
          />
        </div>

        <div className={styles.inputGroup}>
          <label className={styles.label} htmlFor="correo">
            Correo Electrónico <span className={styles.requiredMark} aria-hidden="true">*</span>
          </label>
          <input
            id="correo"
            type="email"
            autoComplete="email"
            placeholder="ejemplo@ejemplo.com"
            value={formulario.correo}
            onChange={actualizar("correo")}
          />
        </div>

        <div className={styles.inputGroup}>
          <label className={styles.label} htmlFor="password">
            Contraseña <span className={styles.requiredMark} aria-hidden="true">*</span>
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="••••••••••••"
            value={formulario.password}
            onChange={actualizar("password")}
          />
        </div>

      </div>

      {errorMessage && <p className={styles.errorText}>{errorMessage}</p>}

      <AuthButton text="Crear Cuenta" type="submit" disabled={cargando} />
      <Link href={volver} className={styles.enlace}>Regresar</Link>
    </AuthLayout>
  );
};

export default RegisterClientForm;
