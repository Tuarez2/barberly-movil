// Pantalla compartida del asesor de estilo (App 2.0: 73:665, 58:135, 73:791, 73:716, 74:726,
// 74:705, 74:753; T5.2, T5.4, T5.8, T5.12, T8.34; D-48 a D-50, D-76).
// Captura guiada (D-76, D-127): de frente → de lado → nuca (opcional, desde la revisión). Las fotos de un intento solo viven como archivos temporales hasta que se
// envían juntas; si se abandona el intento, se borran (RN-27).
// - Sin barberiaId (pestaña Asesor): llama a POST /asesor-estilo y navega a /(cliente)/asesor/recomendaciones.
// - Con barberiaId (desde una barbería): llama a POST /barberias/:id/asesor-estilo y navega a
//   /(cliente)/barberias/[id]/asesor/recomendaciones.
import * as ImagePicker from 'expo-image-picker';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useQueryClient } from '@tanstack/react-query';
import { type ComponentRef, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  type LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { useCameraPermission } from 'react-native-vision-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFreno } from '@/utilidades/freno';
import {
  borrarTemporales,
  CLAVE_CORTES_DISPONIBLES,
  type FotosAsesor,
  type PoseAsesor,
  useCambiarConsentimientoIa,
  useConsultarEstilo,
  useConsultarEstiloApp,
  useCortesDisponibles,
} from '@/api/asesor';
import { ErrorApi } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import { BarrasPaso } from '@/asesor/escaneo/barras-paso';
import { BotonFlash, type ModoFlash } from '@/asesor/escaneo/boton-flash';
import { CamaraEscaneo, type CamaraEscaneoRef } from '@/asesor/escaneo/camara-escaneo';
import { Disparador } from '@/asesor/escaneo/disparador';
import {
  ALTO_ENLACE_MINIMO,
  altoLineaApoyo,
  altoMensajeGuia,
  type Medidas,
  SEPARACION_ZONA,
  medidasVista,
} from '@/asesor/escaneo/distribucion';
import { GuiaEscaneo } from '@/asesor/escaneo/guia-escaneo';
import { esMedioLado, type Indicacion } from '@/asesor/escaneo/logica';
import { lineaDeApoyo, MensajeGuia } from '@/asesor/escaneo/mensaje-guia';
import { ASPECTO_VISTA } from '@/asesor/escaneo/vista';
import { descartarFotoAsesor } from '@/asesor/foto-asesor';
import { useGuiaFotos } from '@/asesor/guia-fotos';
import { ContenidoInstrucciones, InstruccionesSobreCamara } from '@/asesor/instrucciones-fotos';
import { type FaseAnalisis, useIntentoAnalisis } from '@/asesor/intento-analisis';
import { vigilarSegundoPlano } from '@/asesor/flujo-asesor';
import { textoDelFallo } from '@/asesor/error-analisis';
import { AccionesRevision, RevisionFotos } from '@/asesor/revision-fotos';
import { simulacionDisponibleRecordada } from '@/asesor/bandera-simulacion';
import { textoLimites } from '@/asesor/limites';
import { GuiaPose } from '@/asesor/silueta-pose';
import { PantallaAnalizando } from '@/asesor/pantalla-analizando';
import { type EstadoFoto, type FotoRecortada, recortarACabeza } from '@/asesor/recortar-foto';
import { Aviso } from '@/componentes/aviso';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { Icono, type NombreIcono } from '@/componentes/icono';
import {
  useMargenNavFlotante,
  useOcultarMenu,
  usePestanaPrevia,
} from '@/componentes/marco-nav-flotante';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { rutaPaso } from '@/reserva/estado-reserva';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import {
  colores as paletas,
  conAlfa,
  espacios,
  ForzarModo,
  radios,
  tipografia,
  useTema,
} from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.asesor;
const EXPLORAR = '/(cliente)/(pestanas)/explorar';
// A dónde vuelve la X del asesor según la pestaña en la que se estaba (D-127).
const RUTAS_PESTANA = {
  explorar: EXPLORAR,
  citas: '/(cliente)/(pestanas)/citas',
  perfil: '/(cliente)/(pestanas)/perfil',
} as const;

const TAMANO_CERRAR = 44;
const ALTO_MUESTRA = 232;
const GUIA = { ancho: 120, alto: 160, arriba: 22 } as const;
const TAMANO_CASILLA = 24;
const ALFA_INSIGNIA = 0.18;
const ALFA_GUIA = 0.7;
const PROPORCION_CAMARA = ASPECTO_VISTA;
const TAMANO_LATERAL = 48;
const TAMANO_CIRCULO = 144;
const TAMANO_ANILLO = 172;
const ALFA_CIRCULO_ERROR = 0.22;
const TAMANO_CONSEJO = 36;
// Flash de pantalla de la frontal: luz física, no tema. Debe ser blanco puro en claro y oscuro,
// por eso es una constante propia y no un token de color.
const BLANCO_FLASH = '#FFFFFF';
// Tiempo que se espera, ya mostrado el velo, para que la cara se ilumine antes de tomar la foto.
const TIEMPO_ILUMINAR_MS = 150;
// D-129: los tres pasos completos a la vista antes de abrir los resultados.
export const PAUSA_RESULTADO_MS = 400;
// D-129: lo más que se queda «Analizando tu estilo» después de abrir los resultados.
export const RETENCION_RESULTADOS_MS = 1000;
// Si onShow del Modal no llegara, se sigue igual pasado este tope para no dejar la captura colgada.
const TOPE_VELO_MS = 1000;
// Trasera: flash del teléfono con automático. Frontal: solo apagado o encendido (velo de pantalla
// propio), porque no hay cómo medir la luz.
const SIGUIENTE_FLASH_TRASERO: Record<ModoFlash, ModoFlash> = {
  off: 'on',
  on: 'auto',
  auto: 'off',
};
const SIGUIENTE_FLASH_FRONTAL: Record<ModoFlash, ModoFlash> = { off: 'on', on: 'off', auto: 'off' };
const RAYA = { ancho: 16, alto: 6 } as const;

type Vista =
  'camara' | 'analizando' | 'noValida' | 'limite' | 'sinCoincidencias' | 'sinCortes' | 'fallo';

function vistaDe(
  fase: FaseAnalisis,
  error: unknown,
  sinCoincidencias: boolean,
  sinCortes: boolean,
): Vista {
  if (fase.tipo === 'analizando') return 'analizando';
  if (fase.tipo === 'fallo') return 'fallo';
  if (sinCoincidencias) return 'sinCoincidencias';
  if (error instanceof ErrorApi) {
    if (error.codigo === 'IMAGEN_NO_VALIDA') return 'noValida';
    if (error.codigo === 'LIMITE_IA_ALCANZADO') return 'limite';
  }
  return sinCortes ? 'sinCortes' : 'camara';
}

export interface PropiedadesPantallaAsesor {
  barberiaId?: string;
  nombreBarberia?: string;
  noEncontrada?: boolean;
  enPestana?: boolean;
}

// Sigue el tema de la app; solo la etapa de cámara va en oscuro, sin cambios visuales (D-100).
export function PantallaAsesor({
  barberiaId,
  nombreBarberia,
  noEncontrada = false,
  enPestana = false,
}: PropiedadesPantallaAsesor) {
  const router = useRouter();
  const frenar = useFreno();
  const { perfil } = useSesion();
  const tema = useTema();
  const enLinea = useEnLinea();
  const margenes = useSafeAreaInsets();
  const margenNav = useMargenNavFlotante();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const consentimiento = useCambiarConsentimientoIa();
  const [acepta, setAcepta] = useState(false);
  const consultaBarberia = useConsultarEstilo(barberiaId ?? '');
  const consultaApp = useConsultarEstiloApp();
  const consulta = barberiaId ? consultaBarberia : consultaApp;
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  const camara = useRef<CamaraEscaneoRef>(null);
  const [lado, setLado] = useState<'front' | 'back'>('front');
  // La cámara avisa con onCameraReady cuando termina de (re)conectarse; mientras tanto no se captura.
  const [camaraLista, setCamaraLista] = useState(false);
  const alIniciarCamara = useCallback(() => setCamaraLista(true), []);
  const alDetenerCamara = useCallback(() => setCamaraLista(false), []);
  // D-127: a los 10 s sin captura, el paso de lado puede ofrecer «Revisar mis fotos».
  const [ofrecerRevisar, setOfrecerRevisar] = useState(false);
  // T10.83: indicación de la guía (el mensaje vive en la zona fija bajo la cámara) y panel de desarrollo.
  const [indicacionGuia, setIndicacionGuia] = useState<Indicacion | null>(null);
  const [panelDesarrollo, setPanelDesarrollo] = useState(false);
  // Avance de la captura automática para el anillo del botón: no pasa por el estado de React.
  const progreso = useSharedValue(0);
  // D-103: la cámara no aceptó ninguna combinación con análisis (frontal de gama baja): solo el botón.
  // Se lleva por lado: la trasera puede aceptar el análisis aunque la frontal no.
  // Avisos importantes de la cámara: hoja inferior que se puede cerrar; vuelve a salir si el aviso
  // desaparece y reaparece.
  const [avisoCerrado, setAvisoCerrado] = useState(false);
  // Espacio libre para la vista previa (etapa de cámara fija, sin desplazamiento).
  const [espacioCamara, setEspacioCamara] = useState<Medidas | null>(null);
  const { fontScale } = useWindowDimensions();
  const [sinAnalisisLados, setSinAnalisisLados] = useState({ front: false, back: false });
  const alSinAnalisis = useCallback(
    (ladoSinAnalisis: 'front' | 'back') =>
      setSinAnalisisLados((previos) => ({ ...previos, [ladoSinAnalisis]: true })),
    [],
  );
  const sinAnalisis = sinAnalisisLados[lado];
  // D-129: el envío en curso, con su cancelación y sus 45 s; un segundo toque no envía otra vez.
  const analisis = useIntentoAnalisis();
  const {
    descartar: descartarAnalisis,
    cancelable: analisisCancelable,
    marcarAbiertos,
    quitarFoto,
    soltar: soltarAnalisis,
  } = analisis;
  const resultadosAbiertos = analisis.fase.tipo === 'analizando' && analisis.fase.abiertos;
  const reducirMovimiento = useReducedMotion();
  // D-129: resultados que llegaron con la pantalla sin foco: se abren al volver.
  const porAbrir = useRef<(() => void) | null>(null);
  // RN-27: mientras esperan, la foto en memoria tiene el mismo plazo que en la pantalla de resultados.
  const vigilanciaPorAbrir = useRef<(() => void) | null>(null);
  useEffect(() => () => vigilanciaPorAbrir.current?.(), []);
  const conFoco = useRef(true);
  // T10.80: señal visible de cada captura (junto con la háptica), para quien sostiene el teléfono.
  const [fotoTomada, setFotoTomada] = useState(0);
  // Sube tras un fallo de captura para que el escaneo automático empiece de nuevo la pose.
  const [reinicioEscaneo, setReinicioEscaneo] = useState(0);
  // T8.35 / T8.66: un modo de flash por cámara. Trasera: flash del teléfono (off | on | auto).
  // Frontal: flash de pantalla propio (velo blanco al capturar); a la cámara nunca se le pasa
  // flash="screen" porque el nativo falla al cambiar de lado.
  const [flashTrasero, setFlashTrasero] = useState<ModoFlash>('off');
  const [flashFrontal, setFlashFrontal] = useState<ModoFlash>('off');
  const flash = lado === 'back' ? flashTrasero : flashFrontal;
  const [capturando, setCapturando] = useState(false);
  // Bloqueo inmediato: `capturando` llega tarde si el toque y el disparo automático coinciden.
  const capturaEnCurso = useRef(false);
  // T8.66: el velo blanco solo existe mientras dura la captura con la frontal encendida.
  const [veloFlash, setVeloFlash] = useState(false);
  // Resuelve la espera de los 150 ms que arranca cuando el Modal del velo ya se mostró (onShow).
  const alMostrarVelo = useRef<(() => void) | null>(null);
  const [fallaFoto, setFallaFoto] = useState(false);
  // D-76: la pose en curso y las fotos ya tomadas en este intento (archivos temporales).
  const [pose, setPose] = useState<PoseAsesor>('frente');
  const [fotos, setFotos] = useState<Partial<FotosAsesor>>({});
  // D-136: lo que se vio en cada foto al recortarla; solo en memoria.
  const [estados, setEstados] = useState<Partial<Record<PoseAsesor, EstadoFoto | null>>>({});
  // T10.84: tras frente y perfil se abre «Revisa tus fotos»; desde ahí se repite o se agrega una pose
  // y, al tomarla, se vuelve a la revisión (`desdeRevision`). El análisis solo sale de la revisión.
  const [fase, setFase] = useState<'captura' | 'revision'>('captura');
  const [desdeRevision, setDesdeRevision] = useState(false);
  // Pose de la última foto tomada (para anunciarla al lector de pantalla).
  const [poseTomada, setPoseTomada] = useState<PoseAsesor>('frente');
  const temporalesIntento = useRef<string[]>([]);
  const montado = useRef(true);
  // Número del intento en curso: sube al descartarlo o enviarlo. Una foto que llega con otro
  // número (se tomó antes de descartar) se borra sin usarse (RN-27).
  const numeroIntento = useRef(0);
  // El selector de la galería saca la app a segundo plano en Android: no es abandonar el intento.
  const eligiendoGaleria = useRef(false);
  const enfocada = useIsFocused();
  const clienteConsultas = useQueryClient();
  // D-131: solo sin barbería. `false` es la única respuesta que cierra el paso; si una lectura
  // posterior falla, se deja entrar.
  const cortes = useCortesDisponibles(!barberiaId && enfocada);
  const sinCortes = !barberiaId && cortes.data === false && !cortes.isError;
  // D-136: instrucciones de las fotos, solas la primera vez y desde el «?» de la cámara.
  const guiaFotos = useGuiaFotos(perfil?.id);
  const [ayudaAbierta, setAyudaAbierta] = useState(false);

  // D-129: abiertos los resultados, la pantalla de análisis se queda mientras entran, sin asomar la
  // cámara. Si en 1 s no perdió el foco, no queda atascada; si lo perdió, se suelta ya tapada (al
  // cambiar `enfocada` el segundo vuelve a contar, así la transición termina antes).
  useEffect(() => {
    if (!resultadosAbiertos) return;
    const espera = setTimeout(soltarAnalisis, RETENCION_RESULTADOS_MS);
    return () => clearTimeout(espera);
  }, [enfocada, resultadosAbiertos, soltarAnalisis]);

  // RN-27: un intento a medias (fotos tomadas sin enviar) se borra al salir de la pantalla, al
  // perder el foco (otra pestaña) o al pasar la app a segundo plano.
  const descartarIntento = useCallback(() => {
    numeroIntento.current += 1;
    borrarTemporales(temporalesIntento.current);
    temporalesIntento.current = [];
    setPose('frente');
    setFotos({});
    setEstados({});
    setFase('captura');
    setDesdeRevision(false);
  }, []);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      borrarTemporales(temporalesIntento.current);
      temporalesIntento.current = [];
    };
  }, []);

  // Al perder el foco: el estado del intento vuelve a la foto de frente (ajuste durante el render)
  // y el efecto borra los archivos.
  const [enfocadaAntes, setEnfocadaAntes] = useState(enfocada);
  if (enfocada !== enfocadaAntes) {
    setEnfocadaAntes(enfocada);
    if (!enfocada) {
      setPose('frente');
      setFotos({});
      setEstados({});
      setFase('captura');
      setDesdeRevision(false);
      // T8.35: la cámara se desmonta sin foco; al volver se monta de nuevo y avisa cuando está lista.
      setCamaraLista(false);
      setVeloFlash(false);
      setAyudaAbierta(false);
    } else {
      // D-129: al volver de los resultados se ve el inicio de la cámara.
      soltarAnalisis();
    }
  }
  const reiniciarConsulta = consulta.reset;
  useEffect(() => {
    conFoco.current = enfocada;
    if (enfocada) {
      vigilanciaPorAbrir.current?.();
      vigilanciaPorAbrir.current = null;
      porAbrir.current?.();
      porAbrir.current = null;
      return;
    }
    numeroIntento.current += 1;
    borrarTemporales(temporalesIntento.current);
    temporalesIntento.current = [];
    // D-129: si la pantalla pierde el foco mientras analiza, se cancela y se borran las fotos.
    if (analisisCancelable()) {
      descartarAnalisis();
      reiniciarConsulta();
    }
  }, [analisisCancelable, descartarAnalisis, enfocada, reiniciarConsulta]);

  useEffect(() => {
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'background' && !eligiendoGaleria.current) descartarIntento();
    });
    return () => suscripcion.remove();
  }, [descartarIntento]);

  // IA-07: el contador puede venir de otro punto o de ayer; se pide de nuevo al entrar.
  useEffect(() => {
    void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
  }, [clienteConsultas]);

  // RN-27, RN-IA-B: al desmontar el asesor desde una barbería se descarta la foto en memoria.
  useEffect(() => {
    if (!enPestana) return descartarFotoAsesor;
    return undefined;
  }, [enPestana]);

  const hayAvisoCamara =
    fallaFoto ||
    (consulta.isError &&
      !(
        consulta.error instanceof ErrorApi &&
        (consulta.error.codigo === 'IMAGEN_NO_VALIDA' ||
          consulta.error.codigo === 'LIMITE_IA_ALCANZADO')
      ));

  useEffect(() => {
    if (hayAvisoCamara) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [hayAvisoCamara]);

  const vista = vistaDe(
    analisis.fase,
    consulta.error,
    Boolean(consulta.data?.sinCoincidencias),
    sinCortes,
  );
  const enCaptura =
    !noEncontrada &&
    Boolean(perfil?.consentimientoIaEn) &&
    vista === 'camara' &&
    fase === 'captura';
  // D-136: la cámara no se abre hasta haber visto las instrucciones.
  const camaraVisible = enCaptura && guiaFotos.vista === true;
  const conInstrucciones = enCaptura && guiaFotos.vista === false;
  const modo = camaraVisible ? 'oscuro' : tema.modo;
  const colores = paletas[modo];
  const enRevision =
    !noEncontrada &&
    Boolean(perfil?.consentimientoIaEn) &&
    vista === 'camara' &&
    fase === 'revision' &&
    Boolean(fotos.frente);
  // D-127, D-129: la cámara, la revisión, el análisis y su error usan toda la pantalla, sin el menú.
  const pantallaCompleta =
    camaraVisible || conInstrucciones || enRevision || vista === 'analizando' || vista === 'fallo';
  useOcultarMenu(enPestana && pantallaCompleta);
  const pestanaPrevia = usePestanaPrevia();

  if (!perfil) return <PantallaCarga />;
  // Solo la primera vez: un reintento posterior no quita lo que ya está en pantalla.
  if (!barberiaId && cortes.isLoading && cortes.errorUpdateCount === 0) return <PantallaCarga />;
  // D-136: se espera a saber si ya se vieron las instrucciones; es una lectura local.
  if (enCaptura && guiaFotos.vista === null) return <PantallaCarga />;

  const cerrar = () =>
    frenar(() => (router.canGoBack() ? router.back() : router.replace(EXPLORAR)));
  const conConsentimiento = perfil.consentimientoIaEn !== null;
  const espacioInferior =
    enPestana && !pantallaCompleta ? margenNav : margenes.bottom + espacios.espacio4;

  const aceptar = () => {
    if (!acepta || consentimiento.isPending) return;
    consentimiento.mutate(true, {
      onSuccess: () => haptica.exito(),
      onError: () => haptica.error(),
    });
  };

  const reiniciarIntento = () => {
    setFase('captura');
    setDesdeRevision(false);
    setPose('frente');
    setFotos({});
    setEstados({});
    setCamaraLista(false);
    setLado('front');
  };

  // D-102: si el consentimiento dejó de ser vigente, el perfil se pide de nuevo y vuelve la pantalla
  // de consentimiento.
  const alFallarConsulta = (error: unknown) => {
    haptica.error();
    if (error instanceof ErrorApi && error.codigo === 'CONSENTIMIENTO_IA_REQUERIDO') {
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
    }
    // D-131: la última barbería dejó de ofrecer cortes entre la entrada y el envío.
    if (error instanceof ErrorApi && error.codigo === 'SIN_CORTES_DISPONIBLES') {
      clienteConsultas.setQueryData(CLAVE_CORTES_DISPONIBLES, false);
      // Si luego vuelve a haber cortes, este error no debe reaparecer.
      consulta.reset();
    }
  };

  // RN-27: desde el envío las fotos son del intento de análisis, que las borra al terminar.
  const enviar = (tomadas: Partial<FotosAsesor>) => {
    const { frente, perfil: deperfil, nuca } = tomadas;
    if (!frente || analisis.enCurso()) return;
    const envio: FotosAsesor = {
      frente,
      ...(deperfil ? { perfil: deperfil } : {}),
      ...(nuca ? { nuca } : {}),
    };
    temporalesIntento.current = [];
    numeroIntento.current += 1;
    reiniciarIntento();
    setFallaFoto(false);
    // D-129: con resultados, se ven los pasos completos antes de abrirlos.
    const pausa = (datos: { sinCoincidencias: boolean }) =>
      datos.sinCoincidencias || reducirMovimiento ? 0 : PAUSA_RESULTADO_MS;
    const abrirResultados = (abrir: () => void) => {
      const alAbrir = () => {
        haptica.exito();
        // Antes de abrir: si la navegación falla, el segundo de espera suelta la pantalla igual.
        marcarAbiertos();
        abrir();
      };
      // Sin foco no se empuja nada encima de la otra pantalla.
      if (conFoco.current) alAbrir();
      else {
        porAbrir.current = alAbrir;
        vigilanciaPorAbrir.current = vigilarSegundoPlano();
        // La espera puede ser larga: el rostro pintado se suelta ya.
        quitarFoto();
      }
      return true;
    };
    if (barberiaId) {
      analisis.enviar(envio, {
        consultar: consultaBarberia.mutateAsync,
        pausa,
        alResponder: (datos) => {
          if (datos.sinCoincidencias) {
            haptica.error();
            return false;
          }
          return abrirResultados(() => {
            router.push({
              pathname: '/(cliente)/barberias/[id]/asesor/recomendaciones',
              params: { id: barberiaId },
            });
            consultaBarberia.reset();
          });
        },
        alFallar: alFallarConsulta,
      });
      return;
    }
    analisis.enviar(envio, {
      consultar: consultaApp.mutateAsync,
      pausa,
      alResponder: (datos) => {
        if (datos.sinCoincidencias) {
          haptica.error();
          return false;
        }
        return abrirResultados(() => {
          router.push('/(cliente)/asesor/recomendaciones');
          consultaApp.reset();
        });
      },
      alFallar: alFallarConsulta,
    });
  };

  // T10.84: del frente se pasa solo al perfil; al terminar el perfil se abre la revisión.
  const pasarA = (siguiente: PoseAsesor) => {
    setPose(siguiente);
  };

  // Abre «Revisa tus fotos»: la cámara se desmonta y al volver a una pose se monta de nuevo.
  const irARevision = () => {
    setFase('revision');
    setDesdeRevision(false);
    setCamaraLista(false);
    setFallaFoto(false);
  };

  // Vuelve a la cámara para repetir o agregar una pose desde la revisión. La nuca la toma otra
  // persona con la trasera (tocando el botón); frente y lado se escanean con la frontal.
  const irACapturar = (destino: PoseAsesor) => {
    if (capturaEnCurso.current) return;
    setFase('captura');
    setDesdeRevision(true);
    setPose(destino);
    setCamaraLista(false);
    setFallaFoto(false);
    setLado(destino === 'nuca' ? 'back' : 'front');
    setReinicioEscaneo((n) => n + 1);
  };

  // D-133: frente y lado se recortan a cabeza y hombros; la nuca no tiene rostro que buscar. Una
  // foto de un intento ya descartado no se recorta: `registrarFoto` la borra.
  const recortarSiHaceFalta = (
    uri: string,
    destino: PoseAsesor,
    numero: number,
  ): Promise<FotoRecortada> =>
    destino === 'nuca' || !montado.current || numero !== numeroIntento.current
      ? Promise.resolve({ uri, estado: null })
      : recortarACabeza(uri, temporalesIntento);

  // Devuelve si la foto entró en el intento; una que llega tarde se borra y devuelve false. Una foto
  // nueva de una pose que ya existía reemplaza solo esa y borra el archivo anterior.
  const registrarFoto = (
    { uri, estado }: FotoRecortada,
    numero: number,
    destino: PoseAsesor = pose,
    aRevision: boolean = desdeRevision,
  ): boolean => {
    // RN-27: una foto que llega después de salir de la pantalla o de descartar el intento se
    // borra sin usarse.
    if (!montado.current || numero !== numeroIntento.current) {
      borrarTemporales([uri]);
      return false;
    }
    const anterior = fotos[destino];
    if (anterior) {
      borrarTemporales([anterior]);
      temporalesIntento.current = temporalesIntento.current.filter((otra) => otra !== anterior);
    }
    temporalesIntento.current.push(uri);
    setFotos({ ...fotos, [destino]: uri });
    setEstados((previos) => ({ ...previos, [destino]: estado }));
    setPoseTomada(destino);
    if (aRevision || destino !== 'frente') irARevision();
    else pasarA('perfil');
    return true;
  };

  const quitarNuca = () => {
    if (capturaEnCurso.current) return;
    haptica.toque();
    const nuca = fotos.nuca;
    if (!nuca) return;
    borrarTemporales([nuca]);
    temporalesIntento.current = temporalesIntento.current.filter((otra) => otra !== nuca);
    setFotos({ frente: fotos.frente, ...(fotos.perfil ? { perfil: fotos.perfil } : {}) });
  };

  // Devuelve true solo si la foto entró en el intento.
  const tomarYRegistrar = async (automatica: boolean): Promise<boolean> => {
    if (!camara.current || !camaraLista || consulta.isPending || eligiendoGaleria.current) {
      return false;
    }
    // A medio lado la persona se guía por la vibración: tras el toque de «en posición», lo siguiente
    // que siente es el de la foto tomada.
    if (!(automatica && esMedioLado(pose, lado === 'back'))) haptica.toque();
    setCapturando(true);
    const numero = numeroIntento.current;
    try {
      // T8.66: flash de pantalla propio con la frontal: velo blanco, esperar a que el Modal ya se
      // haya mostrado (onShow) y 150 ms más para que la cara se ilumine; recién entonces se toma.
      if (lado === 'front' && flashFrontal === 'on') {
        setVeloFlash(true);
        await esperarVeloVisible();
        if (!montado.current || !camara.current) return false;
      }
      const foto = await camara.current.tomarFoto();
      // El velo solo ilumina la toma: no se queda mientras se recorta.
      setVeloFlash(false);
      if (!foto?.uri) {
        // Como en el `catch`: si ya se salió de ese intento, no se avisa.
        if (numero !== numeroIntento.current) return false;
        setFallaFoto(true);
        haptica.error();
        return false;
      }
      const entro = registrarFoto(await recortarSiHaceFalta(foto.uri, pose, numero), numero);
      // T10.80: cada foto que entra da háptica y una señal visible clara, con cualquier cámara.
      if (entro) {
        haptica.exito();
        setFotoTomada((n) => n + 1);
      }
      return entro;
    } catch {
      // Si se perdió el foco durante la captura, la cámara la rechaza al desmontarse: no es un
      // fallo del usuario y no se avisa.
      if (numero !== numeroIntento.current) return false;
      setFallaFoto(true);
      haptica.error();
      return false;
    } finally {
      // El velo se quita apenas termina la toma, también si falló.
      setVeloFlash(false);
      setCapturando(false);
    }
  };

  // Lo llaman el botón y la captura automática. Si no entra ninguna foto (falló, llegó tarde o la
  // cámara no estaba lista), la guía empieza de nuevo la pose.
  const capturar = async (automatica = false) => {
    if (capturaEnCurso.current) return;
    capturaEnCurso.current = true;
    let entro = false;
    try {
      entro = await tomarYRegistrar(automatica);
    } finally {
      capturaEnCurso.current = false;
    }
    progreso.set(0);
    if (!entro && montado.current) setReinicioEscaneo((n) => n + 1);
  };

  // Espera a que el velo ya esté en pantalla (onShow del Modal) y luego TIEMPO_ILUMINAR_MS. Si
  // onShow no llegara, TOPE_VELO_MS evita dejar la captura colgada.
  const esperarVeloVisible = () =>
    new Promise<void>((resolver) => {
      let tope: ReturnType<typeof setTimeout> | undefined;
      const iluminar = () => {
        clearTimeout(tope);
        alMostrarVelo.current = null;
        setTimeout(resolver, TIEMPO_ILUMINAR_MS);
      };
      tope = setTimeout(iluminar, TOPE_VELO_MS);
      alMostrarVelo.current = iluminar;
    });

  // `destino` y `aRevision` los fija la revisión al agregar o repetir una pose desde la galería.
  const elegirGaleria = async (destino: PoseAsesor = pose, aRevision: boolean = desdeRevision) => {
    if (capturaEnCurso.current || analisis.enCurso() || eligiendoGaleria.current) return;
    haptica.toque();
    eligiendoGaleria.current = true;
    const numero = numeroIntento.current;
    try {
      const eleccion = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
        exif: false,
      }).finally(() => {
        eligiendoGaleria.current = false;
      });
      const foto = eleccion.canceled ? undefined : eleccion.assets[0];
      if (!foto) return;
      // Mientras se recorta no entra otra foto (D-133).
      capturaEnCurso.current = true;
      setCapturando(true);
      try {
        const recortada = await recortarSiHaceFalta(foto.uri, destino, numero);
        if (registrarFoto(recortada, numero, destino, aRevision)) {
          // Desde «foto no válida»: con una foto nueva se limpia el error y sigue el flujo normal.
          consulta.reset();
          setFallaFoto(false);
          haptica.exito();
          setFotoTomada((n) => n + 1);
        }
      } finally {
        capturaEnCurso.current = false;
        setCapturando(false);
      }
    } catch {
      setFallaFoto(true);
      haptica.error();
    }
  };

  const otraFoto = () => {
    haptica.toque();
    setFallaFoto(false);
    // Sube el número del intento: una captura en curso no entra en el intento nuevo (RN-27).
    descartarAnalisis();
    descartarIntento();
    reiniciarIntento();
    consulta.reset();
  };

  const irAExplorar = () => frenar(() => router.push(EXPLORAR));
  const reservar = () => {
    if (!barberiaId) {
      irAExplorar();
      return;
    }
    frenar(() =>
      router.push(rutaPaso('servicio', { barberiaId, servicioId: null, barberoId: null })),
    );
  };
  const volverBarberia = () => {
    if (!barberiaId) {
      irAExplorar();
      return;
    }
    frenar(() =>
      router.dismissTo({ pathname: '/(cliente)/barberias/[id]', params: { id: barberiaId } }),
    );
  };

  // La X del encabezado y el botón atrás del teléfono (D-127).
  const salir = () => {
    // D-129: mientras analiza, «atrás» cancela y vuelve al inicio de la cámara. Con la respuesta
    // ya recibida no hay nada que cancelar.
    if (analisis.fase.tipo === 'analizando') {
      if (!analisis.fase.listo) otraFoto();
      return;
    }
    // Repitiendo o agregando una foto: se vuelve a la revisión sin perder las demás.
    if (camaraVisible && desdeRevision && fotos.frente) {
      // RN-27: una foto que siga en curso ya no entra.
      numeroIntento.current += 1;
      irARevision();
      return;
    }
    // RN-27: se borran las fotos del intento sin preguntar.
    descartarAnalisis();
    descartarIntento();
    consulta.reset();
    if (!barberiaId) {
      const previa = pestanaPrevia();
      router.navigate(
        previa === 'citas' || previa === 'perfil' ? RUTAS_PESTANA[previa] : RUTAS_PESTANA.explorar,
      );
      return;
    }
    // La misma pantalla que ya estaba abierta (con su pestaña y su servicio), no una copia.
    if (router.canGoBack()) frenar(() => router.back());
    else
      frenar(() =>
        router.replace({ pathname: '/(cliente)/barberias/[id]', params: { id: barberiaId } }),
      );
  };

  const alternar = () => {
    haptica.toque();
    setAcepta((actual) => !actual);
  };

  const marco = (
    contenido: ReactNode,
    acciones?: ReactNode,
    opciones: {
      subtitulo?: string;
      soloCerrar?: boolean;
      fijo?: boolean;
      // Encabezado de la cámara: paso activo, o null si solo va el nombre de la foto.
      pasos?: 1 | 2 | null;
      // También en la pestaña hay X (cámara y revisión).
      salida?: boolean;
      // D-129: analizando, solo el título: sin X, subtítulo ni distintivo.
      soloTitulo?: boolean;
      // D-136: solo el título, con la X: sin subtítulo, barbería ni «Estilos para ti».
      sinSubtitulo?: boolean;
      // D-136: «?» de la cámara, que vuelve a abrir las instrucciones.
      ayuda?: boolean;
    } = {},
  ) => (
    <ForzarModo modo={modo}>
      {camaraVisible && enfocada ? <StatusBar style="light" /> : null}
      {pantallaCompleta && enfocada ? <AtrasDelTelefono alPulsar={salir} /> : null}
      <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]} testID="asesor">
        {enPestana ? <SubirAlInicio referencia={scrollRef} /> : null}
        <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
          {opciones.soloTitulo || (enPestana && !opciones.salida) ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.cerrar}
              onPress={() => {
                haptica.toque();
                if (noEncontrada) cerrar();
                else salir();
              }}
              style={[estilos.cerrar, { backgroundColor: colores.colorSuperficie }]}
              testID="boton-cerrar-asesor"
            >
              <Icono nombre="cerrar" color={colores.colorTinta} tamano={20} />
            </Pressable>
          )}
          {opciones.soloCerrar && !enPestana ? null : (
            <>
              <View style={estilos.titulo}>
                <Text
                  accessibilityRole="header"
                  numberOfLines={1}
                  style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
                >
                  {t.titulo}
                </Text>
                {opciones.soloTitulo || opciones.sinSubtitulo ? null : opciones.subtitulo ? (
                  <Text
                    numberOfLines={1}
                    style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                    testID="subtitulo-asesor"
                  >
                    {opciones.subtitulo}
                  </Text>
                ) : nombreBarberia ? (
                  <Text
                    numberOfLines={1}
                    style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                    testID="nombre-barberia"
                  >
                    {nombreBarberia}
                  </Text>
                ) : !barberiaId ? (
                  <Text
                    numberOfLines={1}
                    style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                    testID="subtitulo-asesor-app"
                  >
                    {t.subtituloApp}
                  </Text>
                ) : null}
                {opciones.pasos !== undefined ? <BarrasPaso activa={opciones.pasos} /> : null}
              </View>
              {opciones.ayuda ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.instrucciones.abrir}
                  accessibilityState={{ disabled: capturando }}
                  disabled={capturando}
                  onPress={() => {
                    // Con una foto en camino se espera a que entre.
                    if (capturaEnCurso.current) return;
                    haptica.toque();
                    setAyudaAbierta(true);
                  }}
                  style={[estilos.cerrar, { backgroundColor: colores.colorSuperficie }]}
                  testID="boton-ayuda-fotos"
                >
                  <Icono nombre="ayuda" color={colores.colorTinta} tamano={20} />
                </Pressable>
              ) : null}
              {opciones.soloTitulo || opciones.pasos !== undefined ? null : (
                <View
                  style={[
                    estilos.insignia,
                    { backgroundColor: conAlfa(colores.colorAcento, ALFA_INSIGNIA) },
                  ]}
                >
                  <Icono nombre="destello" color={colores.colorAcentoTexto} tamano={14} />
                  <Text style={[tipografia.ayudaFuerte, { color: colores.colorAcentoTexto }]}>
                    {t.ia}
                  </Text>
                </View>
              )}
            </>
          )}
        </View>
        {opciones.fijo ? (
          // T10.83: la etapa de cámara no se desplaza; la vista previa ocupa el espacio libre.
          <View style={estilos.cuerpoFijo} testID="cuerpo-camara">
            {contenido}
          </View>
        ) : (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={[
              estilos.contenido,
              !acciones ? { paddingBottom: espacioInferior } : null,
            ]}
          >
            {contenido}
          </ScrollView>
        )}
        {acciones ? (
          <View
            style={[
              estilos.acciones,
              opciones.fijo && estilos.accionesFijas,
              { paddingBottom: espacioInferior },
            ]}
            testID="acciones-asesor"
          >
            {acciones}
          </View>
        ) : null}
      </View>
    </ForzarModo>
  );

  if (noEncontrada) {
    return marco(
      <Entrada>
        <EstadoVacio
          icono="tienda"
          titulo={textos.detalleBarberia.noDisponibleTitulo}
          mensaje={textos.detalleBarberia.noDisponible}
          etiquetaAccion={textos.volver}
          alAccionar={cerrar}
          tipoAccion="secundario"
          testID="asesor-barberia-no-disponible"
        />
      </Entrada>,
    );
  }

  const pantallaLimite = () => {
    // D-102, D-128: tope diario, con el número que envía la API.
    return marco(
      <EstadoAsesor
        icono="reloj"
        titulo={t.limiteTitulo}
        mensaje={t.limite(perfil.limitesIa?.analisisDiarios)}
        testID="asesor-limite"
      />,
      barberiaId ? (
        <>
          <Boton etiqueta={t.reservarCita} alPresionar={reservar} testID="boton-reservar" />
          <Boton
            etiqueta={t.volverBarberia}
            tipo="secundario"
            alPresionar={volverBarberia}
            testID="boton-volver-barberia"
          />
        </>
      ) : (
        <Boton
          etiqueta={t.explorarBarberias}
          alPresionar={irAExplorar}
          testID="boton-explorar-barberias"
        />
      ),
      { soloCerrar: true },
    );
  };

  // D-128: sin simulaciones (o con la bandera apagada) no se dice que el análisis usa una.
  const textoDeLimites = textoLimites(perfil.limitesIa, {
    simulacion: simulacionDisponibleRecordada(),
    usaUna: perfil.pruebasIaRestantes > 0,
  });

  const privacidad = (
    <Entrada indice={2}>
      <View
        style={[estilos.privacidad, { backgroundColor: colores.colorSuperficie }]}
        testID="aviso-privacidad"
      >
        <Icono nombre="escudo" color={colores.colorExito} tamano={20} />
        <Text
          style={[tipografia.detalle, estilos.flexible, { color: colores.colorTextoSecundario }]}
        >
          {t.privacidad}
        </Text>
      </View>
    </Entrada>
  );

  if (vista === 'sinCortes') {
    return marco(
      <EstadoAsesor
        icono="tijera"
        titulo={t.sinCortesTitulo}
        mensaje={t.sinCortes}
        testID="asesor-sin-cortes"
      />,
      <Boton
        etiqueta={t.explorarBarberias}
        alPresionar={irAExplorar}
        testID="boton-explorar-barberias"
      />,
      { soloCerrar: true },
    );
  }

  if (conConsentimiento) {
    const nombreMostrar = nombreBarberia ?? t.estaBarberia;

    if (analisis.fase.tipo === 'analizando') {
      const { fotos: enviadas, enviada, listo, sinFoto } = analisis.fase;
      const [rasgos, cabello, cortesDe] = barberiaId
        ? t.pasosAnalisis(nombreMostrar)
        : t.pasosAnalisisApp;
      return marco(
        <PantallaAnalizando
          enviada={enviada}
          foto={sinFoto ? null : enviadas.frente}
          fotoLado={sinFoto ? null : (enviadas.perfil ?? null)}
          listo={listo}
          // D-136: con foto de lado, el segundo paso mira también el corte que ya lleva.
          pasos={[rasgos, enviadas.perfil ? t.pasoCabelloYCorte : cabello, cortesDe]}
        />,
        <Boton
          etiqueta={t.cancelarAnalisis}
          tipo="textoNeutro"
          alPresionar={otraFoto}
          deshabilitado={listo}
          testID="boton-cancelar-analisis"
        />,
        { soloTitulo: true },
      );
    }

    if (vista === 'noValida') {
      return marco(
        <>
          <Entrada indice={0}>
            <TituloDestacado tramos={[t.descubre[0], { texto: t.descubre[1] }]} />
          </Entrada>
          <Entrada indice={1}>
            <Aviso mensaje={t.fotoNoValida} testID="asesor-foto-no-valida" />
          </Entrada>
          <Entrada indice={2}>
            <View style={estilos.consejos}>
              <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
                {t.buenaFoto.toUpperCase()}
              </Text>
              {t.consejosFoto.map((consejo, indice) => (
                <View key={consejo} style={estilos.consejo}>
                  <View
                    style={[estilos.iconoConsejo, { backgroundColor: colores.colorSuperficie }]}
                  >
                    <Icono
                      nombre={ICONOS_CONSEJO[indice] ?? 'check'}
                      color={colores.colorTinta}
                      tamano={18}
                    />
                  </View>
                  <Text style={[tipografia.textoChicoMedio, { color: colores.colorTinta }]}>
                    {consejo}
                  </Text>
                </View>
              ))}
            </View>
          </Entrada>
          {privacidad}
        </>,
        <>
          <Boton etiqueta={t.tomarSelfie} alPresionar={otraFoto} testID="boton-tomar-selfie" />
          <Boton
            etiqueta={t.elegirGaleria}
            tipo="secundario"
            alPresionar={() => void elegirGaleria()}
            testID="boton-elegir-galeria"
          />
        </>,
      );
    }

    if (vista === 'limite') return pantallaLimite();

    if (vista === 'sinCoincidencias') {
      return marco(
        <EstadoAsesor
          icono="tijera"
          titulo={t.sinCoincidenciasTitulo}
          mensaje={barberiaId ? t.sinCoincidencias : t.sinCoincidenciasApp}
          testID="asesor-sin-coincidencias"
        />,
        barberiaId ? (
          <>
            <Boton etiqueta={t.reservarCita} alPresionar={reservar} testID="boton-reservar" />
            <Boton
              etiqueta={t.otraFoto}
              tipo="secundario"
              alPresionar={otraFoto}
              testID="boton-otra-foto"
            />
          </>
        ) : (
          <>
            <Boton etiqueta={t.otraFoto} alPresionar={otraFoto} testID="boton-otra-foto" />
            <Boton
              etiqueta={t.explorarBarberias}
              tipo="secundario"
              alPresionar={irAExplorar}
              testID="boton-explorar-barberias"
            />
          </>
        ),
        { soloCerrar: true },
      );
    }

    // D-129: error con salida. Con las fotos guardadas, «Intentar de nuevo» reenvía las mismas.
    if (analisis.fase.tipo === 'fallo') {
      const { fallo, fotos: guardadas } = analisis.fase;
      const { titulo, mensaje } = textoDelFallo(fallo);
      return marco(
        <EstadoAsesor
          icono={fallo.causa === 'tope' ? 'reloj' : 'alerta'}
          error={fallo.causa !== 'tope'}
          titulo={titulo}
          mensaje={mensaje}
          testID="asesor-error-analisis"
        />,
        fallo.causa === 'tope' ? (
          <Boton etiqueta={t.entendido} alPresionar={salir} testID="boton-entendido" />
        ) : (
          <>
            {guardadas ? (
              <Boton
                etiqueta={t.intentarDeNuevo}
                alPresionar={() => enviar(guardadas)}
                testID="boton-reintentar"
              />
            ) : null}
            <Boton
              etiqueta={t.tomarOtrasFotos}
              tipo={guardadas ? 'secundario' : 'primario'}
              alPresionar={otraFoto}
              testID="boton-otras-fotos"
            />
          </>
        ),
        { soloCerrar: true, salida: true },
      );
    }

    // T10.84: «Revisa tus fotos». Sin la cámara montada; si no cabe, desplazamiento normal.
    if (fase === 'revision' && fotos.frente) {
      return marco(
        <RevisionFotos
          alAgregar={(destino, origen) => {
            if (origen === 'galeria') void elegirGaleria(destino, true);
            else irACapturar(destino);
          }}
          alQuitarNuca={quitarNuca}
          alRepetir={irACapturar}
          estados={estados}
          fotos={fotos}
        />,
        <AccionesRevision
          simulaciones={perfil.pruebasIaRestantes}
          renuevaEn={perfil.renuevaEn}
          limites={perfil.limitesIa}
          alAnalizar={() => {
            // Mientras se consulta, tocar otra vez enviaría dos veces (dos consultas del mes).
            if (consulta.isPending || !enLinea || capturaEnCurso.current) return;
            haptica.toque();
            enviar(fotos);
          }}
          enLinea={enLinea}
          ocupado={capturando}
        />,
        { sinSubtitulo: true, salida: true },
      );
    }

    if (conInstrucciones) {
      return marco(
        <ContenidoInstrucciones />,
        <Boton
          etiqueta={t.entendido}
          alPresionar={() => {
            haptica.toque();
            guiaFotos.marcarVista();
          }}
          testID="boton-entendido-instrucciones"
        />,
        { sinSubtitulo: true, salida: true },
      );
    }

    const conPermiso = hasPermission;
    // D-103: escaneo automático con la frontal o la trasera en frente y lado; la nuca y las cámaras
    // sin análisis solo capturan al tocar el botón.
    const escaneoAutomatico = conPermiso && pose !== 'nuca' && !sinAnalisis;
    // D-136: con las instrucciones abiertas no se dispara; al cerrarlas, la cuenta empieza de cero.
    const escaneoActivo =
      escaneoAutomatico &&
      camaraLista &&
      !capturando &&
      !veloFlash &&
      !consulta.isPending &&
      !ayudaAbierta;
    const avisoError = fallaFoto
      ? t.errorFoto
      : consulta.isError
        ? consulta.error instanceof ErrorApi
          ? mensajeDeError(consulta.error)
          : t.errorFoto
        : null;
    // Avisos importantes (error al tomar la foto o al analizar): en una hoja inferior para que se
    // lean completos, sin mover la vista previa ni los controles.
    if (!avisoError && avisoCerrado) setAvisoCerrado(false);
    const medidas = espacioCamara ? medidasVista(espacioCamara) : null;
    // «Paso X de 2» solo en el recorrido normal: con la nuca o al repetir va el nombre de la foto.
    const paso = desdeRevision || pose === 'nuca' ? null : pose === 'frente' ? 1 : 2;
    const nombrePose = t.poses[pose].nombre;
    // «Revisar mis fotos» no es un atajo para saltarse la foto de lado: sale a los 10 s sin captura
    // (o enseguida sin permiso de cámara o si esta no puede escanear) y con la de frente ya tomada.
    const puedeRevisar =
      pose === 'perfil' &&
      !desdeRevision &&
      Boolean(fotos.frente) &&
      (ofrecerRevisar || sinAnalisis || !conPermiso);
    const apoyo = lineaDeApoyo({
      pose,
      trasera: lado === 'back',
      sinAnalisis,
      indicacion: indicacionGuia,
      conFlash: flash !== 'off',
      simulaciones: perfil.pruebasIaRestantes,
    });
    const medirEspacio = (evento: LayoutChangeEvent) => {
      const { width, height } = evento.nativeEvent.layout;
      setEspacioCamara((actual) =>
        actual && actual.ancho === width && actual.alto === height
          ? actual
          : { ancho: width, alto: height },
      );
    };
    return marco(
      <>
        <View onLayout={medirEspacio} style={estilos.espacioCamara} testID="espacio-camara">
          <Entrada indice={0}>
            <View
              style={[
                estilos.camara,
                medidas
                  ? { width: medidas.ancho, height: medidas.alto }
                  : { width: '100%', aspectRatio: PROPORCION_CAMARA },
                { backgroundColor: colores.colorSuperficie },
              ]}
              testID="vista-camara"
            >
              {conPermiso ? (
                <>
                  {/* T8.35 / T8.66: una sola cámara que solo cambia de lado (montar otra en Android
                    arranca antes de que la anterior suelte el hardware y deja la vista en negro).
                    El flash nativo solo se usa con la trasera; con la frontal el flash de pantalla es
                    el velo blanco de abajo. D-103: react-native-vision-camera con detector de rostro. */}
                  {enfocada ? (
                    <CamaraEscaneo
                      ref={camara}
                      accessibilityLabel={t.poses[pose].camara}
                      alDetener={alDetenerCamara}
                      alSinAnalisis={alSinAnalisis}
                      alIniciar={alIniciarCamara}
                      escaneo={escaneoAutomatico}
                      flash={lado === 'back' ? flashTrasero : 'off'}
                      lado={lado}
                      testID="camara-asesor"
                    />
                  ) : null}
                  {escaneoAutomatico ? (
                    <GuiaEscaneo
                      key={`${pose}-${lado}`}
                      reinicio={reinicioEscaneo}
                      activo={escaneoActivo}
                      progreso={progreso}
                      alDisparar={() => void capturar(true)}
                      alOfrecerRevisar={setOfrecerRevisar}
                      alCambiarIndicacion={setIndicacionGuia}
                      panel={panelDesarrollo}
                      trasera={lado === 'back'}
                      pose={pose}
                    />
                  ) : (
                    <GuiaPose pose={pose} />
                  )}
                  <SenalFotoTomada disparo={fotoTomada} pose={poseTomada} />
                  <BotonFlash
                    modo={flash}
                    pista={lado === 'back' ? t.pistaFlash : t.pistaFlashFrontal}
                    alPresionar={() => {
                      haptica.toque();
                      if (lado === 'back') setFlashTrasero(SIGUIENTE_FLASH_TRASERO[flash]);
                      else setFlashFrontal(SIGUIENTE_FLASH_FRONTAL[flash]);
                    }}
                  />
                  {/* T8.66: flash de pantalla de la frontal. Solo existe durante la captura. Modal para
                    cubrir también barra de estado, de navegación y pestañas; sin animación (un fade
                    retrasaría la iluminación y respeta "reducir movimiento" por construcción). */}
                  <Modal
                    visible={veloFlash}
                    transparent
                    animationType="none"
                    statusBarTranslucent
                    navigationBarTranslucent
                    onShow={() => alMostrarVelo.current?.()}
                    onRequestClose={() => undefined}
                    testID="velo-flash"
                  >
                    <View style={estilos.veloFlash} />
                  </Modal>
                </>
              ) : (
                <View style={estilos.permiso} testID="asesor-permiso-camara">
                  <TituloDestacado tramos={[t.permisoTitulo[0], { texto: t.permisoTitulo[1] }]} />
                  <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                    {!canRequestPermission ? t.permisoBloqueado : t.permiso}
                  </Text>
                  {!canRequestPermission ? null : (
                    <Boton
                      etiqueta={t.permitirCamara}
                      tipo="secundario"
                      alPresionar={() => void requestPermission()}
                      testID="boton-permitir-camara"
                    />
                  )}
                </View>
              )}
            </View>
          </Entrada>
        </View>
        <InstruccionesSobreCamara
          alCerrar={() => {
            setAyudaAbierta(false);
            setReinicioEscaneo((n) => n + 1);
          }}
          modo={tema.modo}
          visible={ayudaAbierta}
        />
        <HojaInferior
          visible={Boolean(avisoError) && !avisoCerrado}
          alCerrar={() => setAvisoCerrado(true)}
          etiquetaCerrar={t.entendido}
          testID="hoja-aviso-asesor"
        >
          {avisoError ? <Aviso mensaje={avisoError} testID="aviso-asesor" /> : null}
          <Boton
            etiqueta={t.entendido}
            tipo="secundario"
            alPresionar={() => setAvisoCerrado(true)}
            testID="boton-entendido-aviso"
          />
        </HojaInferior>
      </>,
      <>
        {/* T10.83: zona de controles de alto fijo. La instrucción y la línea de apoyo tienen su espacio
            reservado (con la fuente grande del sistema), así que cambiar o desaparecer no mueve nada. */}
        <View
          style={[estilos.zonaTexto, { height: altoMensajeGuia(fontScale) }]}
          testID="zona-mensaje"
        >
          {!conPermiso ? null : pose === 'nuca' ? (
            <Text
              numberOfLines={2}
              style={[tipografia.textoChicoFuerte, estilos.centrado, { color: colores.colorTinta }]}
              testID="ayuda-nuca"
            >
              {t.nucaInstruccion}
            </Text>
          ) : (
            <MensajeGuia
              alto={altoMensajeGuia(fontScale)}
              alPulsarLargo={() => setPanelDesarrollo((actual) => !actual)}
              indicacion={
                (escaneoAutomatico ? indicacionGuia : null) ??
                // En selfie de lado la instrucción de partida es girar.
                (esMedioLado(pose, lado === 'back') ? 'girarLado' : 'sinRostro')
              }
              pose={pose}
              trasera={lado === 'back'}
            />
          )}
        </View>
        <View
          style={[estilos.zonaTexto, { height: altoLineaApoyo(fontScale) }]}
          testID="zona-apoyo"
        >
          {puedeRevisar ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.revision.revisar}
              accessibilityState={{ disabled: capturando }}
              disabled={capturando}
              onPress={() => {
                // Con una foto en camino se espera: ella misma abre la revisión.
                if (capturaEnCurso.current) return;
                haptica.toque();
                irARevision();
              }}
              style={estilos.enlace}
              testID="boton-ir-a-revision"
            >
              <Text
                numberOfLines={2}
                style={[tipografia.ayudaFuerte, estilos.enlaceTexto, { color: colores.colorTinta }]}
              >
                {t.revision.revisar}
              </Text>
            </Pressable>
          ) : conPermiso ? (
            <Text
              accessibilityLabel={
                sinAnalisis && pose !== 'nuca' ? t.escaneo.sinAnalisis : undefined
              }
              numberOfLines={2}
              style={[tipografia.ayuda, estilos.centrado, { color: colores.colorTextoSecundario }]}
              testID="linea-apoyo"
            >
              {apoyo}
            </Text>
          ) : null}
        </View>
        {/* D-127: el escudo pegado a su texto, centrados como un solo bloque. */}
        <View style={estilos.sinGuardar} testID="fotos-no-se-guardan">
          <Icono nombre="escudo" color={colores.colorExito} tamano={14} />
          <Text
            style={[
              tipografia.ayuda,
              estilos.encogible,
              estilos.centrado,
              { color: colores.colorTextoSecundario },
            ]}
            testID="texto-fotos-no-se-guardan"
          >
            {t.fotosNoSeGuardan}
          </Text>
        </View>
        <View style={estilos.controles}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.abrirGaleria}
            accessibilityState={{ disabled: capturando }}
            disabled={capturando}
            onPress={() => void elegirGaleria()}
            style={[
              estilos.lateral,
              { backgroundColor: colores.colorSuperficie },
              capturando && estilos.inactivo,
            ]}
            testID="boton-galeria"
          >
            <Icono nombre="imagen" color={colores.colorTinta} tamano={22} />
          </Pressable>
          <Disparador
            alPresionar={() => void capturar()}
            deshabilitado={!conPermiso || capturando}
            progreso={progreso}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.girarCamara}
            accessibilityState={{ disabled: !conPermiso || capturando }}
            disabled={!conPermiso || capturando}
            onPress={() => {
              // T8.66: no se gira la cámara en medio de una captura (velo y toma en curso).
              if (capturaEnCurso.current) return;
              haptica.toque();
              setCamaraLista(false);
              setLado((actual) => (actual === 'front' ? 'back' : 'front'));
            }}
            style={[
              estilos.lateral,
              { backgroundColor: colores.colorSuperficie },
              !conPermiso && estilos.inactivo,
            ]}
            testID="boton-girar-camara"
          >
            <Icono nombre="girarCamara" color={colores.colorTinta} tamano={22} />
          </Pressable>
        </View>
      </>,
      {
        subtitulo: paso ? t.pasoDe(paso, nombrePose) : nombrePose,
        fijo: true,
        pasos: paso,
        salida: true,
        ayuda: true,
      },
    );
  }

  return marco(
    <>
      <Entrada indice={0}>
        <Muestra />
      </Entrada>
      <Entrada indice={1}>
        <View style={estilos.encabezadoDescubre}>
          <TituloDestacado tramos={[t.descubre[0], { texto: t.descubre[1] }]} />
          <ContadorSimulaciones
            restantes={perfil.pruebasIaRestantes}
            limite={perfil.limitesIa?.simulacionesMensuales}
          />
          {textoDeLimites ? (
            <Text
              style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
              testID="limites-asesor"
            >
              {textoDeLimites}
            </Text>
          ) : null}
        </View>
      </Entrada>
      {privacidad}
      <Entrada indice={3}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={t.acepto}
          accessibilityHint={t.pistaAcepto}
          accessibilityState={{ checked: acepta, disabled: consentimiento.isPending }}
          disabled={consentimiento.isPending}
          onPress={alternar}
          style={estilos.consentimiento}
          testID="casilla-consentimiento"
        >
          <View
            style={[
              estilos.casilla,
              acepta
                ? { backgroundColor: colores.colorPrimario, borderColor: colores.colorPrimario }
                : { borderColor: colores.colorTextoSecundario },
            ]}
          >
            {acepta ? (
              <Icono nombre="check" color={colores.colorSobrePrimario} tamano={14} />
            ) : null}
          </View>
          <Text
            style={[tipografia.textoChicoFuerte, estilos.flexible, { color: colores.colorTinta }]}
          >
            {t.acepto}
          </Text>
        </Pressable>
      </Entrada>
      {consentimiento.isError ? (
        <Aviso mensaje={mensajeDeError(consentimiento.error)} testID="aviso-consentimiento" />
      ) : null}
    </>,
    <>
      <NotaSinConexion />
      <Boton
        etiqueta={t.tomarSelfie}
        deshabilitado={!enLinea || !acepta}
        cargando={consentimiento.isPending}
        etiquetaEnCurso={textos.enCurso.guardando}
        alPresionar={aceptar}
        testID="boton-tomar-selfie"
      />
      <Boton
        etiqueta={t.elegirGaleria}
        tipo="secundario"
        deshabilitado={!enLinea || !acepta || consentimiento.isPending}
        alPresionar={aceptar}
        testID="boton-elegir-galeria"
      />
    </>,
  );
}

