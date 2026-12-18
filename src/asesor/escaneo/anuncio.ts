// Anuncio al lector de pantalla de los mensajes de la guía (D-103, T10.82): los mensajes cambian
// rápido, así que solo se anuncia el que cambió, sin repetir el mismo y como máximo uno cada 1,5 s,
// para no saturar. Lógica pura.

export const ANUNCIO_MINIMO_MS = 1500;

export interface EstadoAnuncio {
  // Último mensaje anunciado y cuándo (ms).
  texto: string | null;
  en: number;
}

export const SIN_ANUNCIOS: EstadoAnuncio = { texto: null, en: Number.NEGATIVE_INFINITY };

// Devuelve el mensaje a anunciar ahora (o null) y el estado siguiente. Si el mensaje cambió pero es
// muy pronto, no se anuncia todavía: la siguiente evaluación, ya pasado el tiempo, lo anuncia.
export function siguienteAnuncio(
  estado: EstadoAnuncio,
  mensaje: string,
  ahora: number,
): { anunciar: string | null; estado: EstadoAnuncio } {
  if (mensaje === estado.texto) return { anunciar: null, estado };
  if (ahora - estado.en < ANUNCIO_MINIMO_MS) return { anunciar: null, estado };
  return { anunciar: mensaje, estado: { texto: mensaje, en: ahora } };
}
