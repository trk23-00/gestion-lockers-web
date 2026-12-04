/** Resuelve la conexión tanto en Next.js como en Prisma y los scripts de Node. */
export function databaseUrl(env = process.env) {
  const target = env.DB_TARGET?.trim().toLowerCase();
  if (!target) return env.DATABASE_URL;

  const key =
    target === "aiven"
      ? "AIVEN_DATABASE_URL"
      : target === "docker"
        ? "LOCAL_DATABASE_URL"
        : null;

  if (!key) throw new Error("DB_TARGET debe ser aiven o docker.");
  const url = env[key];
  if (!url)
    throw new Error("Falta " + key + " para el destino " + target + ".");
  return url;
}

/** Las tareas que siembran datos o crean bases de prueba usan Docker. */
export function localDatabaseUrl(env = process.env) {
  const url =
    env.LOCAL_DATABASE_URL || (!env.DB_TARGET ? env.DATABASE_URL : undefined);
  if (!url)
    throw new Error("Configure LOCAL_DATABASE_URL para la base Docker.");
  const host = new URL(url).hostname;
  if (
    !["localhost", "127.0.0.1", "[::1]", "host.docker.internal"].includes(host)
  )
    throw new Error("Esta tarea requiere una base Docker local.");
  return url;
}
