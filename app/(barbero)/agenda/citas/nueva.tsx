// Registrar cita del barbero (Hueco 4: se reutiliza el diseño Registrar cita 23:1981; T9.9; RES-16,
// ADM-09, D-66, D-67, RN-PNL-C, D-26). Pasos: servicio, fecha y hora, cliente y notas. El barbero
// es siempre el propio (activa.barberoId). Los horarios salen de GET /disponibilidad y las fechas y
// horas se ven y se envían en la zona horaria de la barbería, nunca en la del teléfono. Cliente: se
// escribe el teléfono y GET /clientes dice si ya es cliente de la barbería ("Usar <nombre>"); si no,
// se pide el nombre. POST /barberias/:id/citas lleva una claveIdempotencia por intento que se
// reutiliza en los reintentos del mismo envío y se renueva al cambiar los datos (D2).
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { esFechaValida } from '@/agenda/agenda';
import { EncabezadoAgenda } from '@/agenda/encabezado';
import {
  claveBarberia,
  useBarberia,
  useBarberosBarberia,
  useServiciosBarberia,
} from '@/api/barberias';
import { useEnLinea } from '@/api/conexion';
import {
  type DiaDisponible,
  type EntradaRegistrarCita,
  esquemaNombre,
  esquemaRegistrarCita,
  MAXIMO_DIAS_DISPONIBILIDAD,
  MAXIMO_NOTAS_CITA,
  NOMBRE_MAXIMO,
} from '@/api/contrato';
import { listarDiasDisponibles, useDisponibilidad } from '@/api/disponibilidad';
import {
  type ClaveIntento,
  claveDelIntento,
  telefonoEcuador,
  useClientePorTelefono,
  useRegistrarCita,
} from '@/api/registrar-cita';
import { Aviso } from '@/componentes/aviso';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { Chip } from '@/componentes/chip';
import { ChipHora } from '@/componentes/chip-hora';
import { DiaCalendario } from '@/componentes/dia-calendario';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { OpcionTarjeta } from '@/componentes/opcion-tarjeta';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { rangoTramoCalendario } from '@/reserva/reglas-reserva';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { filtrarNombre } from '@/utilidades/campos-acceso';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';
import { generarUuid } from '@/utilidades/uuid';

const t = textos.registrarCita;
const tDetalle = textos.detalleBarberia;
const COLUMNAS_HORAS = 4;
const ALTO_ESQUELETO_HORA = 48;

export default function RegistrarCita() {
  const { activa } = useSesion();
  // El layout ya exige una membresía BARBERO elegida (AUT-09).
  if (!activa?.barberoId) return <PantallaCarga />;
  return <Formulario barberiaId={activa.barberia.id} barberoId={activa.barberoId} />;
}

interface ErroresFormulario {
  telefono?: string;
  nombre?: string;
  notas?: string;
  general?: string;
}

interface ClienteVinculado {
  id: string;
  nombre: string;
  telefono: string;
}

