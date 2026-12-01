// Detalle de una cita del barbero (App 2.0: iniciada 77:1228, futura 77:1283 y hoja de cancelar
// 77:1330; T4.7; AGE-04, AGE-05, AGE-07, AGE-11, RN-14, RN-17, RN-19, D-41, D-26). GET /citas/:id
// (cliente con teléfono, servicio, duración, precio, notas, estado y urlFotoReferencia),
// PATCH /citas/:id/estado (AUSENTE) y PATCH /citas/:id/cancelar con motivo obligatorio. Completar
// abre Registrar pago. Antes del inicio solo se cancela; desde el inicio solo se completa o se marca
// ausente (D-41): lo decide la hora local y la API lo confirma con TRANSICION_INVALIDA.
// La ficha de estilo completa (último servicio, GET /citas/:id/ficha-estilo) llega en T5.6: aquí
// solo ocupa su lugar con las notas y la foto de referencia de la cita.
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAhora, ZONA_AGENDA } from '@/agenda/agenda';
import {
  anticipoPagado,
  useCambiarEstadoCita,
  useCancelarCitaPersonal,
  useCitaPersonal,
} from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import type { CitaPersonal } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EtiquetaEstado } from '@/componentes/etiqueta-estado';
import { tonoEstadoCita } from '@/componentes/fila-cita';
import { FilaDato } from '@/componentes/fila-dato';
import { HojaCancelarCitas } from '@/componentes/hoja-cancelar-citas';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.citaBarbero;
const tEstados = textos.reserva.exito.estados;
const tReserva = textos.reserva.exito;
const HOY = '/(barbero)/hoy';

const TAMANO_ATRAS = 44;
const TAMANO_PUNTO = 8;
const TAMANO_RELOJ = 14;
const ALTO_FOTO = 160;
const MILISEGUNDOS_MINUTO = 60_000;

// Tras estos rechazos la cita cambió en el servidor: la hoja se cierra y el aviso queda en la pantalla.
const CODIGOS_CIERRAN_HOJA = new Set(['TRANSICION_INVALIDA', 'NO_ENCONTRADO']);

function unico(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? '';
}

function primerNombreCliente(nombre: string | null): string | null {
  return (nombre ?? '').trim().split(/\s+/)[0] || null;
}

// "Vie 27 nov · 10:30 a 11:15"
function cuandoCita(cita: CitaPersonal): string {
  const partes = partesFecha(fechaLocal(new Date(cita.iniciaEn), ZONA_AGENDA));
  return t.cuando(
    tReserva.diaCorto(partes.diaSemana, partes.dia, partes.mesCorto),
    horaLocal(cita.iniciaEn, ZONA_AGENDA),
    horaLocal(cita.terminaEn, ZONA_AGENDA),
  );
}

export default function DetalleCitaBarbero() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const consulta = useCitaPersonal(unico(parametros.id));

  const volver = () => (router.canGoBack() ? router.back() : router.replace(HOY));

  if (consulta.data) {
    return (
      <Contenido
        cita={consulta.data}
        alVolver={volver}
        errorRefresco={consulta.isRefetchError ? consulta.error : null}
      />
    );
  }

  const marco = (contenido: ReactNode) => (
    <View
      style={[
        estilos.marco,
        { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio5 },
      ]}
    >
      <BotonAtras alPresionar={volver} />
      {contenido}
    </View>
  );

  if (consulta.isError) {
    if (consulta.error instanceof ErrorApi && consulta.error.codigo === 'NO_ENCONTRADO') {
      return marco(
        <Entrada>
          <View style={estilos.estado} testID="cita-no-encontrada">
            <Text
              accessibilityRole="header"
              style={[tipografia.titulo, { color: colores.colorTinta }]}
            >
              {t.noEncontradaTitulo}
            </Text>
            <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
              {mensajeDeError(consulta.error, t.mensajes)}
            </Text>
            <Boton
              etiqueta={t.irHoy}
              tipo="secundario"
              alPresionar={() => router.replace(HOY)}
              testID="boton-ir-hoy"
            />
          </View>
        </Entrada>,
      );
    }
    return marco(
      <View style={estilos.estado} testID="error-cita">
        <Aviso mensaje={mensajeDeError(consulta.error, t.mensajes)} />
        <Boton
          etiqueta={t.reintentar}
          tipo="secundario"
          cargando={consulta.isFetching}
          alPresionar={() => void consulta.refetch()}
          testID="boton-reintentar"
        />
      </View>,
    );
  }

  return marco(
    <View
      accessibilityLabel={t.cargando}
      accessibilityRole="progressbar"
      style={estilos.esqueleto}
      testID="esqueleto-cita"
    >
      <Esqueleto ancho="35%" alto={26} radio={radios.radioTotal} />
      <Esqueleto ancho="70%" alto={36} />
      <Esqueleto alto={64} radio={radios.radioCita} />
      <Esqueleto alto={120} radio={radios.radioCita} />
    </View>,
  );
}

