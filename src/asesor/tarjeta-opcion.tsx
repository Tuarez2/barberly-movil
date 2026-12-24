// Una opción de «Tu corte ideal» (D-128, T10.212): abierta, con todo lo del corte, o compacta.
// Tocar la compacta solo la abre; el botón la abre y genera su imagen. El latón queda únicamente en
// la tarjeta «Mejor opción»: borde, etiqueta e íconos de cuidados (D-137).
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Image as ImagenEnMemoria, Pressable, StyleSheet, Text, View } from 'react-native';

import type { CodigoEstiloCorte } from '@/api/asesor';
import { urlArchivo } from '@/api/cliente';
import { MarcoImagen } from '@/asesor/marco-imagen';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';

const t = textos.asesor;
const ANCHO_MINIATURA = 72;
const TAMANO_ICONO_CUIDADO = 14;

export interface ElementoRecomendacion {
  clave: string;
  // D-131: desde una barbería, el servicio que se reserva (la clave es el corte).
  servicioId?: string;
  nombre: string;
  motivo: string;
  estiloPruebatelo: CodigoEstiloCorte | null;
  indicacion: string | null;
  semanas: number | null;
  minutos: number | null;
  precioDuracion?: string;
  barberosTexto?: string | null;
  // Una sola foto real del portafolio de este estilo.
  fotoReferencia: { id: string; url: string } | null;
  testID: string;
}

// Lo que pasa con la simulación de esta opción.
export interface SimulacionDeOpcion {
  foto: string | null;
  simulada: string | null;
  generando: boolean;
  // Hay botón para generar (o reintentar) y si ahora se puede tocar.
  conBoton: boolean;
  botonActivo: boolean;
  fallo: { tipo: string; mensaje: string } | null;
  // «Te quedan 2 simulaciones este mes» o el aviso de agotadas, solo en una opción.
  aviso: string | null;
  // Error al guardar en la galería.
  errorGuardar: string | null;
}

interface PropiedadesTarjeta {
  elemento: ElementoRecomendacion;
  mejor: boolean;
  abierta: boolean;
  referencia: string | null;
  simulacion: SimulacionDeOpcion;
  alAbrir: () => void;
  alGenerar: () => void;
  alFallarReferencia: () => void;
}

export function TarjetaOpcion(propiedades: PropiedadesTarjeta) {
  const { colores } = useTema();
  const { elemento, abierta, mejor } = propiedades;
  return (
    <View
      style={[
        estilos.tarjeta,
        {
          backgroundColor: colores.colorSuperficie,
          borderColor: mejor
            ? colores.colorAcentoTexto
            : abierta
              ? colores.colorBordeSecundario
              : colores.colorBorde,
        },
      ]}
      testID={elemento.testID}
    >
      {abierta ? <Abierta {...propiedades} /> : <Compacta {...propiedades} />}
    </View>
  );
}