const ICONOS_CONSEJO: readonly NombreIcono[] = ['usuario', 'camara', 'tijera'];

function ContadorSimulaciones({ restantes, limite }: { restantes: number; limite?: number }) {
  const { colores } = useTema();
  const texto = t.simulacionesRestantes(restantes);
  // D-128: tantas rayas como el límite de la API; sin él (perfil sin conexión), solo el texto.
  const rayas = limite ? Math.max(limite, restantes) : 0;
  return (
    <View
      accessible
      accessibilityLabel={texto}
      style={estilos.contador}
      testID="contador-simulaciones"
    >
      {Array.from({ length: rayas }, (_, indice) => (
        <View
          key={indice}
          style={[
            estilos.raya,
            { backgroundColor: indice < restantes ? colores.colorAcento : colores.colorBorde },
          ]}
        />
      ))}
      <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>{texto}</Text>
    </View>
  );
}

// El botón atrás del teléfono hace lo mismo que la X. Una hoja o la foto en grande son Modal y se
// cierran antes: Android les entrega el «atrás» a ellas.
function AtrasDelTelefono({ alPulsar }: { alPulsar: () => void }) {
  useEffect(() => {
    const suscripcion = BackHandler.addEventListener('hardwareBackPress', () => {
      alPulsar();
      return true;
    });
    return () => suscripcion.remove();
  }, [alPulsar]);
  return null;
}

