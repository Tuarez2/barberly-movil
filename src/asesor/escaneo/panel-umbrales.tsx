// Panel para ver y ajustar los umbrales del escaneo guiado en el teléfono (D-103). Solo existe en
// builds de desarrollo (__DEV__): en producción no se renderiza ni se muestra nada. Lee números y
// cambia umbrales en memoria; no guarda nada.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  ajustarUmbral,
  CALIBRACION_LADO,
  CONFIG_ESCANEO,
  invertirSiluetaSelfie,
  ladoDeGiro,
  type Diagnostico,
  leerUmbral,
  type PoseEscaneo,
  DESVIO_NARIZ_MINIMO,
  rangoGiro,
  restaurarUmbrales,
  SIGNO_YAW_IZQUIERDA,
  type UmbralAjustable,
  UMBRALES_AJUSTABLES,
} from './logica';
import { espaciosLibres, margenLateralFoto } from './geometria';
import { type RostroAlDisparar, useLecturas, useMedidaFoto } from './lecturas';
import { CALIBRACION_VISTA, cambiarCalibracionVista, restaurarCalibracionVista } from './vista';

const AJUSTABLES = Object.keys(UMBRALES_AJUSTABLES) as UmbralAjustable[];

interface Props {
  pose: PoseEscaneo;
  trasera: boolean;
  diagnostico: Diagnostico | null;
}

function numero(valor: number | null, decimales = 1, unidad = ''): string {
  return valor === null ? '—' : `${valor.toFixed(decimales)}${unidad}`;
}

// D-136: con qué giro, tamaño, centro y sitio libre se disparó la última foto de la cámara.
function textoUltimaFoto(rostro: RostroAlDisparar | null): string {
  if (!rostro) return 'Al disparar: —';
  const { yaw, tamano, centroX, centroY, anchoCara, narizDesvio, trasera } = rostro;
  let libre = 'libre —';
  if (centroX !== null && anchoCara !== null) {
    const { izquierda, derecha } = espaciosLibres(
      centroX,
      anchoCara,
      CONFIG_ESCANEO.toleranciaCostado,
    );
    const lado = yaw === null ? null : ladoDeGiro(yaw, trasera, narizDesvio);
    // Delante es hacia donde mira la nariz; sin saberlo, por lado de la pantalla.
    libre =
      lado === null
        ? `libre izq. ${numero(izquierda, 2)} der. ${numero(derecha, 2)}`
        : `libre delante ${numero(lado === 'izquierda' ? izquierda : derecha, 2)} detrás ${numero(
            lado === 'izquierda' ? derecha : izquierda,
            2,
          )}`;
  }
  return `Al disparar: giro ${numero(yaw)}° · tamaño ${numero(tamano, 2)} · centro ${numero(
    centroX,
    2,
  )}, ${numero(centroY, 2)} · ${libre}`;
}

