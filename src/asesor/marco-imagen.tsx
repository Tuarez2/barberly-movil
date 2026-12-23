// El mismo marco 3:4 para todos los estados de la imagen de una opción, para que nada salte (D-128,
// T10.213): antes y después, generando o foto real de referencia. Sin simulación, sin foto y sin
// generar no deja hueco. RN-27: la foto del cliente y la simulada solo viven en memoria.
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { DeslizadorAntesDespues } from '@/componentes/deslizador-antes-despues';
import { Icono } from '@/componentes/icono';
import { urlArchivo } from '@/api/cliente';
import { textos } from '@/textos';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';

const t = textos.asesor;
const ALFA_VELO = 0.55;

interface PropiedadesMarcoImagen {
  clave: string;
  // URI data: de la foto del cliente y de la simulación.
  foto: string | null;
  simulada: string | null;
  // Foto real del portafolio de este estilo, como la entrega la API.
  referencia: string | null;
  generando: boolean;
  alFallarReferencia: () => void;
}

export function MarcoImagen({
  clave,
  foto,
  simulada,
  referencia,
  generando,
  alFallarReferencia,
}: PropiedadesMarcoImagen) {
  const { colores } = useTema();

  if (simulada && foto) {
    return (
      <View testID={`pruebatelo-resultado-${clave}`}>
        <DeslizadorAntesDespues antes={foto} despues={simulada} testID={`deslizador-${clave}`} />
      </View>
    );
  }
  if (!referencia && !generando) return null;

  const sobreFoto = referencia !== null;
  const colorTexto = sobreFoto ? colores.colorSobrePrimario : colores.colorTinta;

  return (
    <View
      style={[
        estilos.marco,
        { backgroundColor: colores.colorFondo, borderColor: colores.colorBorde },
      ]}
      testID={`marco-imagen-${clave}`}
    >
      {referencia ? (
        <Image
          accessible
          accessibilityLabel={t.fotoReferencia}
          source={{ uri: urlArchivo(referencia) }}
          cachePolicy="disk"
          contentFit="cover"
          onError={alFallarReferencia}
          style={StyleSheet.absoluteFill}
          testID={`foto-referencia-${clave}`}
        />
      ) : null}
      {generando ? (
        <View
          accessible
          accessibilityLabel={t.preparandoSimulacion}
          accessibilityLiveRegion="polite"
          style={[
            estilos.generando,
            sobreFoto && { backgroundColor: conAlfa(colores.colorVelo, ALFA_VELO) },
          ]}
          testID={`pruebatelo-generando-${clave}`}
        >
          <Icono nombre="destello" color={colorTexto} tamano={20} />
          <Text style={[tipografia.textoChicoFuerte, estilos.centrado, { color: colorTexto }]}>
            {t.preparandoSimulacion}
          </Text>
        </View>
      ) : (
        <View
          style={[estilos.etiqueta, { backgroundColor: conAlfa(colores.colorVelo, ALFA_VELO) }]}
        >
          <Text style={[tipografia.ayudaFuerte, { color: colores.colorSobrePrimario }]}>
            {t.fotoReferencia}
          </Text>
        </View>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  marco: {
    aspectRatio: 3 / 4,
    borderRadius: radios.radioTicket,
    borderWidth: 1,
    overflow: 'hidden',
    width: '100%',
  },
  generando: {
    alignItems: 'center',
    bottom: 0,
    gap: espacios.espacio2,
    justifyContent: 'center',
    left: 0,
    padding: espacios.espacio4,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  etiqueta: {
    borderRadius: radios.radioTotal,
    left: espacios.espacio3,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacio1,
    position: 'absolute',
    top: espacios.espacio3,
  },
  centrado: { textAlign: 'center' },
});