function EstadoAsesor({
  icono,
  titulo,
  mensaje,
  error = false,
  testID,
}: {
  icono: NombreIcono;
  titulo: readonly [string, string];
  mensaje: string;
  error?: boolean;
  testID: string;
}) {
  const { colores } = useTema();
  return (
    <EstadoVacio
      ilustracion={
        <Entrada indice={0}>
          <View style={[estilos.anillo, { borderColor: colores.colorBorde }]}>
            <View
              style={[
                estilos.circulo,
                {
                  backgroundColor: error
                    ? conAlfa(colores.colorPrimario, ALFA_CIRCULO_ERROR)
                    : colores.colorSuperficie,
                },
              ]}
            >
              <Icono
                nombre={icono}
                color={error ? colores.colorError : colores.colorAcento}
                tamano={44}
              />
            </View>
          </View>
        </Entrada>
      }
      titulo={
        <Entrada indice={1}>
          <TituloDestacado tramos={[titulo[0], { texto: titulo[1] }]} />
        </Entrada>
      }
      mensaje={mensaje}
      estilo={estilos.estadoIa}
      testID={testID}
    />
  );
}

function Muestra() {
  const { colores } = useTema();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t.descripcionMuestra}
      style={[estilos.muestra, { backgroundColor: colores.colorSuperficie }]}
    >
      <View
        pointerEvents="none"
        style={[estilos.guia, { borderColor: conAlfa(colores.colorAcento, ALFA_GUIA) }]}
      />
      <View
        style={[estilos.etiqueta, estilos.etiquetaArriba, { backgroundColor: colores.colorFondo }]}
      >
        <Text style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}>
          {t.muestraRostro}
        </Text>
      </View>
      <View
        style={[
          estilos.etiqueta,
          estilos.etiquetaAbajo,
          { backgroundColor: colores.colorAcentoTexto },
        ]}
      >
        <Icono nombre="destello" color={colores.colorFondo} tamano={12} />
        <Text style={[tipografia.ayudaFuerte, { color: colores.colorFondo }]}>
          {t.muestraCorte}
        </Text>
      </View>
    </View>
  );
}

