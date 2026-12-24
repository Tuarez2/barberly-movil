// Vista compartida de «Tu corte ideal» para el asesor de la app y desde barbería (D-128; IA-04,
// IA-05, IA-10, D-48 a D-50, RN-27, RN-IA-B).
// - Encabezado con volver, título y «Guardar» de la opción abierta; rasgos en etiquetas.
// - Lista vertical con exactamente una opción abierta (empieza la primera, «Mejor opción»). El orden
//   no cambia; al abrir otra, la anterior se compacta y la pantalla se desplaza hasta la nueva.
// - Un solo botón principal fijo, el de la opción abierta.
// - D-102: al llegar, la app pide sola la simulación de la primera opción (una vez por consultaId, con
//   la foto en memoria); si el cliente sale antes de que termine, se cancela y se descarta.
// - D-103: la foto y las simulaciones viven solo en memoria mientras el cliente siga en el flujo del
//   asesor (ir a «Dónde hacértelo» o a reservar y volver no las pierde). Salir con simulaciones sin
//   guardar pregunta antes (T10.213).
import { useFocusEffect } from 'expo-router';
import { type ComponentRef, Fragment, useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type RasgosConsultaEstilo, useGenerarPruebatelo } from '@/api/asesor';
import { ErrorApi } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import { descartarFlujoAsesor, vigilarSegundoPlano } from '@/asesor/flujo-asesor';
import { fotoDeCorte, useFotosAsesor } from '@/asesor/foto-asesor';
import { guardarSimulacionEnGaleria } from '@/asesor/guardar-galeria';
import { recordarSimulacionDisponible } from '@/asesor/bandera-simulacion';
import { textoLimites, textoRestantes, useLimitesIa } from '@/asesor/limites';
import { proponerNotaAsesor } from '@/asesor/notas-asesor';
import { type FalloPrueba, falloPruebateloDe, renovacionDe } from '@/asesor/pruebatelo';
import { reclamarSimulacionAutomatica } from '@/asesor/simulacion-automatica';
import {
  guardarRestantes,
  guardarSimulacion,
  marcarSimulacionGuardada,
  type SimulacionGuardada,
  simulacionesSinGuardar,
  useRestantesAsesor,
  useSimulacionesAsesor,
} from '@/asesor/simulaciones-asesor';
import { type ElementoRecomendacion, TarjetaOpcion } from '@/asesor/tarjeta-opcion';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

export type { ElementoRecomendacion } from '@/asesor/tarjeta-opcion';

const t = textos.asesor;
const TAMANO_TACTIL = 48;

export type SimulacionPruebatelo = Pick<SimulacionGuardada, 'dataUri' | 'base64' | 'tipoMime'>;

interface PropiedadesPantallaRecomendaciones {
  ambitoFoto: string;
  // D-102: identifica el análisis (una simulación automática por consultaId) y trae las
  // simulaciones que le quedan al cliente este mes y cuándo se renuevan.
  consultaId: string;
  pruebasRestantes: number;
  renuevaEn: string | null;
  rasgos: RasgosConsultaEstilo | null;
  elementos: ElementoRecomendacion[];
  pruebateloDisponible: boolean;
  alVolver: () => void;
  etiquetaAccionPrincipal: (elemento: ElementoRecomendacion) => string;
  alAccionPrincipal: (
    elemento: ElementoRecomendacion,
    simulacion: SimulacionPruebatelo | null,
  ) => void;
  testIDPantalla: string;
  testIDSinResultado: string;
  testIDAccionPrincipal: string;
}

// D-128: el «atrás» de Android pregunta solo si hay algo que perder; si no, sigue su camino.
function useAtrasConSimulaciones(consultaId: string, preguntar: () => void): void {
  useFocusEffect(
    useCallback(() => {
      const suscripcion = BackHandler.addEventListener('hardwareBackPress', () => {
        if (simulacionesSinGuardar(consultaId).length === 0) return false;
        preguntar();
        return true;
      });
      return () => suscripcion.remove();
    }, [consultaId, preguntar]),
  );
}

