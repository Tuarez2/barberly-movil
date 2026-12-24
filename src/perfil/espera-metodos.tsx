// D-139: mientras se consulta como entra la cuenta se ve el encabezado con volver, sin formulario.
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { Esqueleto } from '@/componentes/esqueleto';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { espacios } from '@/tema';
import { textos } from '@/textos';

type Encabezado = Pick<
  ComponentProps<typeof PantallaFormulario>,
  'titulo' | 'subtitulo' | 'respaldoVolver'
>;

export function EsperaMetodos(encabezado: Encabezado) {
  return (
    <PantallaFormulario {...encabezado}>
      <View
        accessible
        accessibilityLabel={textos.carga}
        accessibilityRole="progressbar"
        style={estilos.bloque}
        testID="espera-metodos"
      >
        <Esqueleto alto={56} />
        <Esqueleto alto={56} />
        <Esqueleto alto={52} />
      </View>
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacios.espacio4 },
});
