import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import type { BarberoBarberia } from '@/api/contrato';
import { nombreEstiloCorte } from '@/api/portafolio';
import { resumenCalificacionBarbero } from '@/api/resenas';
import type { TurnoBarbero } from '@/barberos/proximos-turnos';
import { estiloTarjetaElegible } from '@/componentes/borde-eleccion';
import { Esqueleto } from '@/componentes/esqueleto';
import { FilaPresionable } from '@/componentes/fila-presionable';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { textosRedesSociales } from '@/textos/redes-sociales';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

interface PropiedadesFilaBarbero {
  barbero: BarberoBarberia;
  // Línea del próximo turno; sin ella no se muestra (por ejemplo, barbería pausada).
  turno?: TurnoBarbero;
  // Marcado para reservar con él (D-123): borde de tinta, como una fila de servicio elegida.
  elegido?: boolean;
  // Nombre del servicio marcado que este barbero no ofrece: sale atenuado y no se puede elegir.
  noOfrece?: string | null;
  // Con él el área de elección es un botón; sin él la fila solo se lee.
  alElegir?: () => void;
  // Abre la galería pública de trabajos del barbero (E4D.F, D-74). Va fuera del área de elección.
  alVerTrabajos?: () => void;
  pista?: string;
}

const TAMANO_FOTO = 72;
const TAMANO_PUNTO = 8;
const OPACIDAD_ATENUADA = 0.55;
const ACCION_TRABAJOS = 'trabajos';

