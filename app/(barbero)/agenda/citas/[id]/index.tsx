// Detalle de una cita del barbero (App 2.0: iniciada 77:1228, futura 77:1283 y hoja de cancelar
// 77:1330; T4.7; AGE-04, AGE-05, AGE-07, AGE-11, RN-14, RN-17, RN-19, D-41, D-26). GET /citas/:id
// (cliente con teléfono, servicio, duración, precio, notas, estado y urlFotoReferencia),
// PATCH /citas/:id/estado (AUSENTE) y PATCH /citas/:id/cancelar con motivo obligatorio. Completar
// abre Registrar pago. Antes del inicio solo se cancela; desde el inicio solo se completa o se marca
// ausente (D-41): lo decide la hora local y la API lo confirma con TRANSICION_INVALIDA.
// La ficha de estilo (GET /citas/:id/ficha-estilo; AGE-12, IA-06, D-38, D-43) se pide aparte: su
// carga o su error no bloquean el resto del detalle.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAhora } from '@/agenda/agenda';
import {
  anticipoPagado,
  useCambiarEstadoCita,
  useCancelarCitaPersonal,
  useCitaPersonal,
  useFichaEstilo,
} from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import type { CitaPersonal } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion, NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EtiquetaEstado } from '@/componentes/etiqueta-estado';
import { FichaEstilo } from '@/componentes/ficha-estilo';
import { tonoEstadoCita } from '@/componentes/fila-cita';
import { FilaDato } from '@/componentes/fila-dato';
import { MarcaClienteChip } from '@/componentes/marca-cliente';
import { HojaCambiarServicio } from '@/componentes/hoja-cambiar-servicio';
import { HojaCancelarCitas } from '@/componentes/hoja-cancelar-citas';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.citaBarbero;
const tEstados = textos.reserva.exito.estados;
const tReserva = textos.reserva.exito;
const HOY = '/agenda/hoy';

const TAMANO_ATRAS = 44;
const TAMANO_PUNTO = 8;
const TAMANO_RELOJ = 14;
const MILISEGUNDOS_MINUTO = 60_000;

// Tras estos rechazos la cita cambió en el servidor: la hoja se cierra y el aviso queda en la pantalla.
const CODIGOS_CIERRAN_HOJA = new Set(['TRANSICION_INVALIDA', 'NO_ENCONTRADO']);

function unico(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? '';
}

function primerNombreCliente(nombre: string | null): string | null {
  return (nombre ?? '').trim().split(/\s+/)[0] || null;
}

export function urlWhatsapp(telefono: string): string | null {
  const digitos = telefono.replace(/\D/g, '');
  return digitos.length > 0 ? `https://wa.me/${digitos}` : null;
}

// "Vie 27 nov · 10:30 a 11:15"
// Siempre en la zona de la barbería de la cita, nunca la del teléfono.
function cuandoCita(cita: CitaPersonal): string {
  const zona = cita.barberia.zonaHoraria;
  const partes = partesFecha(fechaLocal(new Date(cita.iniciaEn), zona));
  return t.cuando(
    tReserva.diaCorto(partes.diaSemana, partes.dia, partes.mesCorto),
    horaLocal(cita.iniciaEn, zona),
    horaLocal(cita.terminaEn, zona),
  );
}

