// Panel para ajustar los umbrales del escaneo guiado en el teléfono (D-103). Solo existe en builds
// de desarrollo (__DEV__): en producción no se renderiza ni se muestra nada. Solo lee números.
import { StyleSheet, Text, View } from 'react-native';

import { CONFIG_ESCANEO, type Diagnostico, SIGNO_YAW_IZQUIERDA, yawObjetivo } from './logica';
import { type LadoPerfil, type PoseEscaneo } from './logica';
import { useLecturas } from './lecturas';

interface Props {
  pose: PoseEscaneo;
  lado: LadoPerfil;
  diagnostico: Diagnostico | null;
}

function numero(valor: number | null, decimales = 1, unidad = ''): string {
  return valor === null ? '—' : `${valor.toFixed(decimales)}${unidad}`;
}

export function PanelUmbrales({ pose, lado, diagnostico }: Props) {
  const lecturas = useLecturas();
  if (!__DEV__) return null;
  const objetivo = yawObjetivo(pose, lado);
  const tolerancia = CONFIG_ESCANEO[pose].tolerancia;
  return (
    <View pointerEvents="none" style={estilos.panel} testID="panel-umbrales">
      <Text style={estilos.titulo}>Umbrales (solo desarrollo)</Text>
      <Text style={estilos.linea} testID="panel-umbrales-rostro">
        Rostros {lecturas.rostros} · pose {pose}
        {pose === 'perfil' ? ` (${lado})` : ''}
      </Text>
      <Text style={estilos.linea} testID="panel-umbrales-yaw">
        Yaw {numero(lecturas.yaw)}° · objetivo {objetivo}° ±{tolerancia}° · signo izq.{' '}
        {SIGNO_YAW_IZQUIERDA}
      </Text>
      <Text style={estilos.linea}>
        Pitch {numero(lecturas.pitch)}° · Roll {numero(lecturas.roll)}°
      </Text>
      <Text style={estilos.linea} testID="panel-umbrales-brillo">
        Brillo {numero(lecturas.brillo, 0)} (mín. {CONFIG_ESCANEO.brilloMinimo}) · respaldo{' '}
        {lecturas.luzRespaldo ?? '—'}
      </Text>
      <Text style={estilos.linea} testID="panel-umbrales-exposicion">
        ISO {numero(lecturas.iso, 0)} · exposición {numero(lecturas.exposicion * 1000, 1, ' ms')}
      </Text>
      <Text style={estilos.linea} testID="panel-umbrales-posicion">
        Centro {numero(lecturas.centroX, 2)}, {numero(lecturas.centroY, 2)} (±
        {CONFIG_ESCANEO.centroTolerancia}) · tamaño {numero(lecturas.tamano, 2)} (
        {CONFIG_ESCANEO.tamanoMinimo}–{CONFIG_ESCANEO.tamanoMaximo})
      </Text>
      <Text style={estilos.linea}>
        Caja {numero(lecturas.cajaX, 0)},{numero(lecturas.cajaY, 0)} {numero(lecturas.cajaAncho, 0)}
        ×{numero(lecturas.cajaAlto, 0)} · cuadro {numero(lecturas.cuadroAncho, 0)}×
        {numero(lecturas.cuadroAlto, 0)}
      </Text>
      <Text style={estilos.linea} testID="panel-umbrales-estado">
        {diagnostico
          ? `Estado: ${diagnostico.indicacion} · disparar ${diagnostico.disparar ? 'sí' : 'no'} · ${Math.round(diagnostico.progreso * 100)}%`
          : 'Estado: —'}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  panel: {
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderRadius: 8,
    left: 8,
    padding: 8,
    position: 'absolute',
    right: 8,
    top: 8,
  },
  titulo: { color: '#f5c451', fontSize: 12, fontWeight: '700', marginBottom: 2 },
  linea: { color: '#fff', fontSize: 11 },
});
