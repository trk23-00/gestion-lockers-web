import type { FormEvent, ReactNode } from "react";
import PublicHeader from "@/components/General-frames/PublicHeader";
import styles from "./AuthLayout.module.css";
import Logo from "./Logo";

type Props = {
  title: string;
  children: ReactNode;
  onSubmit?: () => void;
  variant?: "default" | "wide";
  showWelcome?: boolean;
  showPublicHeader?: boolean;
  centered?: boolean;
};

export default function AuthLayout({
  title,
  children,
  onSubmit,
  variant = "default",
  showWelcome = false,
  showPublicHeader = false,
  centered = true,
}: Props) {
  function manejarEnvio(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit?.();
  }

  const pageClasses = [
    styles.authPage,
    showPublicHeader ? styles.pageWithHeader : "",
    centered ? styles.centered : "",
  ]
    .filter(Boolean)
    .join(" ");

  const formAreaClasses = [
    styles.formArea,
    variant === "wide" ? styles.formAreaWide : "",
    centered ? styles.formAreaCentered : "",
    centered && variant === "wide" ? styles.formAreaCenteredWide : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={styles.authShell}>
      {showPublicHeader && (
        <div className={styles.publicHeaderScope}>
          <PublicHeader section={null} basePath="/" />
        </div>
      )}
      <main className={pageClasses}>
        {showWelcome && (
          <aside
            className={styles.illustration}
            aria-label="Sistema de almacenamiento de paquetes"
          >
            <div className={styles.welcomeBrand}>
              <Logo />
            </div>
            <div className={styles.welcome}>
              <span className={styles.eyebrow}>BIENVENIDOS</span>
              <h2>AL SISTEMA DE GESTIÓN DE ALMACENAMIENTO DE PAQUETES</h2>
              <p>
                SGAP es la plataforma de Cofre Express para administrar el
                recorrido de cada paquete desde su recepción hasta su entrega.
                El personal puede registrar remitentes y destinatarios, asignar
                lockers, coordinar traslados entre sucursales y consultar el
                historial de movimientos de cada envío.
              </p>
              <p>
                Los clientes pueden hacer seguimiento de sus paquetes y revisar
                los pagos y avisos relacionados con sus envíos. Inicia sesión
                con las credenciales que te asignó la organización para acceder
                a las funciones que corresponden a tu perfil.
              </p>
            </div>
          </aside>
        )}
        <section className={formAreaClasses}>
          <div className={showWelcome ? styles.formLogoAway : styles.formLogo}>
            <Logo />
          </div>
          <form
            className={`${styles.authContainer} ${variant === "wide" ? styles.wide : ""}`}
            onSubmit={manejarEnvio}
            noValidate
          >
            <h1 className={styles.tituloAuth}>{title}</h1>
            {children}
          </form>
        </section>
      </main>
    </div>
  );
}
