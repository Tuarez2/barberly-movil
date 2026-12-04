// Cabecera de Bloquear horario (78:1200) y Mi disponibilidad (79:1206): volver redondo y título con
// la palabra en cursiva.
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Entrada } from '@/componentes/entrada';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { espacios, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const TAMANO_ATRAS = 44;
const TAMANO_ICONO = 20;

export function EncabezadoAgenda({ titulo }: { titulo: readonly [string, string] }) {
  const router = useRouter();
  const { colores } = useTema();
  const volver = () =>
    router.canGoBack() ? router.back() : router.replace('/(barbero)/agenda/hoy');
  return (
    <View style={estilos.encabezado}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={textos.volver}
        testID="boton-volver"
        onPress={() => {
          haptica.toque();
          volver();
        }}
        style={[estilos.atras, { backgroundColor: colores.colorSuperficie }]}
      >
        <Icono nombre="atras" color={colores.colorTinta} tamano={TAMANO_ICONO} />
      </Pressable>
      <Entrada indice={0}>
        <TituloDestacado tramos={[titulo[0], { texto: titulo[1] }]} testID="titulo-pantalla" />
      </Entrada>
    </View>
  );
}

const estilos = StyleSheet.create({
  encabezado: { gap: espacios.espacio5 },
  atras: {
    alignItems: 'center',
    borderRadius: TAMANO_ATRAS / 2,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    width: TAMANO_ATRAS,
  },
});
