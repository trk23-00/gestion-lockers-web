"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "@/components/inicio_sesion/PasswordForm.module.css";
import AuthButton from "./AuthButton";
import AuthLayout from "./AuthLayout";
import { postJson } from "@/lib/api";

const PasswordForm = ({ correoCuenta, volver }: { correoCuenta?: string; volver: string }) => {
  const router = useRouter();

  const [correo, setCorreo] = useState(correoCuenta ?? "");
  const [codigo, setCodigo] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [cargando, setCargando] = useState(false);

  async function enviarCodigo() {
    setSuccessMessage("");

    if (!correo.trim()) {
      setErrorMessage("Debe ingresar su correo electrónico");
      return;
    }

    setErrorMessage("");
    setCargando(true);

    const respuesta = await postJson("/api/auth/forgot-password", { correo });

    setCargando(false);

    if (!respuesta.ok) {
      setErrorMessage(respuesta.message);
      return;
    }

    setSuccessMessage(respuesta.message);
  }

  async function verificarCodigo() {
    setSuccessMessage("");

    if (!correo.trim() || !codigo.trim()) {
      setErrorMessage("Debe ingresar su correo y el código");
      return;
    }

    setErrorMessage("");
    setCargando(true);

    const respuesta = await postJson("/api/auth/verificar-codigo", { correo, codigo });

    setCargando(false);

    if (!respuesta.ok) {
      setErrorMessage(respuesta.message);
      return;
    }

    router.push("/recuperar");
  }

  return (
    <AuthLayout title={correoCuenta ? "CAMBIAR CONTRASEÑA" : "RECUPERAR CONTRASEÑA"} centered showWelcome={false}>
      <p className={styles.descripcion}>
        {correoCuenta
          ? "Solicita un código al correo de tu cuenta para confirmar tu identidad."
          : "Ingresa el correo asociado a tu cuenta. Te enviaremos un código para continuar."}
      </p>
      <div className={styles.inputGroup}>
        <label className={styles.label} htmlFor="correo">
          Correo Electrónico <span className={styles.requiredMark} aria-hidden="true">*</span>
        </label>
        <input
          id="correo"
          type="email"
          autoComplete="email"
          placeholder="Ingresa tu correo electrónico"
          value={correo}
          readOnly={Boolean(correoCuenta)}
          onChange={(e) => setCorreo(e.target.value)}
        />
      </div>

      <div className={styles.inputGroup}>
        <label className={styles.label} htmlFor="codigo">
          Código <span className={styles.requiredMark} aria-hidden="true">*</span>
        </label>
        <input
          id="codigo"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="Ingresa el código"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
        />
      </div>

      {errorMessage && <p className={styles.errorText}>{errorMessage}</p>}

      {successMessage && <p className={styles.successText}>{successMessage}</p>}

      <AuthButton text="Enviar Código" onClick={enviarCodigo} disabled={cargando} />

      <AuthButton text="Verificar Código" onClick={verificarCodigo} disabled={cargando} />

      <Link className={styles.enlace} href={volver}>
        Regresar
      </Link>
    </AuthLayout>
  );
};

export default PasswordForm;
