// Vista compartida de "Tu corte ideal" para el asesor de la app y desde barbería (App 2.0, 59:139;
// T5.5, T5.7, T5.12, T5.13; IA-04, IA-05, IA-10, D-48 a D-50, RN-27, RN-IA-B).
// - Rasgos en 3 chips bajo el título y notas en "Ver análisis" desplegable (oculto por defecto).
// - Carrusel horizontal (1 estilo por página) con "1 de N", "Mejor opción" en el primero, motivo en
//   máximo 2 líneas y descripción en "Ver más". Respeta reducir movimiento y anuncia "Estilo X de N".
// - Un solo botón "Pruébatelo" para el estilo visible; aviso corto de 1 línea sobre el botón al
//   fallar (el mismo botón reintenta, sin botón Reintentar aparte).
// - Aviso orientativo al final en texto pequeño y botón fijo inferior dinámico según el estilo visible.
// - D-102: al llegar, la app pide sola la simulación del primer corte (una vez por consultaId, con la
//   foto en memoria) y muestra el esqueleto «Generando tu simulación…»; si el cliente sale antes de
//   que termine, la petición se cancela y se descartan resultado y foto.
// - D-103 (T10.81): la foto y la simulación viven solo en memoria mientras el cliente siga en el flujo
//   del asesor (ir a «Dónde hacértelo» o a reservar y volver no las pierde); se descartan al salir del
//   asesor, al cerrar sesión o tras 10 minutos en segundo plano (`flujo-asesor.ts`).
import { Image } from 'expo-image';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type CodigoEstiloCorte,
  type RasgosConsultaEstilo,
  useGenerarPruebatelo,
} from '@/api/asesor';
import { ErrorApi, urlArchivo } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import { descartarFlujoAsesor, vigilarSegundoPlano } from '@/asesor/flujo-asesor';
import { useFotoAsesor } from '@/asesor/foto-asesor';
import { guardarSimulacionEnGaleria } from '@/asesor/guardar-galeria';
import {
  guardarRestantes,
  guardarSimulacion,
  useRestantesAsesor,
  useSimulacionesAsesor,
} from '@/asesor/simulaciones-asesor';
import {
  type FalloPrueba,
  falloPruebateloDe,
  renovacionDe,
  textoAgotadas,
  textoUltimaPrueba,
} from '@/asesor/pruebatelo';
import { reclamarSimulacionAutomatica } from '@/asesor/simulacion-automatica';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { DeslizadorAntesDespues } from '@/componentes/deslizador-antes-despues';
import { Entrada } from '@/componentes/entrada';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.asesor;
const TAMANO_TACTIL = 48;
const TAMANO_PUNTO = 6;
const ANCHO_PUNTO_ACTIVO = 18;

export interface SimulacionPruebatelo {
  dataUri: string;
  base64: string;
  tipoMime: string;
}

export interface FotoTrabajoRecomendacion {
  id: string;
  url: string;
}