export default function DetalleCitaBarbero() {
  const parametros = useLocalSearchParams<{ id: string; seccion?: string }>();
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const consulta = useCitaPersonal(unico(parametros.id));

  const volver = () => (router.canGoBack() ? router.back() : router.replace(HOY));

  if (consulta.data) {
    return (
      <Contenido
        cita={consulta.data}
        abrirFicha={parametros.seccion === 'ficha'}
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
              {t.noEncontradaTexto}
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
          alPresionar={() => void reintentarConRed(() => consulta.refetch())}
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
  abrirFicha: boolean;
}

function Contenido({ cita, alVolver, errorRefresco, abrirFicha }: PropiedadesContenido) {
  const router = useRouter();
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();
  const margenes = useSafeAreaInsets();
  const ahora = useAhora().getTime();
  const ausente = useCambiarEstadoCita();
  const cancelar = useCancelarCitaPersonal();
  const ficha = useFichaEstilo(cita.id);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const fichaEnfocada = useRef(false);
  const reducir = useReducedMotion();
  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [hojaServicioAbierta, setHojaServicioAbierta] = useState(false);
  const [confirmandoAusente, setConfirmandoAusente] = useState(false);
  const [avisoAccion, setAvisoAccion] = useState<string | null>(null);
  const [avisoApp, setAvisoApp] = useState<string | null>(null);

  const variables = { id: cita.id, barberiaId: cita.barberia.id };
  const nombre = cita.cliente.nombre?.trim() || t.cliente;
  const telefono = cita.cliente.telefono;
  const enlaceWhatsapp = telefono ? urlWhatsapp(telefono) : null;
  const activa = cita.estado === 'PENDIENTE' || cita.estado === 'CONFIRMADA';
  const iniciada = Date.parse(cita.iniciaEn) <= ahora;
  const restante = Math.ceil((Date.parse(cita.terminaEn) - ahora) / MILISEGUNDOS_MINUTO);
  const enCurso = activa && iniciada && restante > 0;
  // D-105: el personal cambia el servicio solo mientras ahora < terminaEn; después, Completar y Ausente.
  const puedeCambiarServicio = cita.estado === 'CONFIRMADA' && restante > 0;
  const anticipo = anticipoPagado(cita);
  const precio = textos.detalleBarberia.precio;
  const ocupada = ausente.isPending || cancelar.isPending;

  const llamar = () => {
    if (!telefono) return;
    setAvisoApp(null);
    Linking.openURL(`tel:${telefono.replace(/[^\d+]/g, '')}`).catch(() => setAvisoApp(t.sinApp));
  };

  const abrirWhatsapp = () => {
    if (!enlaceWhatsapp) return;
    setAvisoApp(null);
    Linking.openURL(enlaceWhatsapp).catch(() => setAvisoApp(t.sinWhatsapp));
  };

  const completar = () =>
    router.push({ pathname: '/(barbero)/agenda/citas/[id]/pago', params: { id: cita.id } });

  // D-105: Ausente no se puede deshacer, así que primero se confirma.
  const pedirAusente = () => {
    setAvisoAccion(null);
    setConfirmandoAusente(true);
  };

  const marcarAusente = () => {
    if (enviando.current || !confirmandoAusente) return;
    enviando.current = true;
    setAvisoAccion(null);
    ausente.mutate(
      { ...variables, entrada: { estado: 'AUSENTE' } },
      {
        onSuccess: () => {
          enviando.current = false;
          haptica.exito();
          setConfirmandoAusente(false);
          avisoBreve.mostrar(textos.agenda.avisosBreves.citaAusente);
        },
        onError: (error) => {
          enviando.current = false;
          haptica.error();
          setConfirmandoAusente(false);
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
          avisoBreve.mostrar(textos.agenda.avisosBreves.citaCancelada);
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
    const mostrarCompletar = cita.estado === 'CONFIRMADA';
    const mostrarAusente = iniciada && cita.estado === 'CONFIRMADA';
    const mostrarCancelar = !iniciada && cita.puedeCancelar;
    if (!mostrarCompletar && !mostrarAusente && !mostrarCancelar) return null;

    return (
      <BarraInferior
        testID={iniciada ? 'barra-cerrar' : 'barra-futura'}
        nota={
          !enLinea ? (
            <NotaSinConexion />
          ) : mostrarCompletar && !iniciada ? (
            <View style={estilos.politica}>
              <Icono nombre="reloj" color={colores.colorTextoSecundario} tamano={TAMANO_RELOJ} />
              <Text
                style={[
                  tipografia.ayuda,
                  estilos.textoPolitica,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {t.completarDesde(horaLocal(cita.iniciaEn, cita.barberia.zonaHoraria))}
              </Text>
            </View>
          ) : undefined
        }
      >
        <View style={estilos.botones}>
          {mostrarCompletar ? (
            <Boton
              etiqueta={t.completar}
              deshabilitado={!enLinea || ocupada || !iniciada}
              alPresionar={completar}
              testID="boton-completar"
            />
          ) : null}
          {mostrarAusente || mostrarCancelar ? (
            <View style={estilos.accionesSecundarias}>
              {mostrarAusente ? (
                <Boton
                  etiqueta={t.marcarAusente}
                  tipo="texto"
                  cargando={ausente.isPending}
                  deshabilitado={!enLinea || ocupada}
                  alPresionar={pedirAusente}
                  testID="boton-ausente"
                />
              ) : null}
              {mostrarCancelar ? (
                <Boton
                  etiqueta={t.cancelar}
                  tipo="texto"
                  deshabilitado={!enLinea || ocupada}
                  alPresionar={abrirHoja}
                  testID="boton-cancelar"
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </BarraInferior>
    );
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]} testID="detalle-cita">
      <ScrollView
        ref={scroll}
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: margenes.top + espacios.espacio5 },
        ]}
      >
        <BotonAtras alPresionar={alVolver} />

        <Entrada indice={0}>
          <View style={estilos.cabecera}>
            <View style={estilos.filaEtiquetas}>
              <EtiquetaEstado
                texto={tEstados[cita.estado]}
                tono={tonoEstadoCita(cita.estado)}
                conPunto={false}
              />
              {cita.marcaCliente ? (
                <MarcaClienteChip marca={cita.marcaCliente} testID="marca-cliente-detalle" />
              ) : null}
            </View>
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

        <BandaSinConexion zona={cita.barberia.zonaHoraria} />
        {errorRefresco && enLinea ? (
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
              <View style={estilos.accionesContacto}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.llamarA(nombre, telefono)}
                  onPress={() => {
                    haptica.toque();
                    llamar();
                  }}
                  style={[estilos.accionContacto, { backgroundColor: colores.colorFondo }]}
                  testID="boton-llamar"
                >
                  <Icono nombre="telefono" color={colores.colorTinta} tamano={16} />
                  <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                    {t.llamar}
                  </Text>
                </Pressable>
                {enlaceWhatsapp ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.whatsappA(nombre, telefono)}
                    onPress={() => {
                      haptica.toque();
                      abrirWhatsapp();
                    }}
                    style={[estilos.accionContacto, { backgroundColor: colores.colorFondo }]}
                    testID="boton-whatsapp"
                  >
                    <Icono nombre="mensaje" color={colores.colorExito} tamano={16} />
                    <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                      {t.whatsapp}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        </Entrada>
        {avisoApp ? <Aviso tipo="informacion" mensaje={avisoApp} testID="aviso-sin-app" /> : null}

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
            {puedeCambiarServicio ? (
              <Boton
                etiqueta={t.cambiarServicio}
                tipo="texto"
                deshabilitado={!enLinea || ocupada}
                alPresionar={() => setHojaServicioAbierta(true)}
                testID="boton-cambiar-servicio"
              />
            ) : null}
          </View>
        </Entrada>

        <View
          onLayout={({ nativeEvent }) => {
            if (abrirFicha && !fichaEnfocada.current) {
              fichaEnfocada.current = true;
              scroll.current?.scrollTo({ y: nativeEvent.layout.y, animated: !reducir });
            }
          }}
        >
          <Entrada indice={3}>
            <FichaEstilo
              ficha={ficha.data}
              zona={cita.barberia.zonaHoraria}
              error={ficha.isError ? t.errorFicha : null}
              reintentando={ficha.isFetching}
              alReintentar={() => void ficha.refetch()}
            />
          </Entrada>
        </View>
      </ScrollView>

      {barra()}

      <HojaCambiarServicio
        visible={hojaServicioAbierta}
        citaId={cita.id}
        barberiaId={cita.barberia.id}
        barberoId={cita.barbero.id}
        servicioActualId={cita.servicio.id}
        anticipoPagado={anticipo}
        alCambiar={() => avisoBreve.mostrar(textos.agenda.avisosBreves.servicioCambiado)}
        alCerrar={() => setHojaServicioAbierta(false)}
      />

      <HojaInferior
        visible={confirmandoAusente}
        alCerrar={() => {
          if (!ausente.isPending) setConfirmandoAusente(false);
        }}
        etiquetaCerrar={t.hojaAusente.cancelar}
        testID="hoja-confirmar-ausente"
      >
        <View style={estilos.hojaAusente}>
          <TituloDestacado
            tramos={[t.hojaAusente.titulo[0], { texto: t.hojaAusente.titulo[1] }]}
            estilo={tipografia.tituloHoja}
          />
          <Text
            style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
            testID="texto-confirmar-ausente"
          >
            {t.hojaAusente.texto(nombre)}
          </Text>
          <Boton
            etiqueta={t.hojaAusente.confirmar}
            cargando={ausente.isPending}
            alPresionar={marcarAusente}
            testID="boton-confirmar-ausente"
          />
          <Boton
            etiqueta={t.hojaAusente.cancelar}
            tipo="secundario"
            deshabilitado={ausente.isPending}
            alPresionar={() => setConfirmandoAusente(false)}
            testID="boton-cancelar-ausente"
          />
        </View>
      </HojaInferior>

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
  filaEtiquetas: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio2,
  },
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
    borderRadius: radios.radioCita,
    gap: espacios.espacioCompacto,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  telefono: { fontVariant: ['tabular-nums'] },
  accionesContacto: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
  accionContacto: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    minHeight: TAMANO_ATRAS,
    paddingHorizontal: espacios.espacio3,
  },
  datos: {
    borderRadius: radios.radioCita,
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioCompacto,
  },
  botones: { gap: espacios.espacio1 },
  hojaAusente: { gap: espacios.espacio4 },
  accionesSecundarias: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio3,
    justifyContent: 'center',
  },
  politica: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: espacios.espacioIcono,
  },
  textoPolitica: { flexShrink: 1 },
});
