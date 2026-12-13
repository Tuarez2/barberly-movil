// Vista compartida de "Tu corte ideal" para el asesor de la app y desde barbería (App 2.0, 59:139;
// T5.5, T5.7, T5.12, T5.13; IA-04, IA-05, IA-10, D-48 a D-50, RN-27, RN-IA-B).
// - Rasgos en 3 chips bajo el título y notas en "Ver análisis" desplegable (oculto por defecto).
// - Carrusel horizontal (1 estilo por página) con "1 de N", "Mejor opción" en el primero, motivo en
//   máximo 2 líneas y descripción en "Ver más". Respeta reducir movimiento y anuncia "Estilo X de N".
// - Un solo botón "Pruébatelo" para el estilo visible; aviso corto de 1 línea sobre el botón al
//   fallar (el mismo botón reintenta, sin botón Reintentar aparte).
// - Aviso orientativo al final en texto pequeño y botón fijo inferior dinámico según el estilo visible.
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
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
import { descartarFotoAsesor, useFotoAsesor } from '@/asesor/foto-asesor';
import { descartarFotoPruebateloReserva } from '@/asesor/foto-pruebatelo-reserva';
import { guardarSimulacionEnGaleria } from '@/asesor/guardar-galeria';
import {
  type FalloPrueba,
  falloPruebateloDe,
  type PruebasRestantes,
  renovacionDe,
  textoUltimaPrueba,
} from '@/asesor/pruebatelo';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { DeslizadorAntesDespues } from '@/componentes/deslizador-antes-despues';
import { Entrada } from '@/componentes/entrada';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, ForzarModo, radios, tipografia, useTema } from '@/tema';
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

export function PantallaRecomendaciones(propiedades: PropiedadesPantallaRecomendaciones) {
  return (
    <ForzarModo modo="oscuro">
      <StatusBar style="light" />
      <ContenidoRecomendaciones {...propiedades} />
    </ForzarModo>
  );
}

function ContenidoRecomendaciones({
  ambitoFoto,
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
  const [simuladas, setSimuladas] = useState<Record<string, SimulacionPruebatelo>>({});
  const [restantes, setRestantes] = useState<PruebasRestantes | null>(null);
  const [fallo, setFallo] = useState<FalloPrueba | null>(null);
  const [apagado, setApagado] = useState(false);
  const [guardandoGaleria, setGuardandoGaleria] = useState(false);
  const [avisoGaleria, setAvisoGaleria] = useState<{
    clave: string;
    tipo: 'exito' | 'aviso';
    mensaje: string;
  } | null>(null);
  const guardandoRef = useRef(false);

  const foto = useFotoAsesor(ambitoFoto);
  const pruebatelo = useGenerarPruebatelo(ambitoFoto);

  // RN-27, RN-IA-B: al perder el foco o desmontarse se descartan la foto del rostro y el estado local.
  useFocusEffect(
    useCallback(
      () => () => {
        descartarFotoAsesor();
        setSimuladas({});
        setFallo(null);
        setAvisoGaleria(null);
      },
      [],
    ),
  );

  // D-72: la simulación preseleccionada para reservar vive mientras Recomendaciones siga montada
  // debajo (Dónde hacértelo, pasos de reserva y volver entre ellos) y se descarta al salir del flujo.
  useEffect(() => () => descartarFotoPruebateloReserva(), []);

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
    descartarFotoAsesor();
    setSimuladas({});
    setFallo(null);
    setAvisoGaleria(null);
    alAccionPrincipal(actual, simulacionActual);
  };

  const agotadas = restantes?.cantidad === 0;

  const probar = (elemento: ElementoRecomendacion) => {
    if (!foto || !elemento.estiloPruebatelo || pruebatelo.isPending) return;
    setFallo(null);
    pruebatelo.mutate(
      { clave: elemento.clave, estilo: elemento.estiloPruebatelo },
      {
        onSuccess: (datos) => {
          haptica.exito();
          setSimuladas((actuales) => ({
            ...actuales,
            [elemento.clave]: {
              dataUri: `data:${datos.tipoMime};base64,${datos.imagen}`,
              base64: datos.imagen,
              tipoMime: datos.tipoMime,
            },
          }));
          setAvisoGaleria((previo) => (previo?.clave === elemento.clave ? null : previo));
          setRestantes({
            clave: elemento.clave,
            cantidad: datos.pruebasRestantes,
            renuevaEn: datos.renuevaEn,
          });
          pruebatelo.reset();
        },
        onError: (error) => {
          haptica.error();
          const nuevo = falloPruebateloDe(elemento.clave, error);
          setFallo(nuevo);
          if (nuevo.tipo === 'apagado') setApagado(true);
          if (nuevo.tipo === 'limite') {
            setRestantes({
              clave: elemento.clave,
              cantidad: 0,
              renuevaEn: error instanceof ErrorApi ? renovacionDe(error) : null,
            });
          }
        },
      },
    );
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
          <Boton
            etiqueta={t.guardarEnGaleria}
            tipo="secundario"
            cargando={guardandoGaleria}
            deshabilitado={guardandoGaleria}
            alPresionar={() => void guardarEnGaleria(actual.clave, simulada)}
            testID="boton-guardar-galeria"
          />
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
    const falloEste = fallo?.clave === actual.clave ? fallo : null;
    const noReintentable =
      falloEste !== null && falloEste.tipo !== 'noDisponible' && falloEste.tipo !== 'error';
    const mostrarBoton = !noReintentable && !apagado && !agotadas;

    if (!generandoEste && !falloEste && !mostrarBoton) return null;

    return (
      <View style={estilos.bloquePruebatelo}>
        {generandoEste ? (
          <Text
            accessibilityLiveRegion="polite"
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[tipografia.ayuda, { color: colores.colorAcentoTexto }]}
            testID={`pruebatelo-generando-${actual.clave}`}
          >
            {t.pruebateloGenerando}
          </Text>
        ) : null}
        {!generandoEste && falloEste ? (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            numberOfLines={1}
            ellipsizeMode="tail"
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
                      borderColor: colores.colorAcento,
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
                            indice === indiceSeguro ? colores.colorAcento : colores.colorBorde,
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
                          indice === indiceSeguro ? colores.colorAcento : colores.colorBorde,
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
