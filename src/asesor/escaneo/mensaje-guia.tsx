// Mensaje de la guía del escaneo (D-103, T10.82/T10.83): vive en la zona reservada bajo la vista
// previa, no sobre la cara. Se lee en pantalla de inmediato y se anuncia al lector de pantalla como
// región en vivo, sin repetir el mismo mensaje y como máximo uno cada ~1,5 s.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { tipografia, useTema } from '@/tema';
import { textos } from '@/textos';

import { ANUNCIO_MINIMO_MS, type EstadoAnuncio, SIN_ANUNCIOS, siguienteAnuncio } from './anuncio';
import type { Indicacion } from './logica';

const t = textos.asesor;

// Con la trasera la instrucción va a quien sostiene el teléfono, no a quien posa (T10.80).
export function textoDeIndicacion(indicacion: Indicacion, trasera: boolean): string {
  return trasera ? t.escaneo.trasera[indicacion] : t.escaneo[indicacion];
}

interface Props {
  indicacion: Indicacion;
  trasera: boolean;
  // Alto reservado (no cambia con el texto).
  alto: number;
  // Acción de accesibilidad: pasar al modo manual desde el mensaje.
  alElegirManual: () => void;
  // Solo desarrollo: una pulsación larga abre el panel de umbrales.
  alPulsarLargo?: () => void;
}

export function MensajeGuia({ indicacion, trasera, alto, alElegirManual, alPulsarLargo }: Props) {
  const { colores } = useTema();
  const mensaje = textoDeIndicacion(indicacion, trasera);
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

  const aviso = indicacion === 'sinLuz';
  return (
    <>
      <Text
        accessible
        accessibilityActions={[{ name: 'manual', label: t.escaneo.manual }]}
        accessibilityHint={t.escaneo.pistaManual}
        accessibilityLabel={mensaje}
        accessibilityRole="text"
        // Se lee por `escaneo-anuncio`, con límite de ritmo; esta línea es la versión visual.
        numberOfLines={2}
        onAccessibilityAction={(evento) => {
          if (evento.nativeEvent.actionName === 'manual') alElegirManual();
        }}
        onLongPress={__DEV__ ? alPulsarLargo : undefined}
        style={[
          tipografia.textoChicoFuerte,
          estilos.mensaje,
          { color: aviso ? colores.colorAcentoTexto : colores.colorTinta, height: alto },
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
