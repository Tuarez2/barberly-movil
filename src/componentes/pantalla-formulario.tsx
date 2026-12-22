import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { espacios, useTema } from '@/tema';

import { EncabezadoPantalla } from './encabezado-pantalla';
import { Entrada } from './entrada';
import { FondoBarraEstado } from './fondo-barra-estado';
import type { TramoTitulo } from './titulo-destacado';

interface PropiedadesPantallaFormulario {
  titulo: readonly TramoTitulo[];
  subtitulo?: string;
  accionDerecha?: ReactNode;
  // Solo se usa si no hay pantalla anterior; la flecha y «atrás» hacen lo mismo que `router.back()`.
  respaldoVolver?: Href;
  // Pantallas de acceso a las que no se vuelve (D-117).
  ocultarVolver?: boolean;
  // Espacio que se deja entre el campo enfocado y el teclado; sube cuando algo importante va justo
  // debajo del campo (p. ej. los requisitos de la contraseña).
  espacioSobreTeclado?: number;
  children: ReactNode;
}

// Estructura común de las pantallas de formulario y de acceso (App 2.0, Figma 67:286, D-53, D-114,
// D-117): `EncabezadoPantalla` con la flecha redonda, el título con su tramo en cursiva y el
// subtítulo, y debajo el formulario.
export function PantallaFormulario({
  titulo,
  subtitulo,
  accionDerecha,
  respaldoVolver,
  ocultarVolver,
  espacioSobreTeclado = espacios.espacio6,
  children,
}: PropiedadesPantallaFormulario) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();

  return (
    <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <KeyboardAwareScrollView
        bottomOffset={espacioSobreTeclado}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          estilos.contenidoPremium,
          {
            paddingTop: espacios.espacio5,
            paddingBottom: margenes.bottom + espacios.espacio6,
          },
        ]}
      >
        <EncabezadoPantalla
          tramos={titulo}
          subtitulo={subtitulo}
          accionDerecha={accionDerecha}
          respaldoVolver={respaldoVolver}
          ocultarVolver={ocultarVolver}
        />
        <Entrada indice={2}>
          <View style={estilos.formularioPremium}>{children}</View>
        </Entrada>
      </KeyboardAwareScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenidoPremium: {
    flexGrow: 1,
    gap: espacios.separacionEncabezadoPremium,
    paddingHorizontal: espacios.espacio5,
  },
  formularioPremium: { gap: espacios.espacio4 },
});
