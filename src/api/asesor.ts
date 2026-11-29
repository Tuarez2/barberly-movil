// Asesor de estilo (asesor.md, Contratos; T5.2, IA-01, RN-28, HU-IA-01). PUT
// /usuarios/yo/consentimiento-ia da (true) o retira (false) el consentimiento; el resultado se
// refleja en el perfil de la sesión (GET /usuarios/yo ya trae `consentimientoIaEn`).
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';

import { pedir } from './cliente';
import type { PerfilUsuario } from './contrato';

// Respuesta de la API (api/src/modulos/asesor/esquemas.ts, DatosConsentimientoIa): fecha ISO 8601
// UTC o null. Se declara aquí hasta que pase al contrato compartido.
export interface DatosConsentimientoIa {
  consentimientoIaEn: string | null;
}

export async function cambiarConsentimientoIa(
  consentimiento: boolean,
): Promise<DatosConsentimientoIa> {
  const { datos } = await pedir<DatosConsentimientoIa>('/usuarios/yo/consentimiento-ia', {
    metodo: 'PUT',
    cuerpo: { consentimiento },
    autenticado: true,
  });
  return datos;
}

// Deja la fecha en el perfil al instante (la pantalla cambia sin esperar) y lo vuelve a pedir.
export function useCambiarConsentimientoIa() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: cambiarConsentimientoIa,
    onSuccess: async ({ consentimientoIaEn }) => {
      clienteConsultas.setQueryData<PerfilUsuario>(CLAVE_PERFIL, (perfil) =>
        perfil ? { ...perfil, consentimientoIaEn } : perfil,
      );
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
    },
  });
}