function Formulario({ barberiaId, barberoId }: { barberiaId: string; barberoId: string }) {
  const router = useRouter();
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();
  const margenes = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{ fecha?: string }>();
  const barberia = useBarberia(barberiaId);
  const catalogo = useServiciosBarberia(barberiaId);
  const barberos = useBarberosBarberia(barberiaId);
  const registrar = useRegistrarCita(barberiaId);

  const fechaInicial = esFechaValida(parametros.fecha) ? parametros.fecha : null;
  const [servicioId, setServicioId] = useState<string | null>(null);
  const [fechaManual, setFechaManual] = useState<string | null>(null);
  const [iniciaEn, setIniciaEn] = useState<string | null>(null);
  const [telefono, setTelefono] = useState('');
  const [nombre, setNombre] = useState('');
  const [notas, setNotas] = useState('');
  const [vinculado, setVinculado] = useState<ClienteVinculado | null>(null);
  const [errores, setErrores] = useState<ErroresFormulario>({});
  // Clave del intento actual y freno síncrono contra el doble toque.
  const intento = useRef<ClaveIntento | null>(null);
  const enviando = useRef(false);

  // Sin zonaHoraria no se muestra ninguna hora: la pantalla queda en carga o en error (sin zona supuesta).
  const zona = barberia.data?.zonaHoraria;
  const diasMaxAnticipacion =
    barberia.data?.reglas?.diasMaxAnticipacion ?? MAXIMO_DIAS_DISPONIBILIDAD - 1;
  // Solo los servicios que ofrece el propio barbero (BUS-07): así no se llega a SERVICIO_NO_OFRECIDO.
  const propios = barberos.data?.find((b) => b.id === barberoId)?.servicios;
  const servicios = {
    data:
      catalogo.data && propios ? catalogo.data.filter((s) => propios.includes(s.id)) : undefined,
    isError: catalogo.isError || barberos.isError,
    error: catalogo.error ?? barberos.error,
    refetch: () => Promise.all([catalogo.refetch(), barberos.refetch()]),
  };
  const servicio = servicios.data?.find((s) => s.id === servicioId);
  const telefonoNormalizado = telefonoEcuador(telefono);
  const cliente = useClientePorTelefono(barberiaId, telefonoNormalizado);
  const clienteVinculado =
    vinculado && vinculado.telefono === telefonoNormalizado ? vinculado : null;
  const sinCoincidencia =
    telefonoNormalizado !== null && cliente.isSuccess && cliente.data === null;

  const guardar = () => {
    if (enviando.current || !servicio || !iniciaEn) return;
    const nuevos: ErroresFormulario = {};
    let nombreClienteValidado: string | undefined;
    if (!clienteVinculado) {
      if (telefonoNormalizado === null) nuevos.telefono = t.telefonoInvalido;
      else if (!cliente.isSuccess) nuevos.telefono = t.esperaCliente;
      else {
        const validado = esquemaNombre.safeParse(nombre);
        if (!validado.success) {
          nuevos.nombre = validado.error.issues[0]?.message ?? t.nombreInvalido;
        } else {
          nombreClienteValidado = validado.data;
        }
      }
    }
    if (notas.trim().length > MAXIMO_NOTAS_CITA) nuevos.notas = t.notasLargas;
    if (Object.keys(nuevos).length > 0) {
      haptica.error();
      setErrores(nuevos);
      return;
    }
    const base = {
      servicioId: servicio.id,
      barberoId,
      iniciaEn,
      ...(notas.trim() ? { notas: notas.trim() } : {}),
      ...(clienteVinculado
        ? { clienteId: clienteVinculado.id }
        : {
            nombreCliente: nombreClienteValidado ?? nombre.trim(),
            telefonoCliente: telefonoNormalizado ?? telefono,
          }),
    };
    const nueva = claveDelIntento(intento.current, base, generarUuid);
    const entrada: EntradaRegistrarCita = { ...base, claveIdempotencia: nueva.clave };
    // La app solo adelanta lo evidente; el backend decide (DATOS_INVALIDOS).
    const validacion = esquemaRegistrarCita.safeParse(entrada);
    if (!validacion.success) {
      const desdeEsquema: ErroresFormulario = {};
      for (const problema of validacion.error.issues) {
        const campo = String(problema.path[0] ?? '');
        if (campo === 'telefonoCliente') desdeEsquema.telefono = t.telefonoInvalido;
        else if (campo === 'nombreCliente')
          desdeEsquema.nombre = problema.message || t.nombreInvalido;
        else if (campo === 'notas') desdeEsquema.notas = t.notasLargas;
        else desdeEsquema.general = t.mensajes.DATOS_INVALIDOS;
      }
      haptica.error();
      setErrores(desdeEsquema);
      return;
    }
    setErrores({});
    intento.current = nueva;
    enviando.current = true;
    registrar.mutate(entrada, {
      onSuccess: () => {
        haptica.exito();
        avisoBreve.mostrar(textos.agenda.avisosBreves.citaGuardada);
        const fecha = zona ? fechaLocal(new Date(iniciaEn), zona) : undefined;
        router.replace({ pathname: '/agenda/hoy', params: fecha ? { fecha } : {} });
      },
      onError: () => haptica.error(),
      onSettled: () => {
        enviando.current = false;
      },
    });
  };

  const errorTelefono =
    errores.telefono ??
    (telefono.trim() !== '' && telefonoNormalizado === null ? t.telefonoInvalido : undefined);
  const puedeGuardar = servicio !== undefined && iniciaEn !== null;

  const cargar = () => {
    if (barberia.isError || servicios.isError) {
      return (
        <View style={estilos.seccion} testID="error-registrar">
          <Aviso mensaje={mensajeDeError(barberia.error ?? servicios.error)} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            alPresionar={() => {
              void barberia.refetch();
              void servicios.refetch();
            }}
            testID="boton-reintentar"
          />
        </View>
      );
    }
    if (!zona || !servicios.data) {
      return (
        <View
          accessibilityLabel={t.cargandoServicios}
          accessibilityRole="progressbar"
          style={estilos.seccion}
          testID="esqueleto-registrar"
        >
          <Esqueleto alto={72} radio={radios.radioOpcion} />
          <Esqueleto alto={72} radio={radios.radioOpcion} />
        </View>
      );
    }
    return (
      <>
        <Seccion titulo={t.servicio}>
          {servicios.data.length === 0 ? (
            <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
              {t.sinServicios}
            </Text>
          ) : (
            servicios.data.map((s, indice) => (
              <Entrada key={s.id} indice={Math.min(indice, 5)}>
                <OpcionTarjeta
                  titulo={s.nombre}
                  detalle={tDetalle.duracion(s.duracionMinutos)}
                  valor={tDetalle.precio(s.precio)}
                  seleccionada={s.id === servicioId}
                  alPresionar={() => {
                    setServicioId(s.id);
                    setFechaManual(null);
                    setIniciaEn(null);
                  }}
                  testID={`opcion-servicio-${s.id}`}
                />
              </Entrada>
            ))
          )}
        </Seccion>
        {servicio ? (
          <FechaHora
            barberiaId={barberiaId}
            barberoId={barberoId}
            servicioId={servicio.id}
            zona={zona}
            diasMaxAnticipacion={diasMaxAnticipacion}
            fechaInicial={fechaInicial}
            fechaManual={fechaManual}
            alElegirFecha={(fecha) => {
              setFechaManual(fecha);
              setIniciaEn(null);
            }}
            iniciaEn={iniciaEn}
            alElegirHora={setIniciaEn}
          />
        ) : null}
        {servicio && iniciaEn ? (
          <Entrada>
            <View style={estilos.seccion}>
              <Seccion titulo={t.cliente}>
                <CampoTexto
                  etiqueta={t.telefono}
                  placeholder={t.placeholderTelefono}
                  ayuda={t.ayudaTelefono}
                  keyboardType="phone-pad"
                  maxLength={16}
                  value={telefono}
                  onChangeText={(texto) => {
                    setTelefono(texto);
                    setErrores((previos) => ({ ...previos, telefono: undefined }));
                  }}
                  error={errorTelefono}
                  testID="campo-telefono"
                />
                {telefonoNormalizado !== null && cliente.isPending ? (
                  <Text
                    style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                    testID="buscando-cliente"
                  >
                    {t.buscando}
                  </Text>
                ) : null}
                {cliente.isError ? (
                  <Aviso mensaje={mensajeDeError(cliente.error)} testID="error-cliente" />
                ) : null}
                {cliente.data && !clienteVinculado ? (
                  <View style={estilos.fila}>
                    <Chip
                      etiqueta={t.usarCliente(cliente.data.nombre)}
                      seleccionado={false}
                      alPresionar={() =>
                        setVinculado({
                          id: (cliente.data as { id: string }).id,
                          nombre: (cliente.data as { nombre: string }).nombre,
                          telefono: telefonoNormalizado as string,
                        })
                      }
                      testID="chip-usar-cliente"
                    />
                  </View>
                ) : null}
                {clienteVinculado ? (
                  <View style={estilos.fila}>
                    <Text
                      style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}
                      testID="cliente-vinculado"
                    >
                      {t.clienteElegido(clienteVinculado.nombre)}
                    </Text>
                    <Boton
                      etiqueta={t.quitarCliente}
                      tipo="texto"
                      alPresionar={() => setVinculado(null)}
                      testID="boton-quitar-cliente"
                    />
                  </View>
                ) : null}
                {sinCoincidencia ? (
                  <CampoTexto
                    etiqueta={t.nombre}
                    placeholder={t.placeholderNombre}
                    autoCapitalize="words"
                    maxLength={NOMBRE_MAXIMO}
                    value={nombre}
                    onChangeText={(texto) => {
                      setNombre(filtrarNombre(texto));
                      setErrores((previos) => ({ ...previos, nombre: undefined }));
                    }}
                    error={errores.nombre}
                    testID="campo-nombre"
                  />
                ) : null}
              </Seccion>
              <CampoTexto
                etiqueta={t.notas}
                placeholder={t.placeholderNotas}
                value={notas}
                onChangeText={(texto) => {
                  setNotas(texto);
                  setErrores((previos) => ({ ...previos, notas: undefined }));
                }}
                error={errores.notas}
                testID="campo-notas"
              />
              {errores.general ? <Aviso mensaje={errores.general} testID="error-general" /> : null}
              {registrar.isError ? (
                <Aviso
                  mensaje={mensajeDeError(registrar.error, t.mensajes)}
                  testID="error-registro"
                />
              ) : null}
            </View>
          </Entrada>
        ) : null}
      </>
    );
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        testID="pantalla-registrar-cita"
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: margenes.top + espacios.espacio5 },
        ]}
      >
        <EncabezadoAgenda titulo={t.titulo} />
        <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
          {t.subtitulo}
        </Text>
        {cargar()}
      </ScrollView>
      <BarraInferior
        etiqueta={servicio?.nombre}
        valor={servicio ? tDetalle.precio(servicio.precio) : undefined}
        nota={!enLinea ? <NotaSinConexion /> : undefined}
      >
        <Boton
          etiqueta={t.guardar}
          deshabilitado={!enLinea || !puedeGuardar}
          cargando={registrar.isPending}
          alPresionar={guardar}
          testID="boton-guardar-cita"
        />
      </BarraInferior>
    </KeyboardAvoidingView>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  const { colores } = useTema();
  return (
    <View style={estilos.seccion}>
      <Text accessibilityRole="header" style={[tipografia.etiqueta, { color: colores.colorTinta }]}>
        {titulo}
      </Text>
      {children}
    </View>
  );
}

