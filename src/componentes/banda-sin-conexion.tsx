// Banda y nota de modo sin conexión (E4D.E, D-73, T10.16).
// Muestra "Sin conexión · datos de las HH:MM" en la hora local de la barbería (si la pantalla la
// usa) o en la del teléfono (si no), y una explicación de una línea junto a acciones deshabilitadas.
import { StyleSheet, Text } from 'react-native';

import { useEnLinea } from '@/api/conexion';
import { textos } from '@/textos';
import { tipografia, useTema } from '@/tema';
import { horaLocal } from '@/utilidades/fechas';

import { Aviso } from './aviso';

let formatoHoraTelefono: Intl.DateTimeFormat | null = null;

function horaTelefono(instante: Date): string {
  try {
    formatoHoraTelefono ??= new Intl.DateTimeFormat('es-EC', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    return formatoHoraTelefono.format(instante);
  } catch {
    return `${String(instante.getHours()).padStart(2, '0')}:${String(instante.getMinutes()).padStart(2, '0')}`;
  }
}

export function horaDeActualizacion(actualizadoEn?: number, zona?: string): string | null {
  if (!actualizadoEn || !Number.isFinite(actualizadoEn) || actualizadoEn <= 0) return null;
  const instante = new Date(actualizadoEn);
  if (Number.isNaN(instante.getTime())) return null;
  return zona ? horaLocal(instante.toISOString(), zona) : horaTelefono(instante);
}

interface PropiedadesBandaSinConexion {
  actualizadoEn?: number;
  zona?: string;
  testID?: string;
}

export function BandaSinConexion({
  actualizadoEn,
  zona,
  testID = 'banda-sin-conexion',
}: PropiedadesBandaSinConexion) {
  const enLinea = useEnLinea();
  if (enLinea) return null;

  const hora = horaDeActualizacion(actualizadoEn, zona);
  const mensaje = hora ? textos.sinConexion.banda(hora) : textos.sinConexion.bandaSinHora;

  return <Aviso tipo="espera" mensaje={mensaje} testID={testID} />;
}

interface PropiedadesNotaSinConexion {
  mensaje?: string;
  testID?: string;
}

export function NotaSinConexion({
  mensaje = textos.sinConexion.explicacionAccion,
  testID = 'aviso-accion-sin-conexion',
}: PropiedadesNotaSinConexion) {
  const enLinea = useEnLinea();
  const { colores } = useTema();
  if (enLinea) return null;

  return (
    <Text
      numberOfLines={1}
      ellipsizeMode="tail"
      style={[tipografia.ayuda, estilos.nota, { color: colores.colorTextoSecundario }]}
      testID={testID}
    >
      {mensaje}
    </Text>
  );
}

const estilos = StyleSheet.create({
  nota: { flexShrink: 1 },
});
