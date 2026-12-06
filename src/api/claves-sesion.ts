// Claves compartidas de TanStack Query para la sesión. Vive fuera de `proveedor-sesion.tsx` para
// evitar ciclos de importación entre `src/api/*`, `src/sesion/proveedor-sesion.tsx` y
// `src/notificaciones/push.ts`.
export const CLAVE_PERFIL = ['perfil'] as const;
