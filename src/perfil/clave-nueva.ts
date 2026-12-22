// Validación única de la nueva contraseña en Perfil → Contraseña (E4D.AF, T10.148, D-114).
// Se apoya en esquemaClave del contrato común para que la lista en vivo y el envío nunca difieran.
import { esquemaClave } from '@/api/contrato';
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

export function anuncioCambioRequisitos(
  anterior: RequisitosClaveNueva,
  actual: RequisitosClaveNueva,
): string | null {
  const cambios: string[] = [];
  if (anterior.minimoCaracteres !== actual.minimoCaracteres) {
    cambios.push(
      actual.minimoCaracteres
        ? t.requisitos.cumplido(t.requisitos.minimoCaracteres)
        : t.requisitos.pendiente(t.requisitos.minimoCaracteres),
    );
  }
  if (anterior.letraYNumero !== actual.letraYNumero) {
    cambios.push(
      actual.letraYNumero
        ? t.requisitos.cumplido(t.requisitos.letraYNumero)
        : t.requisitos.pendiente(t.requisitos.letraYNumero),
    );
  }
  if (anterior.coinciden !== actual.coinciden) {
    cambios.push(
      actual.coinciden
        ? t.requisitos.cumplido(t.requisitos.coinciden)
        : t.requisitos.pendiente(t.requisitos.coinciden),
    );
  }
  return cambios.length > 0 ? cambios.join('. ') : null;
}