function BotonAtras({ alPresionar }: { alPresionar: () => void }) {
  const { colores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={textos.volver}
      testID="boton-volver"
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={[estilos.atras, { backgroundColor: colores.colorSuperficie }]}
    >
      <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
    </Pressable>
  );
}

interface PropiedadesContenido {
  cita: CitaPersonal;
  alVolver: () => void;
  errorRefresco: unknown;
}

function Contenido({ cita, alVolver, errorRefresco }: PropiedadesContenido) {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const ahora = useAhora().getTime();
  const ausente = useCambiarEstadoCita();
  const cancelar = useCancelarCitaPersonal();
  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [avisoAccion, setAvisoAccion] = useState<string | null>(null);
  const [sinApp, setSinApp] = useState(false);

  const variables = { id: cita.id, barberiaId: cita.barberia.id };
  const nombre = cita.cliente.nombre?.trim() || t.cliente;
  const telefono = cita.cliente.telefono;
  const activa = cita.estado === 'PENDIENTE' || cita.estado === 'CONFIRMADA';
  const iniciada = Date.parse(cita.iniciaEn) <= ahora;
  const restante = Math.ceil((Date.parse(cita.terminaEn) - ahora) / MILISEGUNDOS_MINUTO);
  const enCurso = activa && iniciada && restante > 0;
  const anticipo = anticipoPagado(cita);
  const precio = textos.detalleBarberia.precio;
  const ocupada = ausente.isPending || cancelar.isPending;

  const llamar = () => {
    if (!telefono) return;
    setSinApp(false);
    Linking.openURL(`tel:${telefono.replace(/[^\d+]/g, '')}`).catch(() => setSinApp(true));
  };

  const completar = () =>
    router.push({ pathname: '/(barbero)/citas/[id]/pago', params: { id: cita.id } });

  const marcarAusente = () => {
    if (enviando.current) return;
    enviando.current = true;
    setAvisoAccion(null);
    ausente.mutate(
      { ...variables, entrada: { estado: 'AUSENTE' } },
      {
        onSuccess: () => {
          enviando.current = false;
          haptica.exito();
        },
        onError: (error) => {
          enviando.current = false;
          haptica.error();
          setAvisoAccion(mensajeDeError(error, t.mensajes));
        },
      },
    );
  };

  const abrirHoja = () => {
    cancelar.reset();
    setAvisoAccion(null);
    setHojaAbierta(true);
  };
  const cerrarHoja = () => {
    if (!cancelar.isPending) setHojaAbierta(false);
  };

  const confirmarCancelar = (motivo: string) => {
    if (enviando.current) return;
    enviando.current = true;
    cancelar.mutate(
      { ...variables, motivo },
      {
        onSuccess: () => {
          enviando.current = false;
          haptica.exito();
          setHojaAbierta(false);
        },
        onError: (error) => {
          enviando.current = false;
          haptica.error();
          if (erroresPorCampo(error).motivo) return;
          if (error instanceof ErrorApi && CODIGOS_CIERRAN_HOJA.has(error.codigo)) {
            setAvisoAccion(mensajeDeError(error, t.mensajes));
            setHojaAbierta(false);
          }
        },
      },
    );
  };

  // El rechazo del motivo va bajo el campo; los demás (sin conexión, INTERNO) se muestran en la hoja
  // para reintentar.
  const errorMotivo = cancelar.isError ? (erroresPorCampo(cancelar.error).motivo ?? null) : null;
  const errorEnHoja =
    hojaAbierta &&
    cancelar.isError &&
    !errorMotivo &&
    !(cancelar.error instanceof ErrorApi && CODIGOS_CIERRAN_HOJA.has(cancelar.error.codigo));

  const barra = () => {
    if (!activa) return null;
    if (iniciada) {
      // PENDIENTE iniciada: falta el anticipo; la API solo cierra una CONFIRMADA (RN-16).
      if (cita.estado !== 'CONFIRMADA') return null;
      return (
        <BarraInferior testID="barra-cerrar">
          <View style={estilos.botones}>
            <Boton
              etiqueta={t.completar}
              deshabilitado={ocupada}
              alPresionar={completar}
              testID="boton-completar"
            />
            <Boton
              etiqueta={t.marcarAusente}
              tipo="secundario"
              cargando={ausente.isPending}
              deshabilitado={ocupada}
              alPresionar={marcarAusente}
              testID="boton-ausente"
            />
          </View>
        </BarraInferior>
      );
    }
    if (!cita.puedeCancelar) return null;
    return (
      <BarraInferior
        testID="barra-futura"
        nota={
          cita.estado === 'CONFIRMADA' ? (
            <View style={estilos.politica}>
              <Icono nombre="reloj" color={colores.colorTextoSecundario} tamano={TAMANO_RELOJ} />
              <Text
                style={[
                  tipografia.ayuda,
                  estilos.textoPolitica,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {t.completarDesde(horaLocal(cita.iniciaEn, ZONA_AGENDA))}
              </Text>
            </View>
          ) : undefined
        }
      >
        <Boton
          etiqueta={t.cancelar}
          tipo="peligro"
          deshabilitado={ocupada}
          alPresionar={abrirHoja}
          testID="boton-cancelar"
        />
      </BarraInferior>
    );
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]} testID="detalle-cita">
      <ScrollView
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: margenes.top + espacios.espacio5 },
        ]}
      >
        <BotonAtras alPresionar={alVolver} />

        <Entrada indice={0}>
          <View style={estilos.cabecera}>
            <EtiquetaEstado
              texto={tEstados[cita.estado]}
              tono={tonoEstadoCita(cita.estado)}
              conPunto={false}
            />
            <Text
              accessibilityRole="header"
              style={[tipografia.tituloCita, { color: colores.colorTinta }]}
              testID="nombre-cliente"
            >
              {nombre}
            </Text>
            <Text
              style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}
              testID="cuando-cita"
            >
              {cuandoCita(cita)}
            </Text>
            {enCurso ? (
              <View
                style={[estilos.enCurso, { backgroundColor: colores.colorPrimario }]}
                testID="en-curso"
              >
                <View style={[estilos.punto, { backgroundColor: colores.colorSobrePrimario }]} />
                <Text style={[tipografia.ayudaFuerte, { color: colores.colorSobrePrimario }]}>
                  {t.enCurso(restante)}
                </Text>
              </View>
            ) : null}
          </View>
        </Entrada>

        {errorRefresco ? (
          <Aviso mensaje={mensajeDeError(errorRefresco, t.mensajes)} testID="error-refresco" />
        ) : null}
        {avisoAccion ? <Aviso mensaje={avisoAccion} testID="aviso-accion" /> : null}
        {cita.pendienteDeCierre ? (
          <Aviso tipo="espera" mensaje={t.sinCerrar} testID="aviso-sin-cerrar" />
        ) : null}
        {activa && iniciada && cita.estado === 'PENDIENTE' ? (
          <Aviso tipo="espera" mensaje={t.sinAnticipo} testID="aviso-sin-anticipo" />
        ) : null}

        <Entrada indice={1}>
          <View style={[estilos.contacto, { backgroundColor: colores.colorSuperficie }]}>
            <Text
              style={[
                tipografia.enlace,
                estilos.telefono,
                { color: telefono ? colores.colorTinta : colores.colorTextoSecundario },
              ]}
              testID="telefono-cliente"
            >
              {telefono ?? t.sinTelefono}
            </Text>
            {telefono ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.llamarA(nombre, telefono)}
                onPress={() => {
                  haptica.toque();
                  llamar();
                }}
                style={[estilos.llamar, { backgroundColor: colores.colorFondo }]}
                testID="boton-llamar"
              >
                <Icono nombre="telefono" color={colores.colorTinta} tamano={16} />
                <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                  {t.llamar}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </Entrada>
        {sinApp ? <Aviso tipo="informacion" mensaje={t.sinApp} testID="aviso-sin-app" /> : null}

        <Entrada indice={2}>
          <View style={[estilos.datos, { backgroundColor: colores.colorSuperficie }]}>
            <FilaDato etiqueta={t.servicio} valor={cita.servicio.nombre} />
            <FilaDato
              etiqueta={t.duracion}
              valor={textos.detalleBarberia.duracion(cita.duracionReserva)}
            />
            <FilaDato etiqueta={t.precio} valor={precio(cita.precioReserva)} />
            {anticipo ? <FilaDato etiqueta={t.anticipo} valor={precio(anticipo)} /> : null}
            {cita.pago ? (
              <FilaDato
                etiqueta={t.pagado}
                valor={t.pagadoValor(
                  textos.registrarPago.metodos[cita.pago.metodo],
                  precio(cita.pago.monto),
                )}
              />
            ) : null}
            {cita.pago?.motivoAjuste ? (
              <FilaDato etiqueta={t.motivoAjuste} valor={cita.pago.motivoAjuste} />
            ) : null}
            {cita.estado === 'CANCELADA' && cita.motivoCancelacion ? (
              <FilaDato etiqueta={t.motivoCancelacion} valor={cita.motivoCancelacion} />
            ) : null}
          </View>
        </Entrada>

        <Entrada indice={3}>
          <FichaEstilo notas={cita.notas} urlFoto={cita.urlFotoReferencia} />
        </Entrada>
      </ScrollView>

      {barra()}

      <HojaCancelarCitas
        visible={hojaAbierta}
        titulo={t.hoja.titulo}
        texto={t.hoja.texto(primerNombreCliente(cita.cliente.nombre))}
        pistaMotivo={t.hoja.pistaMotivo}
        ayudaMotivo={t.hoja.ayudaMotivo}
        confirmar={t.hoja.confirmar}
        mantener={t.hoja.mantener}
        enviando={cancelar.isPending}
        errorMotivo={errorMotivo}
        error={errorEnHoja ? mensajeDeError(cancelar.error, t.mensajes) : null}
        alConfirmar={confirmarCancelar}
        alCerrar={cerrarHoja}
      />
    </View>
  );
}