// Barbero de la barbería como tarjeta, con el mismo sistema que la fila de servicio (D-122, D-123):
// foto o inicial de 72 arriba, nombre, calificación, especialidad y próximo turno. «Trabajos (N)» queda
// fuera del área de elección para que tocarlo no marque al barbero.
export function FilaBarbero({
  barbero,
  turno,
  elegido = false,
  noOfrece = null,
  alElegir,
  alVerTrabajos,
  pista,
}: PropiedadesFilaBarbero) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const [fotoFallida, setFotoFallida] = useState<string | null>(null);
  const t = textos.detalleBarberia;
  const elegible = alElegir !== undefined && noOfrece === null;
  const marcado = elegible && elegido;
  const calificacion = resumenCalificacionBarbero(
    barbero.calificacionPromedio,
    barbero.totalResenas,
    t.barberoNuevo,
  );
  const especialidad = t.especialidad((barbero.estilosFrecuentes ?? []).map(nombreEstiloCorte));
  const etiquetaTrabajos =
    barbero.redesSociales && !barbero.totalTrabajos
      ? textosRedesSociales.portafolio
      : textos.portafolio.verTrabajos(barbero.totalTrabajos ?? 0);
  const textoTurno =
    turno?.tipo === 'turno' ? turno.etiqueta : turno?.tipo === 'sin-turnos' ? t.sinTurnos : null;
  const mostrarFoto = Boolean(barbero.urlFoto) && fotoFallida !== barbero.urlFoto;

  const zona = (
    <>
      {mostrarFoto ? (
        <Image
          accessible={false}
          source={{ uri: urlArchivo(barbero.urlFoto ?? '') }}
          cachePolicy="disk"
          contentFit="cover"
          transition={reducir ? 0 : movimiento.duracionBase}
          onError={() => setFotoFallida(barbero.urlFoto)}
          style={[estilos.foto, { backgroundColor: colores.colorFondo }]}
          testID="foto-barbero"
        />
      ) : (
        <View
          testID="inicial-barbero"
          style={[estilos.foto, estilos.inicial, { borderColor: colores.colorBorde }]}
        >
          <Text style={[tipografia.titulo, { color: colores.colorTinta }]}>
            {barbero.nombreVisible.trim().charAt(0).toUpperCase()}
          </Text>
        </View>
      )}
      <View style={estilos.datos}>
        <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
          {barbero.nombreVisible}
        </Text>
        <View style={estilos.calificacion}>
          {calificacion.conPromedio ? (
            <Icono
              nombre="estrella"
              color={colores.colorAcentoTexto}
              relleno={colores.colorAcentoTexto}
              tamano={14}
            />
          ) : null}
          <Text
            testID="calificacion-barbero"
            style={[
              tipografia.ayudaFuerte,
              estilos.cifra,
              {
                color: calificacion.conPromedio ? colores.colorTinta : colores.colorTextoSecundario,
              },
            ]}
          >
            {calificacion.textoSinEstrella}
          </Text>
        </View>
        {especialidad ? (
          <Text
            testID={`especialidad-barbero-${barbero.id}`}
            style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}
          >
            {especialidad}
          </Text>
        ) : null}
        {noOfrece !== null ? (
          <Text
            testID={`no-ofrece-barbero-${barbero.id}`}
            style={[tipografia.textoChicoFuerte, { color: colores.colorTextoSecundario }]}
          >
            {t.noOfrece(noOfrece)}
          </Text>
        ) : turno?.tipo === 'cargando' ? (
          <View testID={`esqueleto-turno-${barbero.id}`} style={estilos.esqueletoTurno}>
            <Esqueleto ancho={120} alto={14} />
          </View>
        ) : textoTurno ? (
          <View style={estilos.turno} testID={`turno-barbero-${barbero.id}`}>
            <View
              testID={`punto-turno-${barbero.id}`}
              style={[
                estilos.punto,
                {
                  backgroundColor:
                    turno?.tipo === 'turno' ? colores.colorExito : colores.colorTextoSecundario,
                },
              ]}
            />
            <Text
              style={[tipografia.textoChicoFuerte, estilos.cifra, { color: colores.colorTinta }]}
            >
              {textoTurno}
            </Text>
          </View>
        ) : null}
      </View>
    </>
  );

  // «Trabajos (N)» es un botón propio: su toque no marca al barbero. En una tarjeta elegible el lector
  // lo ofrece como acción de la tarjeta (un elemento accesible no deja alcanzar botones anidados) y el
  // botón visible no se repite; en una tarjeta que no se puede elegir sigue siendo un botón aparte.
  const botonTrabajos = alVerTrabajos ? (
    <Pressable
      accessible={!elegible}
      accessibilityRole="button"
      accessibilityLabel={`${etiquetaTrabajos}, ${barbero.nombreVisible}`}
      onPress={() => {
        haptica.toque();
        alVerTrabajos();
      }}
      style={estilos.botonTrabajos}
      testID={`boton-trabajos-barbero-${barbero.id}`}
    >
      <Icono nombre="imagen" color={colores.colorTextoSecundario} tamano={16} />
      <Text style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}>
        {etiquetaTrabajos}
      </Text>
    </Pressable>
  ) : null;

  const etiqueta = t.etiquetaBarbero(
    barbero.nombreVisible,
    calificacion.conPromedio && calificacion.promedioCorto
      ? t.etiquetaCalificacion(calificacion.promedioCorto, barbero.totalResenas)
      : calificacion.texto,
    especialidad || null,
    textoTurno,
    noOfrece === null ? null : t.noOfrece(noOfrece),
  );

  // D-124: toda la tarjeta elige al barbero (borde, relleno y el espacio junto a «Trabajos»).
  if (elegible) {
    return (
      <FilaPresionable
        etiqueta={etiqueta}
        pista={pista}
        alPresionar={alElegir}
        seleccionada={elegido}
        acciones={
          alVerTrabajos ? [{ nombre: ACCION_TRABAJOS, etiqueta: etiquetaTrabajos }] : undefined
        }
        alAccion={(nombre) => {
          if (nombre === ACCION_TRABAJOS) alVerTrabajos?.();
        }}
        testID={`fila-barbero-${barbero.id}`}
        estilo={[estilos.tarjeta, estiloTarjetaElegible(colores, marcado, espacios.espacio3)]}
      >
        <View testID={`zona-barbero-${barbero.id}`} style={estilos.zona}>
          {zona}
        </View>
        {botonTrabajos}
      </FilaPresionable>
    );
  }

  return (
    <View
      testID={`fila-barbero-${barbero.id}`}
      style={[estilos.tarjeta, estiloTarjetaElegible(colores, false, espacios.espacio3)]}
    >
      <View
        accessible
        accessibilityLabel={etiqueta}
        testID={`zona-barbero-${barbero.id}`}
        style={[estilos.zona, noOfrece !== null && { opacity: OPACIDAD_ATENUADA }]}
      >
        {zona}
      </View>
      {botonTrabajos}
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { borderRadius: radios.radioOpcion, gap: espacios.espacio1 },
  zona: { alignItems: 'flex-start', flexDirection: 'row', gap: espacios.espacio3 },
  foto: { borderRadius: radios.radioTotal, height: TAMANO_FOTO, width: TAMANO_FOTO },
  inicial: { alignItems: 'center', borderWidth: 1, justifyContent: 'center' },
  datos: { flex: 1, flexShrink: 1, gap: espacios.espacio1 },
  calificacion: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio1 },
  cifra: { fontVariant: ['tabular-nums'] },
  turno: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  punto: { borderRadius: radios.radioTotal, height: TAMANO_PUNTO, width: TAMANO_PUNTO },
  esqueletoTurno: { paddingVertical: espacios.espacio1 },
  botonTrabajos: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    columnGap: espacios.espacio2,
    flexDirection: 'row',
    marginLeft: TAMANO_FOTO + espacios.espacio3,
    minHeight: 44,
  },
});
