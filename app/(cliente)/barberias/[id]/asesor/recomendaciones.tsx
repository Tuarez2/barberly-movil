// Recomendaciones del asesor (App 2.0, nodo 59:139). Versión mínima de T5.4: muestra el resultado
// que dejó el asesor en la caché de consultas (sin la foto, RN-27); T5.5 la completa con el diseño,
// los barberos y la reserva (IA-04, IA-05). Si no hay resultado (p. ej., tras reiniciar la app),
// lleva de vuelta al asesor. El diseño la pinta siempre oscura.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useResultadoAsesor } from '@/api/asesor';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { espacios, ForzarModo, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.asesor;
const TAMANO_VOLVER = 44;

export default function Recomendaciones() {
  return (
    <ForzarModo modo="oscuro">
      <StatusBar style="light" />
      <ContenidoRecomendaciones />
    </ForzarModo>
  );
}

function ContenidoRecomendaciones() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const id = String(parametros.id);
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const { data: resultado } = useResultadoAsesor(id);

  const volver = () => {
    haptica.toque();
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/(cliente)/barberias/[id]/asesor', params: { id } });
  };

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="asesor-recomendaciones"
    >
      <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={textos.volver}
          onPress={volver}
          style={[estilos.volver, { backgroundColor: colores.colorSuperficie }]}
          testID="boton-volver-recomendaciones"
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
        </Pressable>
        <Text
          accessibilityRole="header"
          style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
        >
          {t.titulo}
        </Text>
      </View>
      <ScrollView
        contentContainerStyle={[
          estilos.contenido,
          { paddingBottom: margenes.bottom + espacios.espacio5 },
        ]}
      >
        <Entrada indice={0}>
          <TituloDestacado
            tramos={[t.recomendacionesTitulo[0], { texto: t.recomendacionesTitulo[1] }]}
          />
        </Entrada>
        {resultado ? (
          resultado.recomendaciones.map((recomendacion, indice) => (
            <Entrada key={recomendacion.servicio.id} indice={indice + 1}>
              <View
                style={[estilos.tarjeta, { backgroundColor: colores.colorSuperficie }]}
                testID={`recomendacion-${recomendacion.servicio.id}`}
              >
                <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
                  {recomendacion.servicio.nombre}
                </Text>
                <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                  {recomendacion.motivo}
                </Text>
              </View>
            </Entrada>
          ))
        ) : (
          <Entrada indice={1}>
            <View style={estilos.vacio} testID="recomendaciones-sin-resultado">
              <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
                {t.sinResultado}
              </Text>
              <Boton
                etiqueta={t.irAlAsesor}
                tipo="secundario"
                alPresionar={() =>
                  router.replace({ pathname: '/(cliente)/barberias/[id]/asesor', params: { id } })
                }
              />
            </View>
          </Entrada>
        )}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
  },
  volver: {
    alignItems: 'center',
    borderRadius: TAMANO_VOLVER / 2,
    height: TAMANO_VOLVER,
    justifyContent: 'center',
    width: TAMANO_VOLVER,
  },
  contenido: {
    gap: espacios.espacioOpcion,
    paddingHorizontal: espacios.espacio5,
    paddingTop: espacios.espacio4,
  },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio3,
  },
  vacio: { gap: espacios.espacio4 },
});
