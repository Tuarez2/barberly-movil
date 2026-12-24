// Filtros y validacion de campos de acceso en Ecuador (D-53, D-75, §11.4).
import { z } from 'zod';

import { limpiarCelular, NOMBRE_MAXIMO, normalizarTelefono } from '@/api/contrato';

// T8.31 (AUT-05, D-40): la API pone "Cliente" cuando el proveedor no trae un nombre válido. En
// Completa tu perfil ese nombre (o "Usuario") no se ofrece como propio: el campo empieza vacío.
const NOMBRES_POR_DEFECTO = new Set(['cliente', 'usuario']);

export function esNombrePorDefecto(nombre: string | null | undefined): boolean {
  return NOMBRES_POR_DEFECTO.has((nombre ?? '').trim().toLowerCase());
}

export function nombreInicialPerfil(nombre: string | null | undefined): string {
  return nombre && !esNombrePorDefecto(nombre) ? nombre : '';
}

// D-75: normaliza NFC, convierte apóstrofo tipográfico (U+2019) a ', deja solo letras (con tildes
// y ñ), espacios, apóstrofo y guion; espacios repetidos se reducen a uno; hasta 50 caracteres.
export function filtrarNombre(valor: string): string {
  return Array.from(
    valor
      .normalize('NFC')
      .replace(/\u2019/g, "'")
      .replace(/[^\p{L}' -]/gu, '')
      .replace(/ {2,}/g, ' '),
  )
    .slice(0, NOMBRE_MAXIMO)
    .join('');
}

// D-139: el celular se escribe y se ve como 09XXXXXXXX (limpieza unica del contrato) y se envia
// como +5939XXXXXXXX (D-14).
export const esquemaTelefonoEcuador = z
  .string({ error: 'El teléfono es obligatorio' })
  .transform(limpiarCelular)
  .pipe(z.string().regex(/^09\d{8}$/, 'Escribe tu celular: 10 dígitos, empezando por 09'))
  .transform(normalizarTelefono);