interface PropiedadesFechaHora {
  barberiaId: string;
  barberoId: string;
  servicioId: string;
  zona: string;
  diasMaxAnticipacion: number;
  fechaInicial: string | null;
  fechaManual: string | null;
  alElegirFecha: (fecha: string) => void;
  iniciaEn: string | null;
  alElegirHora: (iniciaEn: string | null) => void;
}

// Busca días disponibles con GET /disponibilidad/dias dentro de `diasMaxAnticipacion` por tramos de
// hasta MAXIMO_DIAS_DISPONIBILIDAD, deteniéndose en el primer tramo con disponibilidad o al agotar
// el límite (sin bucles de peticiones).
async function buscarDiasEnAnticipacion(
  barberiaId: string,
  servicioId: string,
  barberoId: string,
  hoy: string,
  diasMaxAnticipacion: number,
): Promise<DiaDisponible[]> {
  const { totalTramos } = rangoTramoCalendario(hoy, diasMaxAnticipacion, 0);
  const acumulados: DiaDisponible[] = [];
  for (let tramo = 0; tramo < totalTramos; tramo += 1) {
    const rango = rangoTramoCalendario(hoy, diasMaxAnticipacion, tramo);
    const parcial = await listarDiasDisponibles(barberiaId, {
      servicioId,
      barberoId,
      desde: rango.desde,
      hasta: rango.hasta,
    });
    acumulados.push(...parcial);
    if (parcial.some((dia) => dia.disponible)) break;
  }
  return acumulados;
}