// T10.80: tras cada foto que entra, una señal grande y clara (un visto y «Foto tomada») durante un
// instante. Sirve sobre todo a quien sostiene el teléfono con la trasera y no ve la cara de quien posa.
const DURACION_SENAL_MS = 1200;

function SenalFotoTomada({ disparo, pose }: { disparo: number; pose: PoseAsesor }) {
  const { colores } = useTema();
  const [visible, setVisible] = useState(false);
  // Ajuste durante el render: un disparo nuevo muestra la señal (sin efecto que cambie estado).
  const [ultimoDisparo, setUltimoDisparo] = useState(disparo);
  if (disparo !== ultimoDisparo) {
    setUltimoDisparo(disparo);
    setVisible(disparo > 0);
  }
  useEffect(() => {
    if (!visible) return undefined;
    const temporizador = setTimeout(() => setVisible(false), DURACION_SENAL_MS);
    return () => clearTimeout(temporizador);
  }, [visible, disparo]);
  if (!visible) return null;
  return (
    <View pointerEvents="none" style={estilos.senalCaptura}>
      <View
        accessibilityLabel={t.revision.tomada(t.revision.fotoDe[pose])}
        accessibilityLiveRegion="assertive"
        style={[estilos.senalCirculo, { backgroundColor: colores.colorExito }]}
        testID="senal-foto-tomada"
      >
        <Icono nombre="check" color={colores.colorSobrePrimario} tamano={44} />
        <Text style={[tipografia.ayudaFuerte, { color: colores.colorSobrePrimario }]}>
          {t.escaneo.fotoTomada}
        </Text>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  senalCaptura: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  senalCirculo: {
    alignItems: 'center',
    borderRadius: 80,
    gap: espacios.espacioIcono,
    height: 160,
    justifyContent: 'center',
    width: 160,
  },
  veloFlash: { flex: 1, backgroundColor: BLANCO_FLASH, opacity: 1 },
  pantalla: { flex: 1 },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
  },
  cerrar: {
    alignItems: 'center',
    borderRadius: TAMANO_CERRAR / 2,
    height: TAMANO_CERRAR,
    justifyContent: 'center',
    width: TAMANO_CERRAR,
  },
  titulo: { flex: 1 },
  insignia: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    flexDirection: 'row',
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
  },
  contenido: {
    gap: espacios.espacioOpcion,
    paddingHorizontal: espacios.espacio5,
    paddingVertical: espacios.espacio4,
  },
  contador: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  raya: { borderRadius: RAYA.alto / 2, height: RAYA.alto, width: RAYA.ancho },
  muestra: { borderRadius: radios.radioPestana, height: ALTO_MUESTRA, overflow: 'hidden' },
  guia: {
    alignSelf: 'center',
    borderRadius: GUIA.ancho / 2,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    height: GUIA.alto,
    position: 'absolute',
    top: GUIA.arriba,
    width: GUIA.ancho,
  },
  etiqueta: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    left: espacios.espacio3,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
    position: 'absolute',
  },
  etiquetaArriba: { top: espacios.espacioOpcion },
  etiquetaAbajo: { bottom: espacios.espacioOpcion },
  encabezadoDescubre: { gap: espacios.espacio2 },
  privacidad: {
    alignItems: 'flex-start',
    borderRadius: radios.radioTarjeta,
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio3,
  },
  flexible: { flex: 1 },
  consentimiento: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: TAMANO_CERRAR,
  },
  casilla: {
    alignItems: 'center',
    borderRadius: radios.radioChico,
    borderWidth: 1.5,
    height: TAMANO_CASILLA,
    justifyContent: 'center',
    width: TAMANO_CASILLA,
  },
  acciones: { gap: espacios.espacio3, paddingHorizontal: espacios.espacio4 },
  accionesFijas: { gap: SEPARACION_ZONA },
  // Etapa de cámara fija: el cuerpo no se desplaza y la vista previa se acomoda en el espacio libre.
  cuerpoFijo: {
    flex: 1,
    paddingHorizontal: espacios.espacio5,
    paddingVertical: espacios.espacio2,
  },
  espacioCamara: { alignItems: 'center', flex: 1, justifyContent: 'center', overflow: 'hidden' },
  camara: { borderRadius: radios.radioPestana, overflow: 'hidden' },
  zonaTexto: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  enlace: { justifyContent: 'center', minHeight: ALTO_ENLACE_MINIMO },
  enlaceTexto: { textAlign: 'center', textDecorationLine: 'underline' },
  permiso: {
    flex: 1,
    gap: espacios.espacio3,
    justifyContent: 'center',
    padding: espacios.espacio5,
  },
  sinGuardar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    justifyContent: 'center',
  },
  encogible: { flexShrink: 1 },
  controles: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: espacios.espacio4,
  },
  lateral: {
    alignItems: 'center',
    borderRadius: TAMANO_LATERAL / 2,
    height: TAMANO_LATERAL,
    justifyContent: 'center',
    width: TAMANO_LATERAL,
  },
  inactivo: { opacity: 0.5 },
  consejos: { gap: espacios.espacio3 },
  consejo: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  iconoConsejo: {
    alignItems: 'center',
    borderRadius: radios.radioChico,
    height: TAMANO_CONSEJO,
    justifyContent: 'center',
    width: TAMANO_CONSEJO,
  },
  estadoIa: { alignItems: 'center', gap: espacios.espacio5, paddingTop: espacios.espacio6 },
  anillo: {
    alignItems: 'center',
    borderRadius: TAMANO_ANILLO / 2,
    borderStyle: 'dotted',
    borderWidth: 1.5,
    height: TAMANO_ANILLO,
    justifyContent: 'center',
    width: TAMANO_ANILLO,
  },
  circulo: {
    alignItems: 'center',
    borderRadius: TAMANO_CIRCULO / 2,
    height: TAMANO_CIRCULO,
    justifyContent: 'center',
    width: TAMANO_CIRCULO,
  },
  centrado: { textAlign: 'center' },
});
