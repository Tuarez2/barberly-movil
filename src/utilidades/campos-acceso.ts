// Filtros y validacion de campos de acceso en Ecuador (D-53, D-75, §11.4).
import { z } from 'zod';

import { NOMBRE_MAXIMO } from '@/api/contrato';

const DIGITOS_ECUADOR = 9;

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

// Prefijo fijo "+593": acepta 9 digitos empezando por 9. Si la persona escribe un 0 inicial
// (099...) o pega +59399..., se quita automaticamente el prefijo sobrante.
export function filtrarTelefonoEcuador(valor: string): string {
  let digitos = valor.replace(/\D/g, '');
  if (digitos.startsWith('593') && digitos.length > DIGITOS_ECUADOR) {
    digitos = digitos.slice(3);
  }
  while (digitos.startsWith('0')) {
    digitos = digitos.slice(1);
  }
  return digitos.slice(0, DIGITOS_ECUADOR);
}

// Convierte un telefono ya guardado (+593991234567 o 0991234567) a los 9 digitos del campo.
export function digitosTelefonoEcuador(telefono: string | null | undefined): string {
  if (!telefono) return '';
  return filtrarTelefonoEcuador(telefono);
}

// Valida los 9 digitos ecuatorianos tras "+593" y entrega "+5939XXXXXXXX" para la API (D-14).
export const esquemaTelefonoEcuador = z
  .string({ error: 'El teléfono es obligatorio' })
  .transform(filtrarTelefonoEcuador)
  .pipe(z.string().regex(/^9\d{8}$/, 'Escribe 9 dígitos empezando por 9 (sin el 0 inicial)'))
  .transform((digitos) => `+593${digitos}`);
