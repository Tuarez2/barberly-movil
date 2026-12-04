// Copiar o compartir texto corto (p. ej. correo en Invitaciones vacio, D-53) sin agregar modulos nativos.
import { Share } from 'react-native';

export async function copiarTexto(texto: string): Promise<'copiado' | 'compartido'> {
  const portapapeles = (
    globalThis as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } }
  ).navigator?.clipboard;
  if (portapapeles?.writeText) {
    try {
      await portapapeles.writeText(texto);
      return 'copiado';
    } catch {
      // Sigue al respaldo nativo Share.
    }
  }
  await Share.share({ message: texto });
  return 'compartido';
}
