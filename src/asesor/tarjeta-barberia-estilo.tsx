// La tarjeta de «Dónde hacértelo» (D-135, IA-05): portada con el estado, calificación, distancia,
// dirección, trabajos con el corte, el servicio que lo incluye y «Reservar». Son dos acciones
// separadas, también para el lector de pantalla: el resto de la tarjeta abre la barbería.
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { BarberiaPorEstilo } from '@/api/asesor';
import { urlArchivo } from '@/api/cliente';
import { Boton } from '@/componentes/boton';
import { PortadaVacia } from '@/componentes/fila-barberia';
import {
  estadoBarberia,
  estaDisponibleAhora,
  etiquetaCalificacionDistancia,
  lineaCalificacionDistancia,
} from '@/explorar/tarjeta';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { useAlApoyar } from '@/utilidades/al-apoyar';

const t = textos.asesor;
const tDetalle = textos.detalleBarberia;
const ALTO_PORTADA = 112;
const TAMANO_PUNTO = 6;
const MAXIMO_FOTOS = 3;

export function TarjetaBarberiaEstilo({
  opcion,
  alAbrir,
  alReservar,
  alApoyar,
}: {
  opcion: BarberiaPorEstilo;
  alAbrir: () => void;
  alApoyar?: () => void;
  alReservar: () => void;
}) {
  const { colores } = useTema();
  const apoyo = useAlApoyar(alApoyar);
  const [fallidas, setFallidas] = useState<Record<string, string>>({});
  const fotos = (opcion.fotosPortafolio ?? [])
    .filter((foto) => foto.url && fallidas[foto.id] !== foto.url)
    .slice(0, MAXIMO_FOTOS);
  const { barberia, servicio, precioDesde, duracionMinutos } = opcion;
  const estado = estadoBarberia(barberia);
  const precioDuracion = `${tDetalle.precio(precioDesde)} · ${tDetalle.duracion(duracionMinutos)}`;

  return (
    <View
      style={[
        estilos.tarjeta,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          barberia.nombre,
          estado,
          etiquetaCalificacionDistancia(barberia),
          barberia.direccion,
          t.servicioConCorte(servicio.nombre),
          precioDuracion,
        ].join(', ')}
        accessibilityHint={t.dondeHacerteloPista}
        onPressIn={apoyo.apoyar}
        onPressOut={apoyo.soltar}
        onPress={() => {
          apoyo.pulsar();
          alAbrir();
        }}
        testID={`barberia-estilo-${barberia.id}`}
      >
        <View style={estilos.foto}>
          {barberia.urlPortada ? (
            <Image
              accessible={false}
              source={{ uri: urlArchivo(barberia.urlPortada) }}
              cachePolicy="disk"
              contentFit="cover"
              style={StyleSheet.absoluteFill}
              testID={`portada-estilo-${barberia.id}`}
            />
          ) : (
            <PortadaVacia alto={ALTO_PORTADA} nombre={barberia.nombre} />
          )}
          <View
            style={[
              estilos.estado,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
          >
            <View
              style={[
                estilos.punto,
                {
                  backgroundColor: estaDisponibleAhora(barberia)
                    ? colores.colorExito
                    : colores.colorTextoSecundario,
                },
              ]}
            />
            <Text
              style={[tipografia.ayudaFuerte, estilos.ajustable, { color: colores.colorTinta }]}
            >
              {estado}
            </Text>
          </View>
        </View>
        <View style={estilos.info}>
          <Text numberOfLines={2} style={[tipografia.opcion, { color: colores.colorTinta }]}>
            {barberia.nombre}
          </Text>
          <Text
            style={[tipografia.detalle, { color: colores.colorTinta }]}
            testID={`linea-barberia-${barberia.id}`}
          >
            {lineaCalificacionDistancia(barberia)}
          </Text>
          <Text
            numberOfLines={2}
            style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
          >
            {barberia.direccion}
          </Text>
          {fotos.length > 0 ? (
            <View style={estilos.trabajos}>
              <Text style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}>
                {t.trabajosConCorte}
              </Text>
              <View style={estilos.fotos} testID={`fotos-estilo-barberia-${barberia.id}`}>
                {fotos.map((foto) => (
                  <Image
                    key={foto.id}
                    accessible={false}
                    source={{ uri: urlArchivo(foto.url) }}
                    onError={() =>
                      setFallidas((actuales) => ({ ...actuales, [foto.id]: foto.url }))
                    }
                    cachePolicy="disk"
                    contentFit="cover"
                    style={[
                      estilos.fotoEstilo,
                      { backgroundColor: colores.colorFondo, borderColor: colores.colorBorde },
                    ]}
                    testID={`foto-estilo-${foto.id}`}
                  />
                ))}
              </View>
            </View>
          ) : null}
          <View style={[estilos.divisor, { backgroundColor: colores.colorBorde }]} />
          <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
            {t.servicioConCorte(servicio.nombre)}
          </Text>
          <Text
            style={[tipografia.detalle, estilos.numeros, { color: colores.colorTextoSecundario }]}
          >
            {precioDuracion}
          </Text>
        </View>
      </Pressable>
      <View style={estilos.accion}>
        <Boton
          etiqueta={tDetalle.reservarServicio}
          etiquetaAccesible={t.reservarEn(barberia.nombre)}
          tipo="tinta"
          alPresionar={alReservar}
          testID={`reservar-estilo-${barberia.id}`}
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { borderRadius: radios.radioCita, borderWidth: 1, overflow: 'hidden' },
  foto: { height: ALTO_PORTADA, overflow: 'hidden', width: '100%' },
  estado: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    left: espacios.espacio3,
    maxWidth: '85%',
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
    position: 'absolute',
    top: espacios.espacio3,
  },
  punto: { borderRadius: TAMANO_PUNTO / 2, height: TAMANO_PUNTO, width: TAMANO_PUNTO },
  ajustable: { flexShrink: 1 },
  info: { gap: espacios.espacio1, padding: espacios.espacio4 },
  trabajos: { gap: espacios.espacio2, marginTop: espacios.espacio2 },
  fotos: { flexDirection: 'row', gap: espacios.espacio2 },
  fotoEstilo: {
    aspectRatio: 1,
    borderRadius: radios.radioHora,
    borderWidth: 1,
    flex: 1,
    maxWidth: 92,
  },
  divisor: { height: 1, marginVertical: espacios.espacio2 },
  numeros: { fontVariant: ['tabular-nums'] },
  accion: { paddingBottom: espacios.espacio4, paddingHorizontal: espacios.espacio4 },
});