// Lugar de la ficha de estilo (77:1262, D-38). T5.6 la llena con GET /citas/:id/ficha-estilo
// (último servicio); por ahora muestra las notas y la foto de referencia de la cita (RES-14, RN-31:
// la URL es temporal y llega nula en un estado final).
function FichaEstilo({ notas, urlFoto }: { notas: string | null; urlFoto: string | null }) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  return (
    <View style={[estilos.ficha, { borderColor: colores.colorBorde }]} testID="ficha-estilo">
      <View style={estilos.tituloFicha}>
        <Icono nombre="tijera" color={colores.colorAcentoTexto} tamano={16} />
        <Text style={[tipografia.bloque, { color: colores.colorAcentoTexto }]}>
          {t.fichaEstilo}
        </Text>
      </View>
      <Text
        style={[
          estilos.notas,
          { color: notas ? colores.colorTinta : colores.colorTextoSecundario },
        ]}
        testID="notas-cita"
      >
        {notas ?? t.sinNotas}
      </Text>
      {urlFoto ? (
        <Image
          accessibilityLabel={t.fotoReferencia}
          accessible
          source={{ uri: urlFoto }}
          contentFit="cover"
          transition={reducir ? 0 : movimiento.duracionBase}
          style={[estilos.foto, { backgroundColor: colores.colorSuperficie }]}
          testID="foto-referencia"
        />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  marco: { flex: 1, gap: espacios.espacioOpcion, paddingHorizontal: espacios.espacio5 },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5 },
  esqueleto: { gap: espacios.espacioOpcion, paddingTop: espacios.espacio4 },
  contenido: {
    gap: espacios.espacioOpcion,
    paddingBottom: espacios.espacio5,
    paddingHorizontal: espacios.espacio5,
  },
  atras: {
    alignItems: 'center',
    borderRadius: TAMANO_ATRAS / 2,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    marginBottom: espacios.espacio2,
    marginLeft: -espacios.espacio2,
    width: TAMANO_ATRAS,
  },
  cabecera: { alignItems: 'flex-start', gap: espacios.espacioIcono },
  enCurso: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    flexDirection: 'row',
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacioIcono,
  },
  punto: { borderRadius: TAMANO_PUNTO / 2, height: TAMANO_PUNTO, width: TAMANO_PUNTO },
  contacto: {
    alignItems: 'center',
    borderRadius: radios.radioCita,
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingLeft: espacios.espacio4,
    paddingRight: espacios.espacio3,
    paddingVertical: espacios.espacioCompacto,
  },
  telefono: { flex: 1, fontVariant: ['tabular-nums'] },
  llamar: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    minHeight: TAMANO_ATRAS,
    paddingLeft: espacios.espacio3,
    paddingRight: espacios.espacioOpcion,
  },
  datos: {
    borderRadius: radios.radioCita,
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioCompacto,
  },
  ficha: {
    borderRadius: radios.radioCita,
    borderWidth: 1,
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioOpcion,
  },
  tituloFicha: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  notas: { ...tipografia.cuerpoMedio, lineHeight: 21 },
  foto: { borderRadius: radios.radioHora, height: ALTO_FOTO, width: '100%' },
  botones: { gap: espacios.espacioCompacto },
  politica: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: espacios.espacioIcono,
  },
  textoPolitica: { flexShrink: 1 },
});
