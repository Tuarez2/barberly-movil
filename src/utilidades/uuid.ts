// UUID v4 para la claveIdempotencia de POST /citas (D2). Usa crypto.randomUUID si el motor lo trae;
// si no (Hermes no siempre lo expone), arma uno con Math.random: la clave solo debe ser única por
// cliente, no secreta, así que no hace falta una dependencia nueva.
export function generarUuid(): string {
  const nativo = globalThis.crypto?.randomUUID;
  if (typeof nativo === 'function') return nativo.call(globalThis.crypto);
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (caracter) => {
    const aleatorio = Math.floor(Math.random() * 16);
    const valor = caracter === 'x' ? aleatorio : (aleatorio % 4) + 8;
    return valor.toString(16);
  });
}
