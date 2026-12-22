// Regla única de «Completa tu perfil» (D-116). Un cliente sin membresías solo lo ve si falta un
// nombre válido (vacío o «Cliente»/«Usuario»): el teléfono no lo detiene, se pide al confirmar la
// primera cita. Una cuenta con alguna membresía (barbero o propietario) también lo ve si falta el
// teléfono. La usan app/index.tsx, app/_layout.tsx y los layouts de cliente y barbero.
import type { PerfilUsuario } from '@/api/contrato';
import { esNombrePorDefecto } from '@/utilidades/campos-acceso';

type DatosDelPerfil = Pick<PerfilUsuario, 'nombre' | 'telefono' | 'membresias'>;

export interface DatosFaltantes {
  nombre: boolean;
  telefono: boolean;
}

export function datosFaltantesDelPerfil(perfil: DatosDelPerfil): DatosFaltantes {
  const faltaNombre = perfil.nombre.trim() === '' || esNombrePorDefecto(perfil.nombre);
  const conMembresia = perfil.membresias.length > 0;
  return { nombre: faltaNombre, telefono: conMembresia && !perfil.telefono };
}

export function perfilNecesitaCompletar(perfil: DatosDelPerfil): boolean {
  const faltan = datosFaltantesDelPerfil(perfil);
  return faltan.nombre || faltan.telefono;
}

// «¿Cómo usarás Barlis?» se ofrece una sola vez a quien entra sin membresías ni teléfono (D-116).
export function debeElegirUso(perfil: DatosDelPerfil, bienvenidaVista: boolean): boolean {
  return !bienvenidaVista && perfil.membresias.length === 0 && !perfil.telefono;
}
