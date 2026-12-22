// Validación única de la nueva contraseña en Perfil → Contraseña (E4D.AF, T10.148, D-114).
// Se apoya en esquemaClave del contrato común para que la lista en vivo y el envío nunca difieran.
import { esquemaClave } from '@/api/contrato';
import type { RequisitoClave } from '@/componentes/requisitos-clave';
import { textos } from '@/textos';

const t = textos.cambiarClave;

const TIENE_LETRA = /\p{L}/u;
const TIENE_NUMERO = /\d/;
const LARGO_MINIMO = 8;

export interface RequisitosClaveNueva {
  minimoCaracteres: boolean;
  letraYNumero: boolean;
  coinciden: boolean;
}

export interface RevisionClaveNueva {
  requisitos: RequisitosClaveNueva;
  errorNueva: string | null;
  errorConfirmar: string | null;
  valida: boolean;
}

export function revisarClaveNueva(claveNueva: string, confirmacion: string): RevisionClaveNueva {
  const minimoCaracteres = claveNueva.length >= LARGO_MINIMO;
  const letraYNumero = TIENE_LETRA.test(claveNueva) && TIENE_NUMERO.test(claveNueva);
  const coinciden = claveNueva.length > 0 && claveNueva === confirmacion;

  const resultado = esquemaClave.safeParse(claveNueva);
  let errorNueva: string | null = null;
  if (!resultado.success) {
    if (!minimoCaracteres) {
      errorNueva = t.errores.nuevaCorta;
    } else if (!letraYNumero) {
      errorNueva = t.errores.nuevaFormato;
    } else {
      const excedeCaracteres = resultado.error.issues.some(
        (problema) => problema.code === 'too_big',
      );
      errorNueva = excedeCaracteres ? t.errores.nuevaLarga : t.errores.nuevaDemasiadoLarga;
    }
  }

  const errorConfirmar = claveNueva !== confirmacion ? t.errores.noCoincide : null;

  return {
    requisitos: { minimoCaracteres, letraYNumero, coinciden },
    errorNueva,
    errorConfirmar,
    valida: errorNueva === null && coinciden,
  };
}

// Requisitos de una contraseña sola (Registro, D-116) con el mismo criterio que revisarClaveNueva.
export function requisitosDeClave(clave: string): Omit<RequisitosClaveNueva, 'coinciden'> {
  return {
    minimoCaracteres: clave.length >= LARGO_MINIMO,
    letraYNumero: TIENE_LETRA.test(clave) && TIENE_NUMERO.test(clave),
  };
}

// Lista para <RequisitosClave>: los dos requisitos de la contraseña y, si se pide, que coincidan.
export function listaRequisitosClave(
  requisitos: Omit<RequisitosClaveNueva, 'coinciden'> & { coinciden?: boolean },
): RequisitoClave[] {
  const lista: RequisitoClave[] = [
    { id: 'minimo', texto: t.requisitos.minimoCaracteres, cumplido: requisitos.minimoCaracteres },
    { id: 'formato', texto: t.requisitos.letraYNumero, cumplido: requisitos.letraYNumero },
  ];
  if (requisitos.coinciden !== undefined) {
    lista.push({ id: 'coinciden', texto: t.requisitos.coinciden, cumplido: requisitos.coinciden });
  }
  return lista;
}