function Abierta({
  elemento,
  mejor,
  referencia,
  simulacion,
  alGenerar,
  alFallarReferencia,
}: PropiedadesTarjeta) {
  const { colores } = useTema();
  const secundario = { color: colores.colorTextoSecundario };
  return (
    <View style={estilos.contenido} testID={`opcion-abierta-${elemento.clave}`}>
      {mejor ? <MejorOpcion /> : null}
      <Text accessibilityRole="header" style={[tipografia.titulo, { color: colores.colorTinta }]}>
        {elemento.nombre}
      </Text>
      <MarcoImagen
        clave={elemento.clave}
        foto={simulacion.foto}
        simulada={simulacion.simulada}
        referencia={referencia}
        generando={simulacion.generando}
        alFallarReferencia={alFallarReferencia}
      />
      {simulacion.errorGuardar ? (
        <Text
          accessibilityRole="alert"
          style={[tipografia.ayuda, { color: colores.colorError }]}
          testID="aviso-guardar-galeria"
        >
          {simulacion.errorGuardar}
        </Text>
      ) : null}
      <AccionSimulacion elemento={elemento} simulacion={simulacion} alGenerar={alGenerar} />
      <Text style={[tipografia.cuerpo, { color: colores.colorTinta }]}>{elemento.motivo}</Text>
      {elemento.semanas !== null || elemento.minutos !== null ? (
        <View style={estilos.cuidados}>
          {elemento.semanas !== null ? (
            <View accessible style={estilos.cuidado} testID={`mantenimiento-${elemento.clave}`}>
              <ConIcono
                icono="tijera"
                mejor={mejor}
                testID={`icono-mantenimiento-${elemento.clave}`}
              >
                <Text style={[tipografia.ayuda, secundario]}>{t.mantenimiento}</Text>
              </ConIcono>
              <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                {t.cadaSemanas(elemento.semanas)}
              </Text>
            </View>
          ) : null}
          {elemento.minutos !== null ? (
            <View accessible style={estilos.cuidado} testID={`peinado-${elemento.clave}`}>
              <ConIcono icono="reloj" mejor={mejor} testID={`icono-peinado-${elemento.clave}`}>
                <Text style={[tipografia.ayuda, secundario]}>{t.peinado}</Text>
              </ConIcono>
              <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                {t.minutosPeinado(elemento.minutos)}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
      {elemento.indicacion ? (
        <View
          style={[estilos.indicacion, { borderColor: colores.colorBorde }]}
          testID={`dile-a-tu-barbero-${elemento.clave}`}
        >
          <ConIcono icono="tijera" mejor={mejor} testID={`icono-indicacion-${elemento.clave}`}>
            <Text style={[tipografia.ayudaFuerte, secundario]}>{t.dileATuBarbero}</Text>
          </ConIcono>
          <Text style={[tipografia.cuerpoMedio, { color: colores.colorTinta }]}>
            {elemento.indicacion}
          </Text>
        </View>
      ) : null}
      {elemento.precioDuracion ? (
        <Text style={[tipografia.detalleFuerte, estilos.numeros, { color: colores.colorTinta }]}>
          {elemento.precioDuracion}
        </Text>
      ) : null}
      {elemento.barberosTexto ? (
        <View style={estilos.barberos}>
          <Icono nombre="usuario" color={colores.colorTextoSecundario} tamano={14} />
          <Text style={[tipografia.ayuda, estilos.flexible, secundario]}>
            {elemento.barberosTexto}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Compacta({
  elemento,
  mejor,
  referencia,
  simulacion,
  alAbrir,
  alGenerar,
  alFallarReferencia,
}: PropiedadesTarjeta) {
  const { colores } = useTema();
  const secundario = { color: colores.colorTextoSecundario };
  const fondoMiniatura = [estilos.miniatura, { backgroundColor: colores.colorFondo }];
  return (
    <View style={estilos.contenido}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={t.pistaAbrirOpcion}
        onPress={alAbrir}
        style={estilos.filaCompacta}
        testID={`abrir-${elemento.clave}`}
      >
        {simulacion.simulada ? (
          // RN-27: el Image de React Native no escribe la imagen en disco.
          <ImagenEnMemoria
            accessible={false}
            source={{ uri: simulacion.simulada }}
            resizeMode="cover"
            style={fondoMiniatura}
            testID={`miniatura-simulada-${elemento.clave}`}
          />
        ) : referencia ? (
          <Image
            accessible={false}
            source={{ uri: urlArchivo(referencia) }}
            cachePolicy="disk"
            contentFit="cover"
            onError={alFallarReferencia}
            style={fondoMiniatura}
            testID={`miniatura-referencia-${elemento.clave}`}
          />
        ) : null}
        <View style={estilos.datosCompacta}>
          {mejor ? <MejorOpcion /> : null}
          <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
            {elemento.nombre}
          </Text>
          <Text numberOfLines={2} style={[tipografia.detalle, secundario]}>
            {elemento.motivo}
          </Text>
          {elemento.semanas !== null ? (
            <ConIcono icono="tijera" mejor={mejor} testID={`icono-mantenimiento-${elemento.clave}`}>
              <Text style={[tipografia.ayuda, estilos.numeros, estilos.ajustable, secundario]}>
                {`${t.mantenimiento} ${t.cadaSemanas(elemento.semanas)}`}
              </Text>
            </ConIcono>
          ) : null}
        </View>
      </Pressable>
      {simulacion.generando ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[tipografia.ayuda, secundario]}
          testID={`pruebatelo-generando-${elemento.clave}`}
        >
          {t.preparandoSimulacion}
        </Text>
      ) : null}
      <AccionSimulacion elemento={elemento} simulacion={simulacion} alGenerar={alGenerar} />
    </View>
  );
}

// El botón de generar (o reintentar) con su fallo y las simulaciones que quedan.
function AccionSimulacion({
  elemento,
  simulacion,
  alGenerar,
}: {
  elemento: ElementoRecomendacion;
  simulacion: SimulacionDeOpcion;
  alGenerar: () => void;
}) {
  const { colores } = useTema();
  const { fallo, aviso, conBoton, generando } = simulacion;
  if (!fallo && !aviso && !conBoton) return null;
  return (
    <View style={estilos.accion}>
      {fallo && !generando ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[
            tipografia.ayuda,
            { color: fallo.tipo === 'limite' ? colores.colorTextoSecundario : colores.colorError },
          ]}
          testID={`pruebatelo-${fallo.tipo}-${elemento.clave}`}
        >
          {fallo.mensaje}
        </Text>
      ) : null}
      {conBoton ? (
        <>
          <Boton
            etiqueta={fallo && !generando ? t.reintentarSimulacion : t.verComoQuedaria}
            tipo="secundario"
            cargando={generando}
            etiquetaEnCurso={textos.enCurso.generando}
            deshabilitado={!simulacion.botonActivo}
            alPresionar={alGenerar}
            testID={`boton-ver-como-${elemento.clave}`}
          />
          <NotaSinConexion testID="aviso-pruebatelo-sin-conexion" />
        </>
      ) : null}
      {aviso ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            tipografia.ayuda,
            estilos.numeros,
            estilos.centrado,
            { color: colores.colorTextoSecundario },
          ]}
          testID="pruebas-restantes"
        >
          {aviso}
        </Text>
      ) : null}
    </View>
  );
}

// Ícono decorativo (el lector de pantalla lee solo el texto): latón en «Mejor opción» (D-137).
function ConIcono({
  icono,
  mejor,
  testID,
  children,
}: {
  icono: NombreIcono;
  mejor: boolean;
  testID: string;
  children: ReactNode;
}) {
  const { colores } = useTema();
  return (
    <View style={estilos.conIcono}>
      <Icono
        nombre={icono}
        color={mejor ? colores.colorAcentoTexto : colores.colorTextoSecundario}
        tamano={TAMANO_ICONO_CUIDADO}
        testID={testID}
      />
      {children}
    </View>
  );
}

function MejorOpcion() {
  const { colores } = useTema();
  return (
    <View
      style={[estilos.mejor, { borderColor: colores.colorAcentoTexto }]}
      testID="etiqueta-mejor-opcion"
    >
      <Icono nombre="destello" color={colores.colorAcentoTexto} tamano={14} />
      <Text style={[tipografia.ayudaFuerte, { color: colores.colorAcentoTexto }]}>
        {t.mejorOpcion}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { borderRadius: radios.radioOpcion, borderWidth: 1.5, padding: espacios.espacio4 },
  contenido: { gap: espacios.espacio3 },
  mejor: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacio1,
  },
  cuidados: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio5 },
  cuidado: { gap: 2 },
  conIcono: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  ajustable: { flexShrink: 1 },
  indicacion: {
    borderRadius: radios.radioHora,
    borderWidth: 1,
    gap: espacios.espacio1,
    padding: espacios.espacioOpcion,
  },
  barberos: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  filaCompacta: { flexDirection: 'row', gap: espacios.espacio3, minHeight: espacios.espacio7 },
  miniatura: { aspectRatio: 3 / 4, borderRadius: radios.radioHora, width: ANCHO_MINIATURA },
  datosCompacta: { flex: 1, gap: espacios.espacio1 },
  accion: { gap: espacios.espacio2 },
  flexible: { flex: 1 },
  centrado: { textAlign: 'center' },
  numeros: { fontVariant: ['tabular-nums'] },
});
