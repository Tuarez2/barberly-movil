import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import type { BarberoBarberia } from '@/api/contrato';
import { resumenCalificacion } from '@/api/resenas';
import { FilaPresionable } from '@/componentes/fila-presionable';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { textosRedesSociales } from '@/textos/redes-sociales';
import { conAlfa, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

interface PropiedadesFilaBarbero {
  barbero: BarberoBarberia;
  // Nombres de los servicios que ofrece, ya resueltos desde el catálogo.
  servicios: string[];
  // Con él la fila es un botón: en la reserva elige a este barbero (RES-02).
  alPresionar?: () => void;
  // Abre la galería pública de trabajos del barbero (E4D.F, D-74).
  alVerTrabajos?: () => void;
  pista?: string;
}

const TAMANO_FOTO = 44;

// Barbero de la barbería (Figma 10:228, BUS-07, D-57, D-74): foto opcional o su inicial, nombre,
// calificación, servicios y acceso "Trabajos (N)" a su portafolio.
export function FilaBarbero({
  barbero,
  servicios,
  alPresionar,
  alVerTrabajos,
  pista,
}: PropiedadesFilaBarbero) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const lista = servicios.join(' · ');
  const etiquetaTrabajos =
    barbero.redesSociales && !barbero.totalTrabajos
      ? textosRedesSociales.portafolio
      : textos.portafolio.verTrabajos(barbero.totalTrabajos ?? 0);
  const calificacion = resumenCalificacion(
    barbero.calificacionPromedio,
    barbero.totalResenas,
    textos.detalleBarberia.barberoNuevo,
  );

  return (
    <FilaPresionable
      etiqueta={textos.detalleBarberia.etiquetaBarbero(
        barbero.nombreVisible,
        lista,
        calificacion.texto,
      )}
      pista={pista}
      alPresionar={alPresionar}
      testID={`fila-barbero-${barbero.id}`}
      estilo={estilos.fila}
    >
      {barbero.urlFoto ? (
        <Image
          accessible={false}
          source={{ uri: urlArchivo(barbero.urlFoto) }}
          cachePolicy="disk"
          contentFit="cover"
          transition={reducir ? 0 : movimiento.duracionBase}
          style={[estilos.foto, { backgroundColor: colores.colorFondo }]}
          testID="foto-barbero"
        />
      ) : (
        <View
          testID="inicial-barbero"
          style={[estilos.foto, estilos.inicial, { borderColor: colores.colorBorde }]}
        >
          <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
            {barbero.nombreVisible.trim().charAt(0).toUpperCase()}
          </Text>
        </View>
      )}
      <View style={estilos.datos}>
        <View style={estilos.cabecera}>
          <Text
            numberOfLines={1}
            style={[tipografia.cuerpoFuerte, estilos.nombre, { color: colores.colorTinta }]}
          >
            {barbero.nombreVisible}
          </Text>
          <Text
            testID="calificacion-barbero"
            style={[
              tipografia.ayudaFuerte,
              estilos.calificacion,
              {
                color: calificacion.esNueva ? colores.colorTextoSecundario : colores.colorTinta,
              },
            ]}
          >
            {calificacion.texto}
          </Text>
        </View>
        {lista ? (
          <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
            {lista}
          </Text>
        ) : null}
        {alVerTrabajos ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${etiquetaTrabajos}, ${barbero.nombreVisible}`}
            hitSlop={{
              top: espacios.espacioIcono,
              bottom: espacios.espacioIcono,
              left: espacios.espacio1,
              right: espacios.espacio1,
            }}
            onPress={() => {
              haptica.toque();
              alVerTrabajos();
            }}
            style={[
              estilos.botonTrabajos,
              {
                backgroundColor: conAlfa(colores.colorPrimario, 0.1),
                borderColor: conAlfa(colores.colorPrimario, 0.28),
              },
            ]}
            testID={`boton-trabajos-barbero-${barbero.id}`}
          >
            <Icono nombre="imagen" color={colores.colorPrimario} tamano={14} />
            <Text style={[tipografia.ayudaFuerte, { color: colores.colorPrimario }]}>
              {etiquetaTrabajos}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </FilaPresionable>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio3,
  },
  foto: { borderRadius: radios.radioTotal, height: TAMANO_FOTO, width: TAMANO_FOTO },
  inicial: { alignItems: 'center', borderWidth: 1, justifyContent: 'center' },
  datos: { flex: 1, gap: espacios.espacio1 },
  cabecera: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  nombre: { flex: 1 },
  calificacion: { fontVariant: ['tabular-nums'] },
  botonTrabajos: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radios.radioHora,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio1,
    marginTop: espacios.espacio1,
    minHeight: 36,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacio1,
  },
});
