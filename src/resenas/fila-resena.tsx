// Fila de reseña de la pestaña Reseñas (D-125): un solo elemento para el lector de pantalla y, aparte,
// sus acciones (opciones de la propia reseña y «Reservar este corte»). La reseña en sí no se toca.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Resena } from '@/api/contrato';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { etiquetaFechaResena } from './fecha-resena';

const TAMANO_AVATAR = 40;
const TAMANO_TACTIL = 44;
const ESTRELLAS = [1, 2, 3, 4, 5] as const;

interface PropiedadesFilaResena {
  resena: Resena;
  zona: string;
  ahora: Date;
  // Servicio activo y barbería sin pausar: si no, la reseña se lee pero no ofrece reservar.
  puedeReservar: boolean;
  // Sin conexión «Reservar este corte» queda visible pero deshabilitado.
  enLinea: boolean;
  alReservar: (resena: Resena) => void;
  alAbrirOpciones: (resena: Resena) => void;
}

export function FilaResena({
  resena,
  zona,
  ahora,
  puedeReservar,
  enLinea,
  alReservar,
  alAbrirOpciones,
}: PropiedadesFilaResena) {
  const { colores } = useTema();
  const t = textos.resenasDetalle;
  const fecha = etiquetaFechaResena(resena.creadoEn, ahora, zona);
  const sinNombre = resena.autor === t.autorEliminado;
  const inicial = resena.autor.trim().charAt(0).toUpperCase();

  return (
    <View style={estilos.fila} testID={`resena-${resena.id}`}>
      <View style={estilos.columna}>
        <View
          accessible
          accessibilityLabel={t.etiquetaResena(
            resena.autor,
            resena.calificacion,
            resena.servicio.nombre,
            resena.barbero.nombreVisible,
            fecha,
            resena.esPropia,
            resena.comentario,
          )}
          style={estilos.contenido}
          testID={`contenido-resena-${resena.id}`}
        >
          <View style={estilos.cabecera}>
            <View
              style={[
                estilos.avatar,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID={`avatar-resena-${resena.id}`}
            >
              {sinNombre ? (
                <Icono nombre="usuario" color={colores.colorTextoSecundario} tamano={20} />
              ) : (
                <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                  {inicial}
                </Text>
              )}
            </View>
            <View style={estilos.datos}>
              <View style={estilos.lineaNombre}>
                <View style={estilos.autor}>
                  <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                    {resena.autor}
                  </Text>
                  {resena.esPropia ? (
                    <View
                      style={[
                        estilos.etiquetaPropia,
                        { borderColor: colores.colorBordeSecundario },
                      ]}
                      testID={`badge-tu-resena-${resena.id}`}
                    >
                      <Text
                        style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}
                      >
                        {textos.detalleBarberia.tuResena}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {fecha ? (
                  <Text
                    style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                    testID={`fecha-resena-${resena.id}`}
                  >
                    {fecha}
                  </Text>
                ) : null}
              </View>
              <View style={estilos.lineaEstrellas}>
                {ESTRELLAS.map((n) => (
                  <Icono
                    key={n}
                    nombre="estrella"
                    tamano={14}
                    color={n <= resena.calificacion ? colores.colorAcentoTexto : colores.colorBorde}
                    relleno={n <= resena.calificacion ? colores.colorAcentoTexto : 'none'}
                  />
                ))}
                <Text
                  style={[
                    tipografia.ayuda,
                    estilos.servicio,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {`${resena.servicio.nombre} · ${resena.barbero.nombreVisible}`}
                </Text>
              </View>
            </View>
          </View>
          {resena.comentario ? (
            <Text style={[tipografia.textoChico, { color: colores.colorTinta }]}>
              {resena.comentario}
            </Text>
          ) : null}
        </View>
        {puedeReservar ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.etiquetaReservar(
              resena.servicio.nombre,
              resena.barbero.nombreVisible,
            )}
            accessibilityState={{ disabled: !enLinea }}
            disabled={!enLinea}
            onPress={() => {
              haptica.toque();
              alReservar(resena);
            }}
            style={({ pressed }) => [
              estilos.reservar,
              !enLinea && estilos.deshabilitado,
              pressed && estilos.presionado,
            ]}
            testID={`reservar-resena-${resena.id}`}
          >
            <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
              {t.reservarEsteCorte}
            </Text>
            <Icono nombre="flechaDerecha" color={colores.colorTinta} tamano={16} />
          </Pressable>
        ) : null}
      </View>
      {resena.esPropia ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.opciones}
          onPress={() => {
            haptica.toque();
            alAbrirOpciones(resena);
          }}
          style={({ pressed }) => [estilos.opciones, pressed && estilos.presionado]}
          testID={`opciones-resena-${resena.id}`}
        >
          <Icono nombre="masOpciones" color={colores.colorTinta} tamano={20} />
        </Pressable>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio1,
    paddingVertical: espacios.espacio3,
  },
  columna: { flex: 1, gap: espacios.espacio1 },
  contenido: { gap: espacios.espacio2 },
  cabecera: { alignItems: 'flex-start', flexDirection: 'row', gap: espacios.espacio3 },
  avatar: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    height: TAMANO_AVATAR,
    justifyContent: 'center',
    width: TAMANO_AVATAR,
  },
  datos: { flex: 1, gap: espacios.espacio1 },
  lineaNombre: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  autor: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    flexWrap: 'wrap',
    gap: espacios.espacio2,
  },
  etiquetaPropia: {
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    paddingHorizontal: espacios.espacio2,
    paddingVertical: espacios.espacio1,
  },
  lineaEstrellas: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio1 },
  servicio: { flexShrink: 1, marginLeft: espacios.espacio2 },
  reservar: {
    alignItems: 'center',
    alignSelf: 'flex-end',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'flex-end',
    minHeight: TAMANO_TACTIL,
  },
  opciones: {
    alignItems: 'center',
    height: TAMANO_TACTIL,
    justifyContent: 'center',
    width: TAMANO_TACTIL,
  },
  deshabilitado: { opacity: 0.45 },
  presionado: { opacity: 0.72 },
});
