import styles from "./RegisterForm.module.css";

export default function ImagenEmpleadoField({
  onChange,
  disabled,
}: {
  onChange: (file: File | null) => void;
  disabled: boolean;
}) {
  return (
    <div className={styles.inputGroup}>
      <label className={styles.label} htmlFor="imagen-empleado">
        Imagen del empleado <span className={styles.requiredMark} aria-hidden="true">*</span>
      </label>
      <input
        id="imagen-empleado"
        name="imagen"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-describedby="imagen-empleado-formatos"
        required
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.files?.[0] ?? null)}
      />
      <small id="imagen-empleado-formatos">JPG, PNG o WebP. Máximo 4 MB.</small>
    </div>
  );
}
