// Instrucción en vivo y línea de apoyo de la cámara (D-103, D-127): viven en la zona reservada bajo la
// vista previa, no sobre la cara. La instrucción se lee de inmediato y se anuncia al lector de
// pantalla como región en vivo, sin repetir el mismo mensaje y como máximo uno cada ~1,5 s.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import type { PoseAsesor } from '@/api/asesor';
import { tipografia, useTema } from '@/tema';
import { textos } from '@/textos';

import { ANUNCIO_MINIMO_MS, type EstadoAnuncio, SIN_ANUNCIOS, siguienteAnuncio } from './anuncio';
import { esMedioLado, type Indicacion } from './logica';

const t = textos.asesor;

// Con la trasera la instrucción va a quien sostiene el teléfono, no a quien posa (T10.80).
export function textoDeIndicacion(
  indicacion: Indicacion,
  trasera: boolean,
  pose: PoseAsesor = 'frente',
): string {
  const grupo = trasera ? t.escaneo.trasera : t.escaneo;
  const medioLado = esMedioLado(pose, trasera);
  if (indicacion === 'sinRostro' || indicacion === 'centrar') {
    if (pose !== 'perfil') return grupo.centraOvalo;
    return medioLado ? t.escaneo.ubicaSiluetaSelfie : grupo.ubicaSilueta;
  }
  if (indicacion === 'girarLado' && medioLado) return t.escaneo.girarPoco;
  if (indicacion === 'listo') return grupo.quieto;
  return grupo[indicacion];
}

export interface DatosApoyo {
  pose: PoseAsesor;
  trasera: boolean;
  sinAnalisis: boolean;
  indicacion: Indicacion | null;
  conFlash: boolean;
  simulaciones: number;
}

// La línea de apoyo bajo la instrucción.
export function lineaDeApoyo({
  pose,
  trasera,
  sinAnalisis,
  indicacion,
  conFlash,
  simulaciones,
}: DatosApoyo): string {
  if (pose === 'nuca') return t.apoyo.nuca;
  if (sinAnalisis) return t.apoyo.sinAnalisis;
  // Con poca luz no hay captura automática, pero el flash alumbra al tocar el botón.
  if (indicacion === 'sinLuz' && conFlash) return t.apoyo.flash;
  if (pose === 'frente') return trasera ? t.apoyo.trasera.frente : t.apoyo.frente;
  // A medio lado la persona casi no ve la pantalla: se le avisa que la foto se siente.
  if (esMedioLado(pose, trasera)) return t.apoyo.selfieLado;
  return simulaciones <= 0 ? t.apoyo.sinSimulaciones : t.apoyo.trasera.lado;
}

interface Props {
  indicacion: Indicacion;
  trasera: boolean;
  pose: PoseAsesor;
  // Alto reservado (no cambia con el texto).
  alto: number;
  // Solo desarrollo: una pulsación larga abre el panel de umbrales.
  alPulsarLargo?: () => void;
}

export function MensajeGuia({ indicacion, trasera, pose, alto, alPulsarLargo }: Props) {
  const { colores } = useTema();
  const mensaje = textoDeIndicacion(indicacion, trasera, pose);
  const [anuncio, setAnuncio] = useState('');
  const estadoAnuncio = useRef<EstadoAnuncio>(SIN_ANUNCIOS);

  // Cada cambio de mensaje se anuncia al ritmo permitido: si es muy pronto, se espera lo que falte.
  useEffect(() => {
    const falta = Math.max(0, ANUNCIO_MINIMO_MS - (Date.now() - estadoAnuncio.current.en));
    const temporizador = setTimeout(() => {
      const salida = siguienteAnuncio(estadoAnuncio.current, mensaje, Date.now());
      estadoAnuncio.current = salida.estado;
      if (salida.anunciar !== null) setAnuncio(salida.anunciar);
    }, falta);
    return () => clearTimeout(temporizador);
  }, [mensaje]);

  return (
    <>
      <Text
        accessible
        accessibilityLabel={mensaje}
        accessibilityRole="text"
        // Se lee por `escaneo-anuncio`, con límite de ritmo; esta línea es la versión visual.
        numberOfLines={2}
        onLongPress={__DEV__ ? alPulsarLargo : undefined}
        style={[
          tipografia.textoChicoFuerte,
          estilos.mensaje,
          { color: colores.colorTinta, height: alto },
        ]}
        testID="escaneo-indicacion"
      >
        {mensaje}
      </Text>
      <Text accessibilityLiveRegion="polite" style={estilos.anuncio} testID="escaneo-anuncio">
        {anuncio}
      </Text>
    </>
  );
}

const estilos = StyleSheet.create({
  mensaje: { textAlign: 'center', textAlignVertical: 'center' },
  // Invisible: solo lo lee el lector de pantalla.
  anuncio: { height: 1, opacity: 0, position: 'absolute', width: 1 },
});