// Días y horas libres del propio barbero (GET /disponibilidad con su barberoId), en la zona de la
// barbería. Al abrir selecciona automáticamente el próximo día con horarios disponibles.
function FechaHora({
  barberiaId,
  barberoId,
  servicioId,
  zona,
  diasMaxAnticipacion,
  fechaInicial,
  fechaManual,
  alElegirFecha,
  iniciaEn,
  alElegirHora,
}: PropiedadesFechaHora) {
  const { colores } = useTema();
  const [desde] = useState(() => fechaLocal(new Date(), zona));
  const dias = useQuery({
    queryKey: [
      ...claveBarberia(barberiaId),
      'disponibilidad',
      'dias-anticipacion',
      servicioId,
      barberoId,
      desde,
      diasMaxAnticipacion,
    ],
    queryFn: () =>
      buscarDiasEnAnticipacion(barberiaId, servicioId, barberoId, desde, diasMaxAnticipacion),
  });

  const listaDias = dias.data;
  const hayDisponibles = listaDias ? listaDias.some((dia) => dia.disponible) : false;
  const inicialDisponible =
    fechaInicial && listaDias?.some((dia) => dia.fecha === fechaInicial && dia.disponible)
      ? fechaInicial
      : null;
  const proximoDisponible = listaDias?.find((dia) => dia.disponible)?.fecha ?? null;
  const fecha = fechaManual ?? inicialDisponible ?? proximoDisponible;
  const diaSeleccionado = listaDias?.find((dia) => dia.fecha === fecha) ?? null;
  const consultarHoras = fecha !== null && (diaSeleccionado === null || diaSeleccionado.disponible);
  const horarios = useDisponibilidad(
    barberiaId,
    consultarHoras ? { servicioId, barberoId, fecha } : null,
  );
  const libres = horarios.data?.horarios;

  // Una hora elegida que la disponibilidad recargada ya no trae se suelta.
  useEffect(() => {
    if (iniciaEn && libres && !libres.some((h) => h.iniciaEn === iniciaEn)) alElegirHora(null);
  }, [iniciaEn, libres, alElegirHora]);

  if (dias.isError) {
    return (
      <View style={estilos.seccion} testID="error-dias">
        <Aviso mensaje={mensajeDeError(dias.error)} />
        <Boton
          etiqueta={t.reintentar}
          tipo="secundario"
          cargando={dias.isFetching}
          alPresionar={() => void dias.refetch()}
        />
      </View>
    );
  }
  if (!listaDias) {
    return (
      <View
        accessibilityLabel={t.cargandoHorarios}
        accessibilityRole="progressbar"
        style={estilos.seccion}
        testID="esqueleto-fecha-hora"
      >
        <Esqueleto alto={ALTO_ESQUELETO_HORA} radio={radios.radioHora} />
      </View>
    );
  }
  if (!hayDisponibles && fechaManual === null) {
    return (
      <Entrada>
        <View style={estilos.seccion} testID="sin-dias-disponibles">
          <Aviso tipo="informacion" mensaje={t.sinDiasDisponibles} />
        </View>
      </Entrada>
    );
  }

  return (
    <Entrada>
      <View style={estilos.seccion}>
        <Seccion titulo={t.fecha}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={estilos.dias}
            testID="calendario"
          >
            {listaDias.map((dia) => {
              const partes = partesFecha(dia.fecha);
              return (
                <DiaCalendario
                  key={dia.fecha}
                  diaSemana={partes.diaSemana}
                  dia={partes.dia}
                  etiqueta={
                    dia.disponible ? partes.completa : `${partes.completa}, ${t.sinHorarios}`
                  }
                  disponible={dia.disponible}
                  seleccionado={dia.fecha === fecha}
                  alPresionar={() => alElegirFecha(dia.fecha)}
                  testID={`dia-${dia.fecha}`}
                />
              );
            })}
          </ScrollView>
        </Seccion>
        <Seccion titulo={t.hora}>
          {!consultarHoras ? (
            <Text
              style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
              testID="sin-horarios"
            >
              {t.sinHorarios}
            </Text>
          ) : horarios.isError ? (
            <View style={estilos.seccion} testID="error-horarios">
              <Aviso mensaje={mensajeDeError(horarios.error)} />
              <Boton
                etiqueta={t.reintentar}
                tipo="secundario"
                cargando={horarios.isFetching}
                alPresionar={() => void horarios.refetch()}
              />
            </View>
          ) : !libres ? (
            <Esqueleto alto={ALTO_ESQUELETO_HORA} radio={radios.radioHora} />
          ) : libres.length === 0 ? (
            <Text
              style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
              testID="sin-horarios"
            >
              {t.sinHorarios}
            </Text>
          ) : (
            <View style={estilos.horas} testID="horarios">
              {libres.map(({ iniciaEn: inicio }) => (
                <View key={inicio} style={estilos.celdaHora}>
                  <ChipHora
                    hora={horaLocal(inicio, zona)}
                    estado={inicio === iniciaEn ? 'seleccionada' : 'libre'}
                    alPresionar={() => alElegirHora(inicio)}
                    testID={`hora-${inicio}`}
                  />
                </View>
              ))}
            </View>
          )}
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
            {t.zona(zona)}
          </Text>
        </Seccion>
      </View>
    </Entrada>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: {
    flexGrow: 1,
    gap: espacios.espacio5,
    paddingBottom: espacios.espacio5,
    paddingHorizontal: espacios.espacio5,
  },
  seccion: { gap: espacios.espacioCompacto },
  fila: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
  dias: { gap: espacios.espacioIcono },
  horas: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
  celdaHora: { width: `${100 / COLUMNAS_HORAS - 2}%` },
});