export interface ElementoRecomendacion {
  clave: string;
  nombre: string;
  motivo: string;
  descripcion: string | null;
  estiloPruebatelo: CodigoEstiloCorte | null;
  precioDuracion?: string;
  barberosTexto?: string | null;
  fotos?: readonly FotoTrabajoRecomendacion[];
  testID: string;
}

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
  const { width: anchoVentana } = useWindowDimensions();
  const reducirMovimiento = useReducedMotion();
  const carruselRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const [indiceActivo, setIndiceActivo] = useState(0);
  const [analisisAbierto, setAnalisisAbierto] = useState(false);
  // T8.60: "Ver más" abierto por defecto; solo se guarda cuando el usuario colapsa una tarjeta.
  const [descripcionesCerradas, setDescripcionesCerradas] = useState<Record<string, boolean>>({});
  // T10.81: en memoria fuera del componente, para que sobrevivan a ir a «Dónde hacértelo» y volver.
  const simuladas = useSimulacionesAsesor(consultaId);
  const restantes = useRestantesAsesor(consultaId);
  const [fallo, setFallo] = useState<FalloPrueba | null>(null);
  const [apagado, setApagado] = useState(false);
  const [guardandoGaleria, setGuardandoGaleria] = useState(false);
  const [avisoGaleria, setAvisoGaleria] = useState<{
    clave: string;
    tipo: 'exito' | 'aviso';
    mensaje: string;
  } | null>(null);
  const guardandoRef = useRef(false);
  // D-102: al salir de la pantalla, la época sube y se aborta la petición en curso; lo que llegue de
  // una época anterior se ignora (no se muestra y no queda foto).
  const epoca = useRef(0);
  const controlador = useRef<AbortController | null>(null);

  const foto = useFotoAsesor(ambitoFoto);
  const pruebatelo = useGenerarPruebatelo(ambitoFoto);

  // RN-27, RN-IA-B: al salir del asesor (la pantalla se desmonta) se cancela la petición en curso y se
  // descarta todo lo que el flujo guarda en memoria: la foto del rostro, las simulaciones y la elegida
  // para reservar. Perder el foco (ir a «Dónde hacértelo» o a reservar) NO descarta nada (D-103).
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

  const primero = elementos[0];
  const cantidadRestante = restantes?.cantidad ?? pruebasRestantes;
  const renovacion = restantes ? restantes.renuevaEn : renuevaEn;
  const agotadas = cantidadRestante === 0;

  // Pide la simulación (sin tocar estado en el momento: sirve tanto al efecto automático como al botón).
  const lanzarPruebatelo = (elemento: ElementoRecomendacion) => {
    if (!foto || !elemento.estiloPruebatelo || pruebatelo.isPending) return;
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
          setAvisoGaleria((previo) => (previo?.clave === elemento.clave ? null : previo));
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
          setFallo(nuevo);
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

  const probar = (elemento: ElementoRecomendacion) => {
    if (!foto || !elemento.estiloPruebatelo || pruebatelo.isPending) return;
    setFallo(null);
    lanzarPruebatelo(elemento);
  };

  // D-102: simulación automática del primer corte, una sola vez por consultaId. La clave se reclama
  // antes de pedir: volver a la pantalla, volver a mostrarla o reintentar no la repite. Sin
  // simulaciones, con la bandera apagada o sin conexión no se pide (sin conexión se espera).
  useEffect(() => {
    if (!foto || !pruebateloDisponible || agotadas || !enLinea || pruebatelo.isPending) return;
    if (!primero?.estiloPruebatelo) return;
    if (!reclamarSimulacionAutomatica(consultaId)) return;
    lanzarPruebatelo(primero);
  });

  const total = elementos.length;
  const indiceSeguro = total > 0 ? Math.min(indiceActivo, total - 1) : 0;
  const actual = elementos[indiceSeguro];
  // Con más de un estilo, se muestra un borde (peek) de la siguiente tarjeta.
  const anchoTarjeta =
    total > 1
      ? Math.max(260, anchoVentana - espacios.espacio5 * 2 - espacios.espacio3)
      : Math.max(260, anchoVentana - espacios.espacio4 * 2);
  const pasoCarrusel = anchoTarjeta + espacios.espacio3;

  const volver = () => {
    haptica.toque();
    alVolver();
  };

  if (!rasgos || !actual) {
    return (
      <View
        style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
        testID={testIDSinResultado}
      >
        <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={textos.volver}
            onPress={volver}
            style={[estilos.volver, { backgroundColor: colores.colorSuperficie }]}
            testID="boton-volver-recomendaciones"
          >
            <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
          </Pressable>
          <View style={estilos.titulo}>
            <Text
              accessibilityRole="header"
              style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
            >
              {t.recomendacionesTitulo}
            </Text>
          </View>
        </View>
        <View style={estilos.sinResultado}>
          <Aviso mensaje={t.sinResultadosMensaje} testID="aviso-sin-resultados" />
          <Boton etiqueta={t.volverAsesor} alPresionar={volver} testID="boton-volver-asesor" />
        </View>
      </View>
    );
  }

  const anunciarPosicion = (indice: number) => {
    AccessibilityInfo.announceForAccessibility?.(t.estiloPosicion(indice + 1, total));
  };

  const cambiarIndice = (nuevoIndice: number, desplazarCarrusel: boolean) => {
    const acotado = Math.max(0, Math.min(total - 1, nuevoIndice));
    if (acotado === indiceSeguro) return;
    haptica.toque();
    setIndiceActivo(acotado);
    anunciarPosicion(acotado);
    if (desplazarCarrusel) {
      carruselRef.current?.scrollTo({
        x: acotado * pasoCarrusel,
        animated: !reducirMovimiento,
      });
    }
  };

  const alTerminarDeslizar = (evento: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (pasoCarrusel <= 0) return;
    const calculado = Math.round(evento.nativeEvent.contentOffset.x / pasoCarrusel);
    cambiarIndice(calculado, false);
  };

  const ejecutarAccionPrincipal = () => {
    const simulacionActual = simuladas[actual.clave] ?? null;
    haptica.toque();
    // T10.81: la foto y las simulaciones se conservan: se puede volver de «Dónde hacértelo» y seguir.
    setFallo(null);
    setAvisoGaleria(null);
    alAccionPrincipal(actual, simulacionActual);
  };

  const guardarEnGaleria = async (clave: string, simulada: SimulacionPruebatelo) => {
    if (guardandoRef.current) return;
    guardandoRef.current = true;
    setGuardandoGaleria(true);
    setAvisoGaleria(null);
    try {
      const resultado = await guardarSimulacionEnGaleria(simulada.base64, simulada.tipoMime);
      if (resultado === 'sin-permiso') {
        haptica.error();
        setAvisoGaleria({ clave, tipo: 'aviso', mensaje: t.sinPermisoGaleria });
        return;
      }
      haptica.exito();
      avisoBreve.mostrar(t.guardadaEnGaleria);
      setAvisoGaleria({ clave, tipo: 'exito', mensaje: t.guardadaEnGaleria });
    } catch {
      haptica.error();
      setAvisoGaleria({ clave, tipo: 'aviso', mensaje: t.errorGuardarGaleria });
    } finally {
      guardandoRef.current = false;
      setGuardandoGaleria(false);
    }
  };

  const renderPruebatelo = () => {
    if (!pruebateloDisponible || !actual.estiloPruebatelo || !foto) return null;

    const simulada = simuladas[actual.clave];
    if (simulada) {
      const avisoEste = avisoGaleria?.clave === actual.clave ? avisoGaleria : null;
      return (
        <View style={estilos.bloquePruebatelo} testID={`pruebatelo-resultado-${actual.clave}`}>
          <DeslizadorAntesDespues
            antes={foto}
            despues={simulada.dataUri}
            testID={`deslizador-${actual.clave}`}
          />
          {/* D-72: «Guardar en mi galería» va justo bajo la imagen, siempre a la vista mientras exista. */}
          <Boton
            etiqueta={t.guardarEnGaleria}
            tipo="secundario"
            cargando={guardandoGaleria}
            deshabilitado={guardandoGaleria}
            alPresionar={() => void guardarEnGaleria(actual.clave, simulada)}
            testID="boton-guardar-galeria"
          />
          {restantes?.clave === actual.clave ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[tipografia.ayuda, estilos.numeros, { color: colores.colorTextoSecundario }]}
              testID="pruebas-restantes"
            >
              {restantes.cantidad > 0
                ? t.pruebasRestantes(restantes.cantidad)
                : textoUltimaPrueba(restantes.renuevaEn)}
            </Text>
          ) : null}
          {avisoEste ? (
            <Text
              accessibilityRole={avisoEste.tipo === 'aviso' ? 'alert' : 'text'}
              accessibilityLiveRegion="polite"
              style={[
                tipografia.ayuda,
                {
                  color: avisoEste.tipo === 'exito' ? colores.colorExito : colores.colorAcentoTexto,
                },
              ]}
              testID={
                avisoEste.tipo === 'exito' ? 'aviso-guardada-galeria' : 'aviso-guardar-galeria'
              }
            >
              {avisoEste.mensaje}
            </Text>
          ) : null}
        </View>
      );
    }

    const generandoEste = pruebatelo.isPending && pruebatelo.variables?.clave === actual.clave;
    // D-102: sin simulaciones al llegar, los resultados salen sin simulación y con el aviso de
    // cuándo se renuevan (el mismo aviso que tras un LIMITE_IA_ALCANZADO).
    const falloEste: FalloPrueba | null =
      fallo?.clave === actual.clave
        ? fallo
        : agotadas
          ? { clave: actual.clave, tipo: 'limite', mensaje: textoAgotadas(renovacion) }
          : null;
    const noReintentable =
      falloEste !== null && falloEste.tipo !== 'noDisponible' && falloEste.tipo !== 'error';
    const mostrarBoton = !noReintentable && !apagado && !agotadas;

    if (!generandoEste && !falloEste && !mostrarBoton) return null;

    return (
      <View style={estilos.bloquePruebatelo}>
        {generandoEste ? (
          <View
            accessible
            accessibilityLabel={t.pruebateloGenerando}
            accessibilityLiveRegion="polite"
            style={[
              estilos.esqueleto,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
            testID={`pruebatelo-esqueleto-${actual.clave}`}
          >
            <Icono nombre="destello" color={colores.colorAcentoTexto} tamano={20} />
            <Text
              style={[tipografia.ayuda, { color: colores.colorAcentoTexto }]}
              testID={`pruebatelo-generando-${actual.clave}`}
            >
              {t.pruebateloGenerando}
            </Text>
          </View>
        ) : null}
        {!generandoEste && falloEste ? (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[
              tipografia.ayuda,
              {
                color: falloEste.tipo === 'limite' ? colores.colorAcentoTexto : colores.colorError,
              },
            ]}
            testID={`pruebatelo-${falloEste.tipo}-${actual.clave}`}
          >
            {falloEste.mensaje}
          </Text>
        ) : null}
        {mostrarBoton || generandoEste ? (
          <>
            <Boton
              etiqueta={t.pruebatelo}
              tipo="secundario"
              cargando={generandoEste}
              deshabilitado={!enLinea || pruebatelo.isPending}
              alPresionar={() => probar(actual)}
              testID="boton-pruebatelo"
            />
            <NotaSinConexion testID="aviso-pruebatelo-sin-conexion" />
          </>
        ) : null}
      </View>
    );
  };

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID={testIDPantalla}
    >
      <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={textos.volver}
          onPress={volver}
          style={[estilos.volver, { backgroundColor: colores.colorSuperficie }]}
          testID="boton-volver-recomendaciones"
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
        </Pressable>
        <View style={estilos.titulo}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
          >
            {t.recomendacionesTitulo}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={estilos.contenido}>
        <Entrada indice={0}>
          <View style={estilos.bloqueRasgos}>
            <View style={estilos.filaRasgos} testID="chips-rasgos">
              <View
                accessible
                accessibilityLabel={`${t.formaRostro}: ${rasgos.formaRostro}`}
                style={estilos.datoRasgo}
                testID="chip-rasgo-rostro"
              >
                <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                  {t.formaRostro}
                </Text>
                <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                  {rasgos.formaRostro}
                </Text>
              </View>
              <View
                accessible
                accessibilityLabel={`${t.tipoCabello}: ${rasgos.tipoCabello}`}
                style={estilos.datoRasgo}
                testID="chip-rasgo-cabello"
              >
                <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                  {t.tipoCabello}
                </Text>
                <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                  {rasgos.tipoCabello}
                </Text>
              </View>
              <View
                accessible
                accessibilityLabel={`${t.largoCabello}: ${rasgos.largoCabello}`}
                style={estilos.datoRasgo}
                testID="chip-rasgo-largo"
              >
                <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                  {t.largoCabello}
                </Text>
                <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                  {rasgos.largoCabello}
                </Text>
              </View>
            </View>

            {rasgos.notas ? (
              <View style={estilos.bloqueAnalisis}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: analisisAbierto }}
                  onPress={() => {
                    haptica.toque();
                    setAnalisisAbierto((abierto) => !abierto);
                  }}
                  style={estilos.botonDesplegable}
                  testID="boton-ver-analisis"
                >
                  <Text style={[tipografia.detalleFuerte, { color: colores.colorAcentoTexto }]}>
                    {analisisAbierto ? t.ocultarAnalisis : t.verAnalisis}
                  </Text>
                  <Icono
                    nombre={analisisAbierto ? 'arriba' : 'abajo'}
                    color={colores.colorAcentoTexto}
                    tamano={16}
                  />
                </Pressable>
                {analisisAbierto ? (
                  <Text
                    style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}
                    testID="analisis-notas"
                  >
                    {rasgos.notas}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
        </Entrada>

        <Entrada indice={1}>
          <View style={estilos.bloqueCarrusel}>
            {indiceSeguro === 0 ? (
              <View style={estilos.barraIndicador}>
                <View
                  style={[
                    estilos.etiquetaMejor,
                    {
                      backgroundColor: colores.colorSuperficie,
                      borderColor: colores.colorAcentoTexto,
                    },
                  ]}
                  testID="etiqueta-mejor-opcion"
                >
                  <Icono nombre="destello" color={colores.colorAcentoTexto} tamano={14} />
                  <Text style={[tipografia.ayudaFuerte, { color: colores.colorAcentoTexto }]}>
                    {t.mejorOpcion}
                  </Text>
                </View>
              </View>
            ) : null}

            <ScrollView
              ref={carruselRef}
              horizontal
              snapToInterval={pasoCarrusel}
              snapToAlignment="start"
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={alTerminarDeslizar}
              contentContainerStyle={estilos.carruselContenido}
              testID="carrusel-estilos"
            >
              {elementos.map((elemento, indice) => {
                const descripcionAbierta = !descripcionesCerradas[elemento.clave];
                const fotosEstilo = elemento.fotos ?? [];
                return (
                  <View key={elemento.clave} style={{ width: anchoTarjeta }}>
                    <View
                      style={[
                        estilos.tarjetaEstilo,
                        {
                          backgroundColor: colores.colorSuperficie,
                          borderColor:
                            indice === indiceSeguro ? colores.colorAcentoTexto : colores.colorBorde,
                        },
                      ]}
                      testID={elemento.testID}
                    >
                      <Text
                        accessibilityRole="header"
                        style={[tipografia.titulo, { color: colores.colorTinta }]}
                      >
                        {elemento.nombre}
                      </Text>
                      <Text
                        style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}
                      >
                        {elemento.motivo}
                      </Text>
                      {fotosEstilo.length > 0 ? (
                        <View
                          style={estilos.filaFotosEstilo}
                          testID={`fotos-recomendacion-${elemento.clave}`}
                        >
                          {fotosEstilo.slice(0, 3).map((fotoEstilo) => (
                            <Image
                              key={fotoEstilo.id}
                              accessible={false}
                              source={{ uri: urlArchivo(fotoEstilo.url) }}
                              cachePolicy="disk"
                              contentFit="cover"
                              style={[
                                estilos.fotoEstilo,
                                {
                                  backgroundColor: colores.colorFondo,
                                  borderColor: colores.colorBorde,
                                },
                              ]}
                              testID={`foto-recomendacion-${fotoEstilo.id}`}
                            />
                          ))}
                        </View>
                      ) : null}
                      {elemento.precioDuracion ? (
                        <Text
                          style={[
                            tipografia.detalleFuerte,
                            estilos.numeros,
                            { color: colores.colorAcentoTexto },
                          ]}
                        >
                          {elemento.precioDuracion}
                        </Text>
                      ) : null}
                      {elemento.barberosTexto ? (
                        <View style={estilos.barberos}>
                          <Icono
                            nombre="usuario"
                            color={colores.colorTextoSecundario}
                            tamano={14}
                          />
                          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                            {elemento.barberosTexto}
                          </Text>
                        </View>
                      ) : null}
                      {elemento.descripcion ? (
                        <View style={estilos.bloqueVerMas}>
                          {descripcionAbierta ? (
                            <Text
                              style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}
                              testID={`descripcion-${elemento.clave}`}
                            >
                              {elemento.descripcion}
                            </Text>
                          ) : null}
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ expanded: descripcionAbierta }}
                            onPress={() => {
                              haptica.toque();
                              setDescripcionesCerradas((previas) => ({
                                ...previas,
                                [elemento.clave]: !previas[elemento.clave],
                              }));
                            }}
                            style={estilos.botonDesplegable}
                            testID={`boton-ver-mas-${elemento.clave}`}
                          >
                            <Text
                              style={[
                                tipografia.detalleFuerte,
                                { color: colores.colorAcentoTexto },
                              ]}
                            >
                              {descripcionAbierta ? t.verMenos : t.verMas}
                            </Text>
                            <Icono
                              nombre={descripcionAbierta ? 'arriba' : 'abajo'}
                              color={colores.colorAcentoTexto}
                              tamano={16}
                            />
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </ScrollView>

            {total > 1 ? (
              <View
                accessibilityLabel={t.estiloPosicion(indiceSeguro + 1, total)}
                style={estilos.puntos}
                testID="puntos-carrusel"
              >
                {elementos.map((elemento, indice) => (
                  <Pressable
                    key={elemento.clave}
                    accessibilityRole="button"
                    accessibilityLabel={t.estiloPosicion(indice + 1, total)}
                    accessibilityState={{ selected: indice === indiceSeguro }}
                    hitSlop={espacios.espacio2}
                    onPress={() => cambiarIndice(indice, true)}
                    testID={`punto-carrusel-${indice}`}
                    style={[
                      estilos.punto,
                      {
                        backgroundColor:
                          indice === indiceSeguro ? colores.colorAcentoTexto : colores.colorBorde,
                        width: indice === indiceSeguro ? ANCHO_PUNTO_ACTIVO : TAMANO_PUNTO,
                      },
                    ]}
                  />
                ))}
              </View>
            ) : null}
          </View>
        </Entrada>

        <Entrada indice={2}>{renderPruebatelo()}</Entrada>

        <Entrada indice={3}>
          <Text
            style={[tipografia.ayuda, estilos.orientativo, { color: colores.colorTextoSecundario }]}
            testID="aviso-orientativo"
          >
            {t.orientativo}
          </Text>
        </Entrada>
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
  titulo: { flexShrink: 1 },
  contenido: {
    gap: espacios.espacio4,
    paddingBottom: espacios.espacio5,
    paddingTop: espacios.espacio3,
  },
  bloqueRasgos: {
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
  },
  filaRasgos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio4,
  },
  datoRasgo: {
    gap: 2,
  },
  bloqueAnalisis: { gap: espacios.espacio1 },
  botonDesplegable: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio1,
    minHeight: TAMANO_TACTIL,
  },
  bloqueCarrusel: { gap: espacios.espacio3 },
  barraIndicador: {
    alignItems: 'flex-start',
    paddingHorizontal: espacios.espacio4,
  },
  etiquetaMejor: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacio1,
  },
  carruselContenido: {
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
  },
  filaFotosEstilo: {
    flexDirection: 'row',
    gap: espacios.espacio2,
  },
  fotoEstilo: {
    aspectRatio: 1,
    borderRadius: radios.radioHora,
    borderWidth: 1,
    flex: 1,
    maxWidth: 96,
  },
  tarjetaEstilo: {
    borderRadius: radios.radioOpcion,
    borderWidth: 1.5,
    gap: espacios.espacio3,
    padding: espacios.espacio5,
  },
  barberos: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  bloqueVerMas: { gap: espacios.espacio1 },
  puntos: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    justifyContent: 'center',
  },
  punto: { borderRadius: radios.radioTotal, height: TAMANO_PUNTO },
  bloquePruebatelo: {
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
  },
  // D-102: esqueleto con la proporción del antes/después mientras se genera la simulación.
  esqueleto: {
    alignItems: 'center',
    aspectRatio: 3 / 4,
    borderRadius: radios.radioPestana,
    borderWidth: 1,
    gap: espacios.espacio2,
    justifyContent: 'center',
    width: '100%',
  },
  orientativo: {
    paddingHorizontal: espacios.espacio4,
    textAlign: 'center',
  },
  numeros: { fontVariant: ['tabular-nums'] },
  sinResultado: {
    flex: 1,
    gap: espacios.espacio4,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio4,
  },
  pie: { paddingHorizontal: espacios.espacio4, paddingTop: espacios.espacio3 },
});
