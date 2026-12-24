// Encabezado común de las pantallas de Perfil y Bandeja Premium (E4D.AF, D-114):
// botón atrás circular de 44 en colorSuperficie, acción derecha opcional, separación de 24,
// TituloDestacado en tituloDetalle (32/36, sin recortes en Android) y subtítulo opcional.
import { type Href, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useFreno } from '@/utilidades/freno';
import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { volverORespaldo } from '@/utilidades/navegacion';

import { Entrada } from './entrada';
import { Icono } from './icono';
import { TituloDestacado, type TramoTitulo } from './titulo-destacado';

export interface PropiedadesEncabezadoPantalla {
  tramos: readonly TramoTitulo[];
  subtitulo?: string;
  accionDerecha?: ReactNode;
  // Se usa solo si no hay pantalla anterior; con `ocultarVolver` no hace falta (D-117).
  respaldoVolver?: Href;
  // Pantallas de acceso a las que no se vuelve (Aceptar términos, Completa tu perfil, ¿Cómo usarás?).
  ocultarVolver?: boolean;
}

const TAMANO_ATRAS = 44;
const TAMANO_ICONO = 20;

export function EncabezadoPantalla({
  tramos,
  subtitulo,
  accionDerecha,
  respaldoVolver = '/',
  ocultarVolver = false,
}: PropiedadesEncabezadoPantalla) {
  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();

  const volver = () => {
    haptica.toque();
    frenar(() => volverORespaldo(router, respaldoVolver));
  };

  return (
    <View style={estilos.encabezado}>
      {ocultarVolver && !accionDerecha ? null : (
        <View style={estilos.barraSuperior}>
          {ocultarVolver ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={textos.volver}
              onPress={volver}
              style={[estilos.botonAtras, { backgroundColor: colores.colorSuperficie }]}
              testID="boton-volver"
            >
              <Icono nombre="atras" color={colores.colorTinta} tamano={TAMANO_ICONO} />
            </Pressable>
          )}
          {accionDerecha ?? null}
        </View>
      )}
      <View style={estilos.bloqueTitulo}>
        <Entrada indice={0}>
          <TituloDestacado
            tramos={tramos}
            estilo={tipografia.tituloDetalle}
            testID="titulo-pantalla"
          />
        </Entrada>
        {subtitulo ? (
          <Entrada indice={1}>
            <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
              {subtitulo}
            </Text>
          </Entrada>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  encabezado: { gap: espacios.espacio5 },
  barraSuperior: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  botonAtras: {
    alignItems: 'center',
    borderRadius: TAMANO_ATRAS / 2,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    width: TAMANO_ATRAS,
  },
  bloqueTitulo: { gap: espacios.espacio2 },
});
