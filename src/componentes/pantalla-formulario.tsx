import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { CorteDiagonal } from './corte-diagonal';
import { Entrada } from './entrada';
import { Icono } from './icono';

interface PropiedadesPantallaFormulario {
  titulo: string;
  subtitulo: string;
  ocultarVolver?: boolean;
  children: ReactNode;
}

const TAMANO_VOLVER = 48;
const TAMANO_ICONO_VOLVER = 20;

// Estructura comun de las pantallas de acceso (App 2.0, Figma 67:286, D-53): flecha redonda arriba
// a la izquierda, titulo con corte diagonal, subtitulo y formulario.
export function PantallaFormulario({
  titulo,
  subtitulo,
  ocultarVolver = false,
  children,
}: PropiedadesPantallaFormulario) {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();

  return (
    // T3: behavior="padding" en iOS y Android para evitar que el teclado tape el campo activo o
    // el botón en formularios de acceso. En RN 0.88 KeyboardAvoidingView calcula
    // max(frame.y + frame.height - keyboardY, 0), por lo que si la ventana ya se redimensiona el
    // desplazamiento cae a 0; sin automaticallyAdjustKeyboardInsets para no duplicar espacio en iOS.
    <KeyboardAvoidingView
      behavior="padding"
      style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}
    >
      <ScrollView
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: margenes.top + espacios.espacio3,
            paddingBottom: margenes.bottom + espacios.espacio6,
          },
        ]}
      >
        {ocultarVolver ? null : (
          <View style={estilos.volver}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={textos.volver}
              hitSlop={4}
              onPress={() => {
                haptica.toque();
                router.back();
              }}
              style={[
                estilos.botonVolver,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID="boton-volver"
            >
              <Icono nombre="atras" color={colores.colorTinta} tamano={TAMANO_ICONO_VOLVER} />
            </Pressable>
          </View>
        )}
        <Entrada indice={0}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloGrande, { color: colores.colorTinta }]}
          >
            {titulo}
          </Text>
        </Entrada>
        <CorteDiagonal ancho={72} retraso={120} />
        <Entrada indice={2}>
          <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
            {subtitulo}
          </Text>
        </Entrada>
        <Entrada indice={3}>
          <View style={estilos.formulario}>{children}</View>
        </Entrada>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio3, paddingHorizontal: espacios.espacio4 },
  volver: { alignItems: 'flex-start', marginBottom: espacios.espacio1 },
  botonVolver: {
    alignItems: 'center',
    borderRadius: TAMANO_VOLVER / 2,
    borderWidth: 1,
    height: TAMANO_VOLVER,
    justifyContent: 'center',
    width: TAMANO_VOLVER,
  },
  formulario: { gap: espacios.espacio4, marginTop: espacios.espacio4 },
});
