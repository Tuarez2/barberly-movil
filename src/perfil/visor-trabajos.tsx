import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import {
  BackHandler,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { urlArchivo } from '@/api/cliente';
import type { FotoPortafolio } from '@/api/contrato';
import { nombreEstiloCorte } from '@/api/portafolio';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';

const t = textos.portafolio;
const TAMANO_CONTROL = 44;
const formatoFecha = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Guayaquil',
});

interface PropiedadesVisor {
  fotos: FotoPortafolio[];
  indice: number;
  enLinea: boolean;
  alCambiar: (foto: FotoPortafolio) => void;
  alCerrar: () => void;
  alEditar?: (foto: FotoPortafolio) => void;
  alEliminar?: (foto: FotoPortafolio) => void;
}

export function VisorTrabajos({
  fotos,
  indice,
  enLinea,
  alCambiar,
  alCerrar,
  alEditar,
  alEliminar,
}: PropiedadesVisor) {
  const { colores } = useTema();
  const { width: ancho, height: alto } = useWindowDimensions();
  const margenes = useSafeAreaInsets();
  const reducir = useReducedMotion();
  const lista = useRef<FlatList<FotoPortafolio>>(null);
  const foto = fotos[indice];
  const altoImagen = Math.min(ancho, Math.round(alto * 0.5));

  useEffect(() => {
    const retroceso = BackHandler.addEventListener('hardwareBackPress', () => {
      alCerrar();
      return true;
    });
    return () => retroceso.remove();
  }, [alCerrar]);

  if (!foto) return null;

  const mostrarPagina = (posicion: number) => {
    const siguiente = fotos[posicion];
    if (siguiente && posicion !== indice) alCambiar(siguiente);
  };
  const desplazar = (posicion: number) => {
    if (!fotos[posicion]) return;
    lista.current?.scrollToIndex({ index: posicion, animated: !reducir });
    mostrarPagina(posicion);
  };

  return (
    <View
      onAccessibilityEscape={alCerrar}
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: colores.colorFondo, paddingTop: margenes.top },
      ]}
      testID="visor-trabajos"
    >
      <View style={estilos.cabecera}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.visor.volver}
          onPress={alCerrar}
          style={[estilos.control, { backgroundColor: colores.colorSuperficie }]}
          testID="boton-cerrar-visor-trabajo"
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
        </Pressable>
        <View style={estilos.paginacion}>
          {fotos.length > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.visor.anterior}
              accessibilityState={{ disabled: indice === 0 }}
              disabled={indice === 0}
              onPress={() => desplazar(indice - 1)}
              style={estilos.control}
            >
              <Icono
                nombre="atras"
                tamano={20}
                color={indice === 0 ? colores.colorBorde : colores.colorTinta}
              />
            </Pressable>
          ) : null}
          <Text
            accessibilityLiveRegion="polite"
            style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}
            testID="posicion-visor-trabajo"
          >
            {t.visor.posicion(indice + 1, fotos.length)}
          </Text>
          {fotos.length > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.visor.siguiente}
              accessibilityState={{ disabled: indice === fotos.length - 1 }}
              disabled={indice === fotos.length - 1}
              onPress={() => desplazar(indice + 1)}
              style={estilos.control}
            >
              <Icono
                nombre="siguiente"
                tamano={20}
                color={indice === fotos.length - 1 ? colores.colorBorde : colores.colorTinta}
              />
            </Pressable>
          ) : null}
        </View>
      </View>

      <FlatList
        key={`${ancho}-${fotos.length}`}
        ref={lista}
        data={fotos}
        horizontal
        pagingEnabled
        initialScrollIndex={indice}
        initialNumToRender={2}
        windowSize={3}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        getItemLayout={(_, posicion) => ({
          length: ancho,
          offset: ancho * posicion,
          index: posicion,
        })}
        onMomentumScrollEnd={({ nativeEvent }) =>
          mostrarPagina(Math.round(nativeEvent.contentOffset.x / ancho))
        }
        onScrollEndDrag={({ nativeEvent }) => {
          const posicion = nativeEvent.contentOffset.x / ancho;
          if (Math.abs(posicion - Math.round(posicion)) < 0.01) mostrarPagina(Math.round(posicion));
        }}
        testID="paginas-visor-trabajo"
        renderItem={({ item, index }) => {
          const estilo = nombreEstiloCorte(item.estilo);
          return (
            <ScrollView
              accessibilityElementsHidden={index !== indice}
              importantForAccessibility={index === indice ? 'auto' : 'no-hide-descendants'}
              nestedScrollEnabled
              style={{ width: ancho }}
              contentContainerStyle={estilos.pagina}
              testID={`pagina-visor-${item.id}`}
            >
              <Image
                accessibilityLabel={t.altFoto(estilo)}
                source={{ uri: urlArchivo(item.url) }}
                cachePolicy="disk"
                contentFit="contain"
                style={[
                  estilos.foto,
                  { backgroundColor: colores.colorSuperficie, height: altoImagen },
                ]}
              />
              <Text style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}>
                {estilo}
              </Text>
              {item.descripcion ? (
                <Text style={[tipografia.cuerpo, { color: colores.colorTinta }]}>
                  {item.descripcion}
                </Text>
              ) : null}
              <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                {formatoFecha.format(new Date(item.creadaEn))}
              </Text>
            </ScrollView>
          );
        }}
      />

      {!enLinea || alEditar || alEliminar ? (
        <View style={[estilos.pie, { paddingBottom: margenes.bottom + espacios.espacio4 }]}>
          <NotaSinConexion testID="aviso-visor-sin-conexion" />
          <View style={estilos.acciones}>
            {alEditar ? (
              <View style={estilos.accion}>
                <Boton
                  etiqueta={t.visor.editar}
                  tipo="secundario"
                  deshabilitado={!enLinea}
                  alPresionar={() => alEditar(foto)}
                  testID="boton-editar-trabajo"
                />
              </View>
            ) : null}
            {alEliminar ? (
              <View style={estilos.accion}>
                <Boton
                  etiqueta={t.visor.eliminar}
                  tipo="peligro"
                  deshabilitado={!enLinea}
                  alPresionar={() => alEliminar(foto)}
                  testID="boton-eliminar-trabajo"
                />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio2,
  },
  control: {
    alignItems: 'center',
    borderRadius: TAMANO_CONTROL / 2,
    justifyContent: 'center',
    minHeight: TAMANO_CONTROL,
    minWidth: TAMANO_CONTROL,
  },
  paginacion: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  pagina: {
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio2,
  },
  foto: { borderRadius: radios.radioTarjeta, marginBottom: espacios.espacio2, width: '100%' },
  pie: {
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio2,
  },
  acciones: { flexDirection: 'row', gap: espacios.espacio3 },
  accion: { flex: 1 },
});
