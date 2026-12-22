// Tarjeta de inscripción de Lista de espera Premium (E4D.AF, T10.149, D-114).
// Bloque de fecha (mínimo 56, sin usar new Date('AAAA-MM-DD')), separador vertical punteado,
// detalle de barbería/servicio/barbero y pie con dos acciones de igual ancho y alto mínimo 50.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { InscripcionEspera } from '@/api/contrato';
import { Icono } from '@/componentes/icono';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { fechaLocal, mayuscula, partesFecha, zonaLocalDispositivo } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.listaEspera;

const ANCHO_MINIMO_FECHA = 56;
const ALTO_MINIMO_ACCION = 50;
const TAMANO_FLECHA = 16;

export interface PropiedadesTarjetaListaEspera {
  inscripcion: InscripcionEspera;
  bloqueado: boolean;
  alSalir: (inscripcion: InscripcionEspera) => void;
  alVerHorarios: (inscripcion: InscripcionEspera) => void;
}

export function TarjetaListaEspera({
  inscripcion,
  bloqueado,
  alSalir,
  alVerHorarios,
}: PropiedadesTarjetaListaEspera) {
  const { colores } = useTema();
  const partes = partesFecha(inscripcion.fecha);
  const anioFecha = inscripcion.fecha.slice(0, 4);
  const anioActual = fechaLocal(new Date(), zonaLocalDispositivo()).slice(0, 4);
  const esOtroAnio = anioFecha !== anioActual;

  const fechaLegible = esOtroAnio
    ? `${mayuscula(partes.completa)} de ${anioFecha}`
    : mayuscula(partes.completa);
  const nombreBarberoAccesible =
    inscripcion.barbero?.nombreVisible ?? textos.reserva.barbero.cualquiera;
  const lineaBarbero = inscripcion.barbero
    ? t.conBarberoLinea(inscripcion.barbero.nombreVisible)
    : t.conCualquieraLinea;

  return (
    <View
      style={[
        estilos.tarjeta,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
      testID={`inscripcion-${inscripcion.id}`}
    >
      <View
        accessible
        accessibilityLabel={t.etiquetaInscripcion(
          inscripcion.barberia.nombre,
          inscripcion.servicio.nombre,
          nombreBarberoAccesible,
          fechaLegible,
        )}
        style={estilos.cuerpo}
        testID={`inscripcion-info-${inscripcion.id}`}
      >
        <View style={estilos.bloqueFecha} testID={`inscripcion-fecha-${inscripcion.id}`}>
          <Text style={[tipografia.bloque, { color: colores.colorAcentoTexto }]}>
            {partes.diaSemana.toLocaleUpperCase('es')}
          </Text>
          <Text style={[tipografia.tituloTicket, { color: colores.colorTinta }]}>{partes.dia}</Text>
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
            {partes.mesCorto}
          </Text>
          {esOtroAnio ? (
            <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
              {anioFecha}
            </Text>
          ) : null}
        </View>

        <View
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          style={estilos.separadorContenedor}
          testID={`inscripcion-separador-${inscripcion.id}`}
        >
          <View style={[estilos.separadorPunteado, { borderColor: colores.colorBorde }]} />
        </View>

        <View style={estilos.detalle}>
          <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
            {inscripcion.barberia.nombre}
          </Text>
          <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
            {inscripcion.servicio.nombre}
          </Text>
          <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
            {lineaBarbero}
          </Text>
        </View>
      </View>

      <View style={[estilos.pie, { borderTopColor: colores.colorBorde }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.etiquetaSalir(inscripcion.barberia.nombre, fechaLegible)}
          accessibilityState={{ disabled: bloqueado }}
          disabled={bloqueado}
          onPress={() => {
            haptica.toque();
            alSalir(inscripcion);
          }}
          style={({ pressed }) => [
            estilos.accion,
            (bloqueado || pressed) && estilos.accionPresionada,
          ]}
          testID={`boton-salir-${inscripcion.id}`}
        >
          <Text
            style={[
              tipografia.textoChicoMedio,
              estilos.textoAccion,
              { color: colores.colorTextoSecundario },
            ]}
          >
            {t.salir}
          </Text>
        </Pressable>

        <View
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          style={[estilos.divisorPie, { backgroundColor: colores.colorBorde }]}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.etiquetaVerHorarios(inscripcion.barberia.nombre, fechaLegible)}
          accessibilityState={{ disabled: bloqueado }}
          disabled={bloqueado}
          onPress={() => {
            haptica.toque();
            alVerHorarios(inscripcion);
          }}
          style={({ pressed }) => [
            estilos.accion,
            estilos.accionConIcono,
            (bloqueado || pressed) && estilos.accionPresionada,
          ]}
          testID={`boton-ver-horarios-${inscripcion.id}`}
        >
          <Text
            style={[
              tipografia.textoChicoFuerte,
              estilos.textoAccion,
              { color: colores.colorTinta },
            ]}
          >
            {t.verHorarios}
          </Text>
          <View style={estilos.iconoFijo}>
            <Icono nombre="siguiente" color={colores.colorTextoPrimario} tamano={TAMANO_FLECHA} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cuerpo: {
    alignItems: 'stretch',
    flexDirection: 'row',
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  bloqueFecha: {
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
    minWidth: ANCHO_MINIMO_FECHA,
  },
  separadorContenedor: {
    alignSelf: 'stretch',
    overflow: 'hidden',
    width: 1,
  },
  separadorPunteado: {
    borderStyle: 'dashed',
    borderWidth: 1,
    flex: 1,
    width: 4,
  },
  detalle: {
    flex: 1,
    gap: espacios.espacio1,
    justifyContent: 'center',
    minWidth: 0,
  },
  pie: {
    alignItems: 'stretch',
    borderTopWidth: 1,
    flexDirection: 'row',
  },
  divisorPie: {
    width: 1,
  },
  accion: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    minHeight: ALTO_MINIMO_ACCION,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacio3,
  },
  accionConIcono: {
    flexDirection: 'row',
    gap: espacios.espacio1,
  },
  accionPresionada: {
    opacity: 0.68,
  },
  textoAccion: {
    flexShrink: 1,
    textAlign: 'center',
  },
  iconoFijo: {
    flexShrink: 0,
  },
});