export function PanelUmbrales({ pose, trasera, diagnostico }: Props) {
  const lecturas = useLecturas();
  const foto = useMedidaFoto();
  // Los umbrales viven fuera de React: este contador solo vuelve a pintar el panel al ajustarlos.
  const [, repintar] = useState(0);
  if (!__DEV__) return null;
  const rango = rangoGiro(pose, trasera);
  const ajustar = (clave: UmbralAjustable, pasos: number) => {
    ajustarUmbral(clave, pasos);
    repintar((n) => n + 1);
  };
  return (
    <ScrollView style={estilos.panel} testID="panel-umbrales">
      <Text style={estilos.titulo}>Umbrales (solo desarrollo)</Text>
      <Text style={estilos.linea} testID="panel-umbrales-rostro">
        Rostros {lecturas.rostros} · pose {pose} · cámara {trasera ? 'trasera' : 'frontal'}
      </Text>
      <Text style={estilos.linea} testID="panel-umbrales-yaw">
        Yaw {numero(lecturas.yaw)}° · vale |yaw| {pose === 'frente' ? '<' : ''}
        {pose === 'frente'
          ? rango.maximo
          : rango.maximo === null
            ? `${rango.minimo}+`
            : `${rango.minimo}–${rango.maximo}`}
        ° · lado {diagnostico?.ladoGiro ?? '—'} · signo izq.{' '}
        {SIGNO_YAW_IZQUIERDA * (trasera ? -1 : 1)}
      </Text>
      <Text style={estilos.linea} testID="panel-umbrales-nariz">
        Nariz {numero(lecturas.narizDesvio, 2)} (− = izquierda de la pantalla) · lado por{' '}
        {lecturas.narizDesvio !== null && Math.abs(lecturas.narizDesvio) >= DESVIO_NARIZ_MINIMO
          ? 'nariz'
          : 'yaw'}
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
        Centro {numero(lecturas.centroX, 2)}, {numero(lecturas.centroY, 2)} (zona{' '}
        {CONFIG_ESCANEO.zonaCentral}, de lado {CONFIG_ESCANEO.zonaCentralLado}) · tamaño{' '}
        {numero(lecturas.tamano, 2)} ({CONFIG_ESCANEO.tamanoMinimo}–{CONFIG_ESCANEO.tamanoMaximo})
      </Text>
      <Text style={estilos.linea} testID="panel-umbrales-foto">
        Última foto{' '}
        {foto
          ? `${foto.ancho}×${foto.alto} (${(Math.min(foto.ancho, foto.alto) / Math.max(foto.ancho, foto.alto)).toFixed(2)})`
          : '—'}{' '}
        · margen por costado {margenLateralFoto().toFixed(2)}
      </Text>
      <Text style={estilos.linea} testID="panel-umbrales-ultima">
        {textoUltimaFoto(foto?.rostro ?? null)}
      </Text>
      <Text style={estilos.linea} testID="panel-umbrales-vista">
        Vista {numero(lecturas.vistaX, 2)},{numero(lecturas.vistaY, 2)}{' '}
        {numero(lecturas.vistaAncho, 2)}×{numero(lecturas.vistaAlto, 2)} · cuadro{' '}
        {lecturas.cuadroOrientacion ?? '—'}
        {lecturas.cuadroEspejo ? ' espejo' : ''}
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
      <View style={estilos.ajustes}>
        {AJUSTABLES.map((clave) => (
          <View key={clave} style={estilos.ajuste}>
            <Pressable
              accessibilityLabel={`Bajar ${UMBRALES_AJUSTABLES[clave].nombre}`}
              onPress={() => ajustar(clave, -1)}
              style={estilos.boton}
              testID={`panel-ajuste-${clave}-menos`}
            >
              <Text style={estilos.textoBoton}>−</Text>
            </Pressable>
            <Text style={estilos.valor} testID={`panel-ajuste-${clave}`}>
              {UMBRALES_AJUSTABLES[clave].nombre} {leerUmbral(clave)}
              {UMBRALES_AJUSTABLES[clave].unidad}
            </Text>
            <Pressable
              accessibilityLabel={`Subir ${UMBRALES_AJUSTABLES[clave].nombre}`}
              onPress={() => ajustar(clave, 1)}
              style={estilos.boton}
              testID={`panel-ajuste-${clave}-mas`}
            >
              <Text style={estilos.textoBoton}>+</Text>
            </Pressable>
          </View>
        ))}
        <Pressable
          accessibilityLabel="Cambiar si la caja del detector viene vertical o en el buffer"
          onPress={() => {
            cambiarCalibracionVista({
              cajaEn: CALIBRACION_VISTA.cajaEn === 'vertical' ? 'buffer' : 'vertical',
            });
            repintar((n) => n + 1);
          }}
          style={estilos.restaurar}
          testID="panel-calibracion-caja"
        >
          <Text style={estilos.textoBoton}>Caja: {CALIBRACION_VISTA.cajaEn}</Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Invertir el espejo de la caja"
          onPress={() => {
            cambiarCalibracionVista({ invertirEspejo: !CALIBRACION_VISTA.invertirEspejo });
            repintar((n) => n + 1);
          }}
          style={estilos.restaurar}
          testID="panel-calibracion-espejo"
        >
          <Text style={estilos.textoBoton}>
            Espejo: {CALIBRACION_VISTA.invertirEspejo ? 'invertido' : 'normal'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Invertir la silueta de la selfie"
          onPress={() => {
            invertirSiluetaSelfie(!CALIBRACION_LADO.invertirSelfie);
            repintar((n) => n + 1);
          }}
          style={estilos.restaurar}
          testID="panel-silueta-selfie"
        >
          <Text style={estilos.textoBoton}>
            Silueta selfie: {CALIBRACION_LADO.invertirSelfie ? 'invertida' : 'normal'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Restaurar umbrales"
          onPress={() => {
            restaurarUmbrales();
            restaurarCalibracionVista();
            invertirSiluetaSelfie(false);
            repintar((n) => n + 1);
          }}
          style={estilos.restaurar}
          testID="panel-ajuste-restaurar"
        >
          <Text style={estilos.textoBoton}>Restaurar</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  panel: {
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderRadius: 8,
    bottom: 8,
    left: 8,
    padding: 8,
    position: 'absolute',
    right: 8,
    top: 8,
  },
  titulo: { color: '#f5c451', fontSize: 12, fontWeight: '700', marginBottom: 2 },
  linea: { color: '#fff', fontSize: 11 },
  ajustes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  ajuste: { alignItems: 'center', flexDirection: 'row', gap: 4 },
  boton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 6,
    height: 28,
    justifyContent: 'center',
    width: 28,
  },
  restaurar: {
    alignItems: 'center',
    backgroundColor: 'rgba(245,196,81,0.4)',
    borderRadius: 6,
    height: 28,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  textoBoton: { color: '#fff', fontSize: 13, fontWeight: '700' },
  valor: { color: '#fff', fontSize: 11 },
});
