// Visor de la foto de referencia de una cita (D-119, RN-31). Pantalla oscura con la foto completa.
// Privacidad: solo caché en memoria, sin guardar, descargar ni compartir. Por eso no reutiliza
// VisorTrabajos, que guarda en disco. La URL de la API vence a los 10 minutos: si falla al abrirla se
// pide la cita una vez más y, si sigue fallando, se ofrece «Reintentar».
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { urlArchivo } from '@/api/cliente';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';

import { Boton } from './boton';
import { Icono } from './icono';

const t = textos.fotoReferencia;
const TAMANO_CONTROL = 44;

interface PropiedadesVisorFotoReferencia {
  uri: string;
  // Vuelve a pedir la cita y entrega la URL nueva; null si no se pudo.
  alRenovar: () => Promise<string | null>;
  alCerrar: () => void;
}

// Se monta solo mientras está abierto: cada apertura empieza de cero.
export function VisorFotoReferencia({ uri, alRenovar, alCerrar }: PropiedadesVisorFotoReferencia) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const [uriActual, setUriActual] = useState(uri);
  const [intento, setIntento] = useState(0);
  const [renovada, setRenovada] = useState(false);
  const [renovando, setRenovando] = useState(false);
  const [fallo, setFallo] = useState(false);

  const renovar = async () => {
    setRenovando(true);
    setFallo(false);
    let nueva: string | null = null;
    try {
      nueva = await alRenovar();
    } catch {
      nueva = null;
    }
    setRenovando(false);
    if (nueva) {
      setUriActual(nueva);
      setIntento((actual) => actual + 1);
    } else {
      setFallo(true);
    }
  };

  const alFallarImagen = () => {
    if (renovada) {
      setFallo(true);
      return;
    }
    setRenovada(true);
    void renovar();
  };

  return (
    <Modal
      visible
      animationType="fade"
      backdropColor={colores.colorVelo}
      statusBarTranslucent
      // Atrás de Android y gesto de accesibilidad (TalkBack) cierran el visor.
      onRequestClose={alCerrar}
    >
      <View
        accessibilityViewIsModal
        onAccessibilityEscape={alCerrar}
        style={[estilos.fondo, { backgroundColor: colores.colorVelo }]}
        testID="visor-foto-referencia"
      >
        {fallo ? (
          <View
            style={[estilos.error, { backgroundColor: colores.colorSuperficie }]}
            testID="visor-foto-referencia-error"
          >
            <Text
              accessibilityRole="alert"
              style={[tipografia.cuerpo, { color: colores.colorTinta }]}
            >
              {t.visorError}
            </Text>
            <Boton
              etiqueta={t.reintentar}
              tipo="secundario"
              alPresionar={() => void renovar()}
              testID="visor-foto-referencia-reintentar"
            />
          </View>
        ) : renovando ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[tipografia.cuerpo, { color: colores.colorSobrePrimario }]}
          >
            {t.visorCargando}
          </Text>
        ) : (
          <Image
            key={intento}
            accessibilityLabel={t.etiquetaFoto}
            source={{ uri: urlArchivo(uriActual) }}
            contentFit="contain"
            // Nunca en disco (RN-31): solo en memoria.
            cachePolicy="memory"
            onError={alFallarImagen}
            style={estilos.imagen}
            testID="visor-foto-referencia-imagen"
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.cerrarVisor}
          onPress={alCerrar}
          style={[
            estilos.cerrar,
            { backgroundColor: colores.colorSuperficie, top: margenes.top + espacios.espacio3 },
          ]}
          testID="visor-foto-referencia-cerrar"
        >
          <Icono nombre="cerrar" color={colores.colorTinta} tamano={20} />
        </Pressable>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fondo: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  imagen: { height: '100%', width: '100%' },
  cerrar: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    height: TAMANO_CONTROL,
    justifyContent: 'center',
    position: 'absolute',
    right: espacios.espacio4,
    width: TAMANO_CONTROL,
  },
  error: {
    borderRadius: radios.radioTarjeta,
    gap: espacios.espacio3,
    marginHorizontal: espacios.espacio5,
    padding: espacios.espacio5,
  },
});