export function PantallaRecomendaciones({
  ambitoFoto,
  consultaId,
  pruebasRestantes,
  renuevaEn,
  rasgos,
  elementos,
  pruebateloDisponible,
  alVolver,
  etiquetaAccionPrincipal,
  alAccionPrincipal,
  testIDPantalla,
  testIDSinResultado,
  testIDAccionPrincipal,
}: PropiedadesPantallaRecomendaciones) {
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();
  const margenes = useSafeAreaInsets();
  const reducirMovimiento = useReducedMotion();
  const limites = useLimitesIa();
  const listaRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // Posición de cada tarjeta en la lista y la que hay que mostrar cuando termine de crecer.
  const posiciones = useRef<Record<string, number>>({});
  const porMostrar = useRef<string | null>(null);

  const [indiceAbierto, setIndiceAbierto] = useState(0);
  // T10.81: en memoria fuera del componente, para que sobrevivan a ir a «Dónde hacértelo» y volver.
  const simuladas = useSimulacionesAsesor(consultaId);
  const restantes = useRestantesAsesor(consultaId);
  // Cada opción guarda su propio fallo.
  const [fallos, setFallos] = useState<Record<string, FalloPrueba>>({});
  const [apagado, setApagado] = useState(false);
  const [fotosFallidas, setFotosFallidas] = useState<Record<string, boolean>>({});
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState<{ clave: string; mensaje: string } | null>(null);
  const [preguntarSalida, setPreguntarSalida] = useState(false);
  const [errorSalida, setErrorSalida] = useState<string | null>(null);
  const guardandoRef = useRef(false);
  // D-102: al salir de la pantalla, la época sube y se aborta la petición en curso; lo que llegue de
  // una época anterior se ignora (no se muestra y no queda foto).
  const epoca = useRef(0);
  const controlador = useRef<AbortController | null>(null);

  const fotos = useFotosAsesor(ambitoFoto);
  const pruebatelo = useGenerarPruebatelo(ambitoFoto);

  // RN-27, RN-IA-B: al salir del asesor (la pantalla se desmonta) se cancela la petición en curso y se
  // descarta todo lo que el flujo guarda en memoria: la foto del rostro, las simulaciones, la elegida
  // para reservar y la nota. Perder el foco (ir a «Dónde hacértelo» o a reservar) NO descarta nada.
  useEffect(
    () => () => {
      epoca.current += 1;
      controlador.current?.abort();
      controlador.current = null;
      descartarFlujoAsesor();
    },
    [],
  );

  // D-103: pasados 10 minutos en segundo plano se descarta todo (se comprueba también al volver).
  useEffect(() => vigilarSegundoPlano(), []);

  useEffect(() => {
    if (rasgos) recordarSimulacionDisponible(pruebateloDisponible);
  }, [rasgos, pruebateloDisponible]);

  const preguntarAntesDeSalir = useCallback(() => {
    setErrorSalida(null);
    setPreguntarSalida(true);
  }, [setErrorSalida, setPreguntarSalida]);
  useAtrasConSimulaciones(consultaId, preguntarAntesDeSalir);

  const primero = elementos[0];
  const cantidadRestante = restantes?.cantidad ?? pruebasRestantes;
  const renovacion = restantes ? restantes.renuevaEn : renuevaEn;
  const agotadas = cantidadRestante === 0;

  // Pide la simulación (sin tocar estado en el momento: sirve tanto al efecto automático como al botón).
  const lanzarPruebatelo = (elemento: ElementoRecomendacion) => {
    if (!fotos || !elemento.estiloPruebatelo || pruebatelo.isPending) return;
    const epocaInicial = epoca.current;
    const propio = new AbortController();
    controlador.current = propio;
    pruebatelo.mutate(
      { clave: elemento.clave, estilo: elemento.estiloPruebatelo, senal: propio.signal },
      {
        onSuccess: (datos) => {
          if (epoca.current !== epocaInicial) {
            // RN-IA-B: una respuesta tardía no deja la imagen simulada en el estado de la mutación.
            pruebatelo.reset();
            return;
          }
          haptica.exito();
          guardarSimulacion(consultaId, elemento.clave, {
            dataUri: `data:${datos.tipoMime};base64,${datos.imagen}`,
            base64: datos.imagen,
            tipoMime: datos.tipoMime,
          });
          guardarRestantes(consultaId, {
            clave: elemento.clave,
            cantidad: datos.pruebasRestantes,
            renuevaEn: datos.renuevaEn,
          });
          pruebatelo.reset();
        },
        onError: (error) => {
          if (epoca.current !== epocaInicial) return;
          haptica.error();
          const nuevo = falloPruebateloDe(elemento.clave, error);
          setFallos((previos) => ({ ...previos, [elemento.clave]: nuevo }));
          if (nuevo.tipo === 'apagado') setApagado(true);
          if (nuevo.tipo === 'limite') {
            guardarRestantes(consultaId, {
              clave: elemento.clave,
              cantidad: 0,
              renuevaEn: error instanceof ErrorApi ? renovacionDe(error) : null,
            });
          }
        },
      },
    );
  };

  // D-102: simulación automática de la primera opción, una sola vez por consultaId. La clave se reclama
  // antes de pedir: volver a la pantalla, abrir o cerrar opciones o reintentar no la repite. Sin
  // simulaciones, con la bandera apagada o sin conexión no se pide (sin conexión se espera).
  useEffect(() => {
    if (!fotos || !pruebateloDisponible || agotadas || !enLinea || pruebatelo.isPending) return;
    if (!primero?.estiloPruebatelo) return;
    if (!reclamarSimulacionAutomatica(consultaId)) return;
    lanzarPruebatelo(primero);
  });

  const total = elementos.length;
  const abierto = total > 0 ? Math.min(indiceAbierto, total - 1) : 0;
  const actual = elementos[abierto];

  const salir = () => {
    setPreguntarSalida(false);
    alVolver();
  };

  const volver = () => {
    haptica.toque();
    if (simulacionesSinGuardar(consultaId).length === 0) alVolver();
    else preguntarAntesDeSalir();
  };

  const botonVolver = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={textos.volver}
      onPress={volver}
      style={[estilos.volver, { backgroundColor: colores.colorSuperficie }]}
      testID="boton-volver-recomendaciones"
    >
      <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
    </Pressable>
  );
  const titulo = (
    <View style={estilos.titulo}>
      <Text
        accessibilityRole="header"
        style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
      >
        {t.recomendacionesTitulo}
      </Text>
    </View>
  );

  if (!rasgos || !actual) {
    return (
      <View
        style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
        testID={testIDSinResultado}
      >
        <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
          {botonVolver}
          {titulo}
        </View>
        <View style={estilos.sinResultado}>
          <Aviso mensaje={t.sinResultadosMensaje} testID="aviso-sin-resultados" />
          <Boton etiqueta={t.volverAsesor} alPresionar={volver} testID="boton-volver-asesor" />
        </View>
      </View>
    );
  }

  // Devuelve el motivo si no se pudo guardar.
  const guardarUna = async (
    clave: string,
    simulacion: SimulacionGuardada,
  ): Promise<string | null> => {
    try {
      const resultado = await guardarSimulacionEnGaleria(simulacion.base64, simulacion.tipoMime);
      if (resultado === 'sin-permiso') return t.sinPermisoGaleria;
      marcarSimulacionGuardada(consultaId, clave);
      return null;
    } catch {
      return t.errorGuardarGaleria;
    }
  };

  // Un solo guardado a la vez, venga del encabezado o de la hoja de salida.
  const conGuardado = async (tarea: () => Promise<void>) => {
    if (guardandoRef.current) return;
    guardandoRef.current = true;
    setGuardando(true);
    try {
      await tarea();
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  };

  const guardarAbierta = () =>
    conGuardado(async () => {
      const simulacion = simuladas[actual.clave];
      if (!simulacion) return;
      setErrorGuardar(null);
      const mensaje = await guardarUna(actual.clave, simulacion);
      if (mensaje) {
        haptica.error();
        setErrorGuardar({ clave: actual.clave, mensaje });
        return;
      }
      haptica.exito();
      avisoBreve.mostrar(t.guardadaEnGaleria);
    });

  // «Guardar y salir»: guarda todas las pendientes; si alguna falla, se queda y lo explica.
  const guardarYSalir = () =>
    conGuardado(async () => {
      setErrorSalida(null);
      // Se vuelve a mirar tras cada guardado: otra puede haber terminado mientras tanto.
      for (;;) {
        const pendiente = simulacionesSinGuardar(consultaId)[0];
        if (!pendiente) break;
        const [clave, simulacion] = pendiente;
        const mensaje = await guardarUna(clave, simulacion);
        if (mensaje) {
          haptica.error();
          setErrorSalida(mensaje);
          return;
        }
      }
      haptica.exito();
      avisoBreve.mostrar(t.guardadaEnGaleria);
      salir();
    });

  const desplazarA = (clave: string) => {
    const y = posiciones.current[clave];
    if (y === undefined) return;
    listaRef.current?.scrollTo({
      y: Math.max(0, y - espacios.espacio3),
      animated: !reducirMovimiento,
    });
  };

  const alMedirTarjeta = (clave: string, evento: LayoutChangeEvent) => {
    posiciones.current[clave] = evento.nativeEvent.layout.y;
    if (porMostrar.current !== clave) return;
    porMostrar.current = null;
    desplazarA(clave);
  };

  const abrir = (indice: number) => {
    const elemento = elementos[indice];
    if (!elemento || indice === abierto) return;
    haptica.toque();
    porMostrar.current = elemento.clave;
    setIndiceAbierto(indice);
    setErrorGuardar(null);
    AccessibilityInfo.announceForAccessibility?.(elemento.nombre);
  };

  const generar = (indice: number) => {
    const elemento = elementos[indice];
    if (!elemento || !fotos || !elemento.estiloPruebatelo || pruebatelo.isPending) return;
    abrir(indice);
    setFallos((previos) => {
      const resto = { ...previos };
      delete resto[elemento.clave];
      return resto;
    });
    lanzarPruebatelo(elemento);
  };

  const conSimulacion = (elemento: ElementoRecomendacion) =>
    pruebateloDisponible && Boolean(fotos) && elemento.estiloPruebatelo !== null;

  const avisoSimulaciones = elementos.some(conSimulacion)
    ? textoRestantes(cantidadRestante, renovacion, limites)
    : null;
  // El aviso va una sola vez: junto al botón de la opción abierta o, si no lo tiene, bajo «Otras
  // opciones para ti».
  const avisoEnAbierta = conSimulacion(actual) && !simuladas[actual.clave];

  const simulacionDe = (elemento: ElementoRecomendacion, estaAbierta: boolean) => {
    const simulada = simuladas[elemento.clave]?.dataUri ?? null;
    const generando = pruebatelo.isPending && pruebatelo.variables?.clave === elemento.clave;
    const posible = conSimulacion(elemento) && !simulada;
    const guardado = fallos[elemento.clave] ?? null;
    // Agotadas se dice una sola vez, con el aviso común.
    const fallo = posible && !(agotadas && guardado?.tipo === 'limite') ? guardado : null;
    const reintentable = !fallo || fallo.tipo === 'noDisponible' || fallo.tipo === 'error';
    return {
      // D-131: la de la vista del corte, la misma con la que se simula.
      foto: fotos ? fotoDeCorte(fotos, elemento.estiloPruebatelo) : null,
      simulada,
      generando,
      conBoton: posible && (generando || (reintentable && !apagado && !agotadas)),
      botonActivo: enLinea && !pruebatelo.isPending,
      fallo,
      aviso: estaAbierta && avisoEnAbierta ? avisoSimulaciones : null,
      errorGuardar: errorGuardar?.clave === elemento.clave ? errorGuardar.mensaje : null,
    };
  };

  const referenciaDe = (elemento: ElementoRecomendacion) => {
    const referencia = elemento.fotoReferencia;
    return referencia && !fotosFallidas[referencia.id] ? referencia.url : null;
  };

  const ejecutarAccionPrincipal = () => {
    const simulacion = simuladas[actual.clave];
    haptica.toque();
    // T10.81: la foto y las simulaciones se conservan: se puede volver de «Dónde hacértelo» y seguir.
    setErrorGuardar(null);
    proponerNotaAsesor(consultaId, actual.nombre, actual.indicacion);
    alAccionPrincipal(
      actual,
      simulacion
        ? {
            dataUri: simulacion.dataUri,
            base64: simulacion.base64,
            tipoMime: simulacion.tipoMime,
          }
        : null,
    );
  };

  const simulacionAbierta = simuladas[actual.clave];
  const textoDeLimites = textoLimites(limites, {
    simulacion: pruebateloDisponible,
    // No se dice que el análisis usa una simulación si la primera opción no puede simularse.
    usaUna: !agotadas && primero?.estiloPruebatelo !== null,
  });

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID={testIDPantalla}
    >
      <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
        {botonVolver}
        {titulo}
        {simulacionAbierta ? (
          <Boton
            etiqueta={simulacionAbierta.guardada ? t.guardada : t.guardar}
            etiquetaAccesible={simulacionAbierta.guardada ? t.guardada : t.etiquetaGuardar}
            tipo="textoTinta"
            cargando={guardando}
            etiquetaEnCurso={textos.enCurso.guardando}
            deshabilitado={simulacionAbierta.guardada}
            iconoIzquierdo={
              <Icono
                nombre={simulacionAbierta.guardada ? 'check' : 'descargar'}
                color={colores.colorTinta}
                tamano={18}
              />
            }
            alPresionar={() => void guardarAbierta()}
            testID="boton-guardar-galeria"
          />
        ) : null}
      </View>

      <ScrollView ref={listaRef} contentContainerStyle={estilos.contenido} testID="lista-opciones">
        <Entrada indice={0}>
          <View style={[estilos.filaRasgos, estilos.margen]} testID="chips-rasgos">
            {(
              [
                ['rostro', t.rasgoRostro(rasgos.formaRostro)],
                ['cabello', t.rasgoCabello(rasgos.tipoCabello)],
                ['largo', t.rasgoLargo(rasgos.largoCabello)],
              ] as const
            ).map(([clave, texto]) => (
              <View
                key={clave}
                style={[
                  estilos.rasgo,
                  { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
                ]}
                testID={`chip-rasgo-${clave}`}
              >
                <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                  {texto}
                </Text>
              </View>
            ))}
          </View>
        </Entrada>

        {elementos.map((elemento, indice) => (
          <Fragment key={elemento.clave}>
            <View
              onLayout={(evento) => alMedirTarjeta(elemento.clave, evento)}
              style={estilos.margen}
            >
              <TarjetaOpcion
                elemento={elemento}
                mejor={indice === 0}
                abierta={indice === abierto}
                referencia={referenciaDe(elemento)}
                simulacion={simulacionDe(elemento, indice === abierto)}
                alAbrir={() => abrir(indice)}
                alGenerar={() => generar(indice)}
                alFallarReferencia={() => {
                  const id = elemento.fotoReferencia?.id;
                  if (id) setFotosFallidas((previas) => ({ ...previas, [id]: true }));
                }}
              />
            </View>
            {/* El encabezado queda tras la primera: el orden de las opciones no cambia. */}
            {indice === 0 && total > 1 ? (
              <View style={[estilos.otras, estilos.margen]} testID="otras-opciones">
                <Text
                  accessibilityRole="header"
                  style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
                >
                  {t.otrasOpciones}
                </Text>
                {elementos.some(conSimulacion) ? (
                  <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                    {t.otrasOpcionesAyuda}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {indice === 0 && avisoSimulaciones && !avisoEnAbierta ? (
              <Text
                style={[tipografia.ayuda, estilos.margen, { color: colores.colorTextoSecundario }]}
                testID="pruebas-restantes"
              >
                {avisoSimulaciones}
              </Text>
            ) : null}
          </Fragment>
        ))}

        <View style={[estilos.cierre, estilos.margen]}>
          <Text
            style={[tipografia.ayuda, estilos.centrado, { color: colores.colorTextoSecundario }]}
            testID="aviso-orientativo"
          >
            {t.orientativo}
          </Text>
          {textoDeLimites ? (
            <Text
              style={[tipografia.ayuda, estilos.centrado, { color: colores.colorTextoSecundario }]}
              testID="limites-asesor"
            >
              {textoDeLimites}
            </Text>
          ) : null}
        </View>
      </ScrollView>

      <View
        style={[
          estilos.pie,
          {
            backgroundColor: colores.colorFondo,
            paddingBottom: margenes.bottom + espacios.espacio4,
          },
        ]}
      >
        <NotaSinConexion />
        <Boton
          etiqueta={etiquetaAccionPrincipal(actual)}
          deshabilitado={!enLinea}
          alPresionar={ejecutarAccionPrincipal}
          testID={testIDAccionPrincipal}
        />
      </View>

      <HojaConfirmar
        visible={preguntarSalida}
        titulo={t.salirTitulo}
        texto={t.salirTexto}
        etiquetaConfirmar={t.guardarYSalir}
        etiquetaCancelar={t.salirSinGuardar}
        etiquetaCerrar={t.seguirAqui}
        alConfirmar={guardarYSalir}
        alCancelar={salir}
        alCerrar={() => setPreguntarSalida(false)}
        cargando={guardando}
        etiquetaEnCurso={textos.enCurso.guardando}
        error={errorSalida}
        testID="hoja-salir-asesor"
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
  },
  volver: {
    alignItems: 'center',
    borderRadius: TAMANO_TACTIL / 2,
    height: TAMANO_TACTIL,
    justifyContent: 'center',
    width: TAMANO_TACTIL,
  },
  titulo: { flex: 1 },
  contenido: {
    gap: espacios.espacio3,
    paddingBottom: espacios.espacio5,
    paddingTop: espacios.espacio3,
  },
  margen: { marginHorizontal: espacios.espacio4 },
  filaRasgos: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
  rasgo: {
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacioIcono,
  },
  otras: { gap: espacios.espacio1, marginTop: espacios.espacio2 },
  cierre: { gap: espacios.espacio2, marginTop: espacios.espacio2 },
  centrado: { textAlign: 'center' },
  sinResultado: {
    flex: 1,
    gap: espacios.espacio4,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio4,
  },
  pie: { paddingHorizontal: espacios.espacio4, paddingTop: espacios.espacio3 },
});
