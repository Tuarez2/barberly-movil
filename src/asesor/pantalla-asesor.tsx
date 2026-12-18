// Pantalla compartida del asesor de estilo (App 2.0: 73:665, 58:135, 73:791, 73:716, 74:726,
// 74:705, 74:753; T5.2, T5.4, T5.8, T5.12, T8.34; D-48 a D-50, D-76).
// Captura guiada (D-76): frente → perfil (con "Omitir") → nuca (opcional, sugiere la cámara
// trasera o la galería). Las fotos de un intento solo viven como archivos temporales hasta que se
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
  type LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useCameraPermission } from 'react-native-vision-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  borrarTemporales,
  type FotosAsesor,
  type PoseAsesor,
  useCambiarConsentimientoIa,
  useConsultarEstilo,
  useConsultarEstiloApp,
} from '@/api/asesor';
import { ErrorApi } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import { CamaraEscaneo, type CamaraEscaneoRef } from '@/asesor/escaneo/camara-escaneo';
import {
  altoFilaEnlaces,
  ALTO_ENLACE_MINIMO,
  altoMensajeGuia,
  type Medidas,
  SEPARACION_ZONA,
  medidasVista,
} from '@/asesor/escaneo/distribucion';
import { GuiaEscaneo } from '@/asesor/escaneo/guia-escaneo';
import type { Indicacion } from '@/asesor/escaneo/logica';
import { MensajeGuia } from '@/asesor/escaneo/mensaje-guia';
import { ASPECTO_VISTA } from '@/asesor/escaneo/vista';
import { descartarFotoAsesor } from '@/asesor/foto-asesor';
import { AccionesRevision, FotoTemporal, RevisionFotos } from '@/asesor/revision-fotos';
import { renovacionDe, ZONA_LIMITE_IA } from '@/asesor/pruebatelo';
import { SiluetaPose } from '@/asesor/silueta-pose';
import { AnalisisAsesor } from '@/componentes/analisis-asesor';
import { Aviso } from '@/componentes/aviso';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { useAvisarCamaraVisible, useMargenNavFlotante } from '@/componentes/marco-nav-flotante';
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
import { diaMesLocal } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.asesor;
const EXPLORAR = '/(cliente)/(pestanas)/explorar';

const TAMANO_CERRAR = 44;
const ALTO_MUESTRA = 232;
const GUIA = { ancho: 120, alto: 160, arriba: 22 } as const;
const TAMANO_CASILLA = 24;
const ALFA_INSIGNIA = 0.18;
const ALFA_GUIA = 0.7;
const PROPORCION_CAMARA = ASPECTO_VISTA;
const ESQUINA = 28;
const GROSOR_ESQUINA = 3;
const TAMANO_DISPARADOR = 76;
const TAMANO_INTERIOR = 64;
const TAMANO_LATERAL = 48;
// Miniaturas de la tira de fotos tomadas (T10.84).
const TAMANO_TIRA = { ancho: 36, alto: 48 } as const;
// Objetivo táctil mínimo del botón de flash (expo-pantallas: ≥ 44 pt).
const ALTO_FLASH = 44;
const TAMANO_PUNTO_VIVO = 8;
const ALFA_VELO_CAMARA = 0.55;
const TAMANO_CIRCULO = 144;
const TAMANO_ANILLO = 172;
const ALFA_CIRCULO_ERROR = 0.22;
const TAMANO_CONSEJO = 36;
// D-102: el contador visible son las simulaciones del mes (6 rayas); el análisis no tiene contador.
const SIMULACIONES_MENSUALES = 6;
type ModoFlash = 'off' | 'on' | 'auto';
// Flash de pantalla de la frontal: luz física, no tema. Debe ser blanco puro en claro y oscuro,
// por eso es una constante propia y no un token de color.
const BLANCO_FLASH = '#FFFFFF';
// Tiempo que se espera, ya mostrado el velo, para que la cara se ilumine antes de tomar la foto.
const TIEMPO_ILUMINAR_MS = 150;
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

type Vista = 'camara' | 'analizando' | 'noValida' | 'limite' | 'sinCoincidencias' | 'noDisponible';

function vistaDe(pendiente: boolean, error: unknown, sinCoincidencias: boolean): Vista {
  if (pendiente) return 'analizando';
  if (sinCoincidencias) return 'sinCoincidencias';
  if (error instanceof ErrorApi) {
    if (error.codigo === 'IMAGEN_NO_VALIDA') return 'noValida';
    if (error.codigo === 'LIMITE_IA_ALCANZADO') return 'limite';
    if (error.codigo === 'IA_NO_DISPONIBLE') return 'noDisponible';
  }
  return 'camara';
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
  // D-103: a los 20 s sin captura el cliente pasa al modo manual (disparador); vale para todo el intento.
  const [modoManual, setModoManual] = useState(false);
  // D-103: la cámara no aceptó ninguna combinación con análisis (frontal de gama baja): modo manual con aviso.
  // Se lleva por lado: la trasera puede aceptar el análisis aunque la frontal no.
  // T10.82: a los 20 s sin captura la guía pide ofrecer «Tomar las fotos manualmente»; el enlace va
  // fuera de la vista previa para no tapar la cara.
  const [ofrecerManual, setOfrecerManual] = useState(false);
  // T10.83: indicación de la guía (el mensaje vive en la zona fija bajo la cámara) y panel de desarrollo.
  const [indicacionGuia, setIndicacionGuia] = useState<Indicacion | null>(null);
  const [panelDesarrollo, setPanelDesarrollo] = useState(false);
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
  // T8.66: el velo blanco solo existe mientras dura la captura con la frontal encendida.
  const [veloFlash, setVeloFlash] = useState(false);
  // Resuelve la espera de los 150 ms que arranca cuando el Modal del velo ya se mostró (onShow).
  const alMostrarVelo = useRef<(() => void) | null>(null);
  const [fallaFoto, setFallaFoto] = useState(false);
  // D-76: la pose en curso y las fotos ya tomadas en este intento (archivos temporales).
  const [pose, setPose] = useState<PoseAsesor>('frente');
  const [fotos, setFotos] = useState<Partial<FotosAsesor>>({});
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

  // RN-27: un intento a medias (fotos tomadas sin enviar) se borra al salir de la pantalla, al
  // perder el foco (otra pestaña) o al pasar la app a segundo plano.
  const descartarIntento = useCallback(() => {
    numeroIntento.current += 1;
    borrarTemporales(temporalesIntento.current);
    temporalesIntento.current = [];
    setPose('frente');
    setFotos({});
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
      setFase('captura');
      setDesdeRevision(false);
      // T8.35: la cámara se desmonta sin foco; al volver se monta de nuevo y avisa cuando está lista.
      setCamaraLista(false);
      setVeloFlash(false);
    }
  }
  useEffect(() => {
    if (enfocada) return;
    numeroIntento.current += 1;
    borrarTemporales(temporalesIntento.current);
    temporalesIntento.current = [];
  }, [enfocada]);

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
          consulta.error.codigo === 'LIMITE_IA_ALCANZADO' ||
          consulta.error.codigo === 'IA_NO_DISPONIBLE')
      ));

  useEffect(() => {
    if (hayAvisoCamara) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [hayAvisoCamara]);

  const vista = vistaDe(
    consulta.isPending,
    consulta.error,
    Boolean(consulta.data?.sinCoincidencias),
  );
  const camaraVisible =
    !noEncontrada &&
    Boolean(perfil?.consentimientoIaEn) &&
    vista === 'camara' &&
    fase === 'captura';
  const modo = camaraVisible ? 'oscuro' : tema.modo;
  const colores = paletas[modo];
  // Sin mirar el foco: al volver a la pestaña la barra ya está del color de la cámara.
  useAvisarCamaraVisible(enPestana && camaraVisible);

  if (!perfil) return <PantallaCarga />;

  const cerrar = () => (router.canGoBack() ? router.back() : router.replace(EXPLORAR));
  const conConsentimiento = perfil.consentimientoIaEn !== null;
  const espacioInferior = enPestana ? margenNav : margenes.bottom + espacios.espacio4;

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
    setModoManual(false);
    setFotos({});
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
  };

  // RN-27: las fotos van de los archivos temporales a la API; el hook los borra en finally.
  const enviar = (tomadas: Partial<FotosAsesor>) => {
    const { frente, perfil: deperfil, nuca } = tomadas;
    if (!frente) return;
    const envio: FotosAsesor = {
      frente,
      ...(deperfil ? { perfil: deperfil } : {}),
      ...(nuca ? { nuca } : {}),
    };
    temporalesIntento.current = [];
    numeroIntento.current += 1;
    reiniciarIntento();
    setFallaFoto(false);
    if (barberiaId) {
      consultaBarberia.mutate(envio, {
        onSuccess: (datos) => {
          if (datos.sinCoincidencias) {
            haptica.error();
            return;
          }
          haptica.exito();
          router.push({
            pathname: '/(cliente)/barberias/[id]/asesor/recomendaciones',
            params: { id: barberiaId },
          });
          consultaBarberia.reset();
        },
        onError: alFallarConsulta,
      });
      return;
    }
    consultaApp.mutate(envio, {
      onSuccess: (datos) => {
        if (datos.sinCoincidencias) {
          haptica.error();
          return;
        }
        haptica.exito();
        router.push('/(cliente)/asesor/recomendaciones');
        consultaApp.reset();
      },
      onError: alFallarConsulta,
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
    setModoManual(false);
    setCamaraLista(false);
    setFallaFoto(false);
  };

  // Vuelve a la cámara para repetir o agregar una pose desde la revisión. La nuca la toma otra
  // persona con la trasera (manual); frente y perfil se escanean con la frontal.
  const irACapturar = (destino: PoseAsesor) => {
    setFase('captura');
    setDesdeRevision(true);
    setPose(destino);
    setModoManual(false);
    setCamaraLista(false);
    setFallaFoto(false);
    setLado(destino === 'nuca' ? 'back' : 'front');
    setReinicioEscaneo((n) => n + 1);
  };

  // Devuelve si la foto entró en el intento; una que llega tarde se borra y devuelve false. Una foto
  // nueva de una pose que ya existía reemplaza solo esa y borra el archivo anterior.
  const registrarFoto = (
    uri: string,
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
    setPoseTomada(destino);
    if (aRevision || destino !== 'frente') irARevision();
    else pasarA('perfil');
    return true;
  };

  // La revisión se cancela: se borran las fotos y no se consulta nada (no descuenta).
  const cancelarRevision = () => {
    haptica.toque();
    descartarIntento();
    reiniciarIntento();
  };

  const quitarNuca = () => {
    haptica.toque();
    const nuca = fotos.nuca;
    if (!nuca) return;
    borrarTemporales([nuca]);
    temporalesIntento.current = temporalesIntento.current.filter((otra) => otra !== nuca);
    setFotos({ frente: fotos.frente, ...(fotos.perfil ? { perfil: fotos.perfil } : {}) });
  };

  // Devuelve true solo si la foto entró en el intento: la guía automática usa el false para volver a
  // empezar la pose en vez de quedarse en «¡Listo!».
  const capturar = async (): Promise<boolean> => {
    if (
      !camara.current ||
      !camaraLista ||
      capturando ||
      consulta.isPending ||
      eligiendoGaleria.current
    )
      return false;
    haptica.toque();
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
      if (!foto?.uri) {
        setFallaFoto(true);
        haptica.error();
        return false;
      }
      const entro = registrarFoto(foto.uri, numero);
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

  // Captura pedida por el escaneo automático: si no entra ninguna foto (falló, llegó tarde o la
  // cámara no estaba lista), la guía empieza de nuevo la pose.
  const dispararDesdeGuia = async () => {
    const entro = await capturar();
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
    if (capturando || consulta.isPending || eligiendoGaleria.current) return;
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
      if (foto && registrarFoto(foto.uri, numero, destino, aRevision)) {
        haptica.exito();
        setFotoTomada((n) => n + 1);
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
    descartarIntento();
    reiniciarIntento();
    consulta.reset();
  };

  const irAExplorar = () => router.push(EXPLORAR);
  const reservar = () => {
    if (!barberiaId) {
      irAExplorar();
      return;
    }
    router.push(rutaPaso('servicio', { barberiaId, servicioId: null, barberoId: null }));
  };
  const volverBarberia = () => {
    if (!barberiaId) {
      irAExplorar();
      return;
    }
    router.dismissTo({ pathname: '/(cliente)/barberias/[id]', params: { id: barberiaId } });
  };

  const alternar = () => {
    haptica.toque();
    setAcepta((actual) => !actual);
  };

  const marco = (
    contenido: ReactNode,
    acciones?: ReactNode,
    opciones: { subtitulo?: string; soloCerrar?: boolean; fijo?: boolean } = {},
  ) => (
    <ForzarModo modo={modo}>
      {camaraVisible && enfocada ? <StatusBar style="light" /> : null}
      <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]} testID="asesor">
        {enPestana ? <SubirAlInicio referencia={scrollRef} /> : null}
        <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
          {enPestana ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.cerrar}
              onPress={() => {
                haptica.toque();
                cerrar();
              }}
              style={[estilos.cerrar, { backgroundColor: colores.colorSuperficie }]}
              testID="boton-cerrar-asesor"
            >
              <View style={estilos.equis}>
                <Icono nombre="mas" color={colores.colorTinta} tamano={20} />
              </View>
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
                {opciones.subtitulo ? (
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
              </View>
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
    // D-102: tope antiabuso diario; la hora de renovación llega solo en el error.
    const renuevaEn = renovacionDe(consulta.error);
    return marco(
      <EstadoAsesor
        icono="reloj"
        titulo={t.limiteTitulo}
        mensaje={renuevaEn ? t.limite(diaMesLocal(renuevaEn, ZONA_LIMITE_IA)) : t.limiteSinHora}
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

  if (conConsentimiento) {
    const nombreMostrar = nombreBarberia ?? t.estaBarberia;

    if (vista === 'analizando') {
      return marco(
        <Entrada>
          <AnalisisAsesor
            titulo={t.analizando}
            detalle={t.analizandoDetalle}
            pasos={barberiaId ? t.pasosAnalisis(nombreMostrar) : t.pasosAnalisisApp}
            etiquetaPaso={{
              hecho: t.pasoHecho,
              enCurso: t.pasoEnCurso,
              pendiente: t.pasoPendiente,
            }}
          />
        </Entrada>,
        undefined,
        { subtitulo: t.pasoAnalisis },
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

    if (vista === 'noDisponible') {
      return marco(
        <EstadoAsesor
          icono="alerta"
          error
          titulo={t.noDisponibleTitulo}
          mensaje={t.noDisponible}
          testID="asesor-no-disponible"
        />,
        <>
          <Boton etiqueta={t.reintentar} alPresionar={otraFoto} testID="boton-reintentar" />
          <Boton
            etiqueta={barberiaId ? t.volverBarberia : t.explorarBarberias}
            tipo="secundario"
            alPresionar={barberiaId ? volverBarberia : irAExplorar}
            testID={barberiaId ? 'boton-volver-barberia' : 'boton-explorar-barberias'}
          />
        </>,
        { soloCerrar: true },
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
          fotos={fotos}
        />,
        <AccionesRevision
          alAnalizar={() => {
            // Mientras se consulta, tocar otra vez enviaría dos veces (dos consultas del mes).
            if (consulta.isPending || !enLinea) return;
            haptica.toque();
            enviar(fotos);
          }}
          alCancelar={cancelarRevision}
          enLinea={enLinea}
        />,
        { subtitulo: t.revision.subtitulo },
      );
    }

    const conPermiso = hasPermission;
    // D-103: escaneo automático con la frontal o la trasera en frente y perfil; la nuca y el modo
    // manual usan el disparador.
    const escaneoAutomatico = conPermiso && pose !== 'nuca' && !modoManual && !sinAnalisis;
    const escaneoActivo =
      escaneoAutomatico && camaraLista && !capturando && !veloFlash && !consulta.isPending;
    const avisoError = fallaFoto
      ? t.errorFoto
      : consulta.isError
        ? consulta.error instanceof ErrorApi
          ? mensajeDeError(consulta.error)
          : t.errorFoto
        : null;
    // Avisos importantes (error al tomar la foto, límite, sin conexión): en una hoja inferior para que
    // se lean completos, sin mover la vista previa ni los controles.
    const mensajeHoja = avisoError ?? (!enLinea ? t.sinConexionCamara : null);
    if (!mensajeHoja && avisoCerrado) setAvisoCerrado(false);
    const medidas = espacioCamara ? medidasVista(espacioCamara) : null;
    // «Revisar mis fotos» en el paso del perfil sale junto a «Tomar las fotos manualmente» (a los 20 s
    // sin captura), o ya en modo manual: no es un atajo para saltarse el perfil.
    const puedeRevisarYa = ofrecerManual || modoManual || sinAnalisis;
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
                  <GuiaEncuadre
                    pose={pose}
                    conPista={!escaneoAutomatico}
                    conSilueta={!escaneoAutomatico}
                  />
                  <SenalFotoTomada disparo={fotoTomada} pose={poseTomada} />
                  {escaneoAutomatico ? (
                    <GuiaEscaneo
                      key={`${pose}-${lado}`}
                      reinicio={reinicioEscaneo}
                      activo={escaneoActivo}
                      disparo={fotoTomada}
                      alDisparar={() => void dispararDesdeGuia()}
                      alElegirManual={() => setModoManual(true)}
                      alOfrecerManual={setOfrecerManual}
                      alCambiarIndicacion={setIndicacionGuia}
                      panel={panelDesarrollo}
                      trasera={lado === 'back'}
                      pose={pose}
                    />
                  ) : null}
                  <View
                    pointerEvents="none"
                    style={[
                      estilos.contadorCamara,
                      { backgroundColor: conAlfa(colores.colorFondo, ALFA_VELO_CAMARA) },
                    ]}
                  >
                    <ContadorSimulaciones restantes={perfil.pruebasIaRestantes} compacto />
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.flashEtiqueta(t.flash[flash])}
                    accessibilityHint={lado === 'back' ? t.pistaFlash : t.pistaFlashFrontal}
                    onPress={() => {
                      haptica.toque();
                      if (lado === 'back') setFlashTrasero(SIGUIENTE_FLASH_TRASERO[flash]);
                      else setFlashFrontal(SIGUIENTE_FLASH_FRONTAL[flash]);
                    }}
                    style={[
                      estilos.flash,
                      { backgroundColor: conAlfa(colores.colorFondo, ALFA_VELO_CAMARA) },
                    ]}
                    testID="boton-flash"
                  >
                    <Icono
                      nombre={flash === 'off' ? 'flashApagado' : 'flash'}
                      color={colores.colorTinta}
                      tamano={18}
                    />
                    <Text style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}>
                      {t.flash[flash]}
                    </Text>
                  </Pressable>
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
        <HojaInferior
          visible={Boolean(mensajeHoja) && !avisoCerrado}
          alCerrar={() => setAvisoCerrado(true)}
          etiquetaCerrar={t.entendido}
          testID="hoja-aviso-asesor"
        >
          {mensajeHoja ? (
            <Aviso
              mensaje={mensajeHoja}
              testID={avisoError ? 'aviso-asesor' : 'aviso-sin-conexion-asesor'}
            />
          ) : null}
          <Boton
            etiqueta={t.entendido}
            tipo="secundario"
            alPresionar={() => setAvisoCerrado(true)}
            testID="boton-entendido-aviso"
          />
        </HojaInferior>
      </>,
      <>
        {/* T10.83: zona de controles de alto fijo. El mensaje de la guía y los enlaces tienen su espacio
            reservado (con la fuente grande del sistema), así que aparecer o desaparecer no mueve nada. */}
        <View
          style={[estilos.zonaMensaje, { height: altoMensajeGuia(fontScale) }]}
          testID="zona-mensaje"
        >
          {pose === 'nuca' ? (
            <Text
              numberOfLines={2}
              style={[
                tipografia.textoChicoFuerte,
                estilos.centrado,
                { color: colores.colorTextoSecundario },
              ]}
              testID="ayuda-nuca"
            >
              {t.ayudaNuca}
            </Text>
          ) : sinAnalisis ? (
            <Text
              accessibilityLabel={t.escaneo.sinAnalisis}
              numberOfLines={2}
              style={[
                tipografia.textoChicoFuerte,
                estilos.centrado,
                { color: colores.colorTextoSecundario },
              ]}
              testID="aviso-escaneo-manual"
            >
              {t.escaneo.sinAnalisisCorto}
            </Text>
          ) : escaneoAutomatico ? (
            <MensajeGuia
              alto={altoMensajeGuia(fontScale)}
              alElegirManual={() => setModoManual(true)}
              alPulsarLargo={() => setPanelDesarrollo((actual) => !actual)}
              indicacion={indicacionGuia ?? 'sinRostro'}
              trasera={lado === 'back'}
            />
          ) : (
            <Text
              numberOfLines={2}
              style={[
                tipografia.textoChicoFuerte,
                estilos.centrado,
                { color: colores.colorTextoSecundario },
              ]}
              testID="consejos-pose"
            >
              {t.poses[pose].consejos.join(' · ')}
            </Text>
          )}
        </View>
        <View
          style={[estilos.filaEnlaces, { height: altoFilaEnlaces(fontScale) }]}
          testID="fila-enlaces"
        >
          <View style={estilos.enlaceManual}>
            {escaneoAutomatico && ofrecerManual ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.escaneo.manual}
                accessibilityHint={t.escaneo.pistaManual}
                onPress={() => {
                  haptica.toque();
                  setModoManual(true);
                }}
                style={estilos.enlace}
                testID="boton-escaneo-manual"
              >
                <Text
                  numberOfLines={2}
                  style={[
                    tipografia.ayudaFuerte,
                    estilos.enlaceTexto,
                    { color: colores.colorAcentoTexto },
                  ]}
                >
                  {t.escaneo.manual}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {/* T10.84: tira con las fotos ya tomadas (archivos temporales, sin copia en disco) y el paso
              a la revisión; ya no hay «Omitir». */}
          <View style={estilos.tira} testID="tira-fotos">
            {(['frente', 'perfil', 'nuca'] as const).map((miniatura) =>
              fotos[miniatura] ? (
                <View key={miniatura} style={estilos.miniaturaTira}>
                  <FotoTemporal
                    uri={fotos[miniatura]}
                    pose={miniatura}
                    ancho={TAMANO_TIRA.ancho}
                    alto={TAMANO_TIRA.alto}
                    testID={`miniatura-tira-${miniatura}`}
                  />
                </View>
              ) : null,
            )}
            {fotos.frente && (desdeRevision || (pose === 'perfil' && puedeRevisarYa)) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={desdeRevision ? t.revision.volver : t.revision.revisar}
                onPress={() => {
                  haptica.toque();
                  irARevision();
                }}
                style={estilos.enlace}
                testID="boton-ir-a-revision"
              >
                <Text
                  numberOfLines={2}
                  style={[
                    tipografia.ayudaFuerte,
                    estilos.enlaceTexto,
                    estilos.textoDerecha,
                    { color: colores.colorAcentoTexto },
                  ]}
                >
                  {desdeRevision ? t.revision.volver : t.revision.revisar}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        {/* D-102: sobre la fila del disparador y sin recortar (dos líneas con fuente grande). */}
        <View style={estilos.seAnaliza} testID="se-analiza">
          <Icono nombre="escudo" color={colores.colorExito} tamano={14} />
          <Text
            style={[
              tipografia.ayuda,
              estilos.flexible,
              estilos.centrado,
              { color: colores.colorTextoSecundario },
            ]}
            testID="texto-se-analiza"
          >
            {t.seAnaliza}
          </Text>
        </View>
        <View style={estilos.controles}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.abrirGaleria}
            accessibilityState={{ disabled: !enLinea || capturando }}
            disabled={!enLinea || capturando}
            onPress={() => void elegirGaleria()}
            style={[
              estilos.lateral,
              { backgroundColor: colores.colorSuperficie },
              (!enLinea || capturando) && estilos.inactivo,
            ]}
            testID="boton-galeria"
          >
            <Icono nombre="imagen" color={colores.colorTinta} tamano={22} />
          </Pressable>
          {escaneoAutomatico ? (
            // Con el escaneo automático no se toca: conserva el aspecto del disparador de siempre.
            <View
              style={[estilos.disparador, { borderColor: colores.colorTinta }]}
              testID="escaneo-automatico"
            >
              <View style={[estilos.interior, { backgroundColor: colores.colorPrimario }]} />
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.capturar}
              accessibilityHint={t.pistaCapturar}
              accessibilityState={{ disabled: !enLinea || !conPermiso || capturando }}
              disabled={!enLinea || !conPermiso || capturando}
              onPress={() => void capturar()}
              style={[
                estilos.disparador,
                { borderColor: colores.colorTinta },
                (!enLinea || !conPermiso) && estilos.inactivo,
              ]}
              testID="boton-capturar"
            >
              <View style={[estilos.interior, { backgroundColor: colores.colorPrimario }]} />
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.girarCamara}
            accessibilityState={{ disabled: !conPermiso || capturando }}
            disabled={!conPermiso || capturando}
            onPress={() => {
              // T8.66: no se gira la cámara en medio de una captura (velo y toma en curso).
              if (capturando) return;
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
      { subtitulo: t.poses[pose].paso, fijo: true },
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
          <ContadorSimulaciones restantes={perfil.pruebasIaRestantes} />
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

function ContadorSimulaciones({
  restantes,
  compacto = false,
}: {
  restantes: number;
  // En la cámara va solo con las rayas (el texto completo queda en accessibilityLabel).
  compacto?: boolean;
}) {
  const { colores } = useTema();
  const texto = t.simulacionesRestantes(restantes);
  const rayas = Math.max(SIMULACIONES_MENSUALES, restantes);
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
      {compacto ? null : (
        <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>{texto}</Text>
      )}
    </View>
  );
}

function GuiaEncuadre({
  pose,
  conPista = true,
  conSilueta = true,
}: {
  pose: PoseAsesor;
  conPista?: boolean;
  // D-103: durante el escaneo automático un anillo sigue al rostro y la silueta fija se retira.
  conSilueta?: boolean;
}) {
  const { colores } = useTema();
  const esquinas = [
    {
      top: espacios.espacio4,
      left: espacios.espacio4,
      borderTopWidth: GROSOR_ESQUINA,
      borderLeftWidth: GROSOR_ESQUINA,
    },
    {
      top: espacios.espacio4,
      right: espacios.espacio4,
      borderTopWidth: GROSOR_ESQUINA,
      borderRightWidth: GROSOR_ESQUINA,
    },
    {
      bottom: espacios.espacio4,
      left: espacios.espacio4,
      borderBottomWidth: GROSOR_ESQUINA,
      borderLeftWidth: GROSOR_ESQUINA,
    },
    {
      bottom: espacios.espacio4,
      right: espacios.espacio4,
      borderBottomWidth: GROSOR_ESQUINA,
      borderRightWidth: GROSOR_ESQUINA,
    },
  ] as const;
  return (
    <View pointerEvents="none" style={estilos.encuadre}>
      {esquinas.map((esquina, indice) => (
        <View
          key={indice}
          style={[estilos.esquina, esquina, { borderColor: colores.colorTinta }]}
        />
      ))}
      {conSilueta ? <SiluetaPose pose={pose} /> : null}
      {conPista ? (
        <View
          style={[
            estilos.pista,
            { backgroundColor: conAlfa(colores.colorFondo, ALFA_VELO_CAMARA) },
          ]}
        >
          <View style={[estilos.puntoVivo, { backgroundColor: colores.colorExito }]} />
          <Text style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}>
            {t.poses[pose].guia}
          </Text>
        </View>
      ) : null}
    </View>
  );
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
  equis: { transform: [{ rotate: '45deg' }] },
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
  contadorCamara: {
    borderRadius: radios.radioHora,
    left: espacios.espacio3,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
    position: 'absolute',
    top: espacios.espacio3,
  },
  zonaMensaje: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  filaEnlaces: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  enlaceManual: { flex: 1, justifyContent: 'center' },
  tira: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: espacios.espacio2 },
  miniaturaTira: { borderRadius: radios.radioChico, overflow: 'hidden' },
  textoDerecha: { textAlign: 'right' },
  enlace: { justifyContent: 'center', minHeight: ALTO_ENLACE_MINIMO },
  enlaceTexto: { textDecorationLine: 'underline' },
  encuadre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  esquina: { height: ESQUINA, position: 'absolute', width: ESQUINA },
  flash: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    minHeight: ALTO_FLASH,
    paddingHorizontal: espacios.espacioCompacto,
    position: 'absolute',
    right: espacios.espacio3,
    top: espacios.espacio3,
  },
  pista: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    bottom: espacios.espacio5,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
    position: 'absolute',
  },
  puntoVivo: {
    borderRadius: TAMANO_PUNTO_VIVO / 2,
    height: TAMANO_PUNTO_VIVO,
    width: TAMANO_PUNTO_VIVO,
  },
  permiso: {
    flex: 1,
    gap: espacios.espacio3,
    justifyContent: 'center',
    padding: espacios.espacio5,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio2,
    justifyContent: 'center',
  },
  chip: {
    borderRadius: radios.radioHora,
    borderWidth: 1,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
  },
  seAnaliza: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    justifyContent: 'center',
  },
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
  disparador: {
    alignItems: 'center',
    borderRadius: TAMANO_DISPARADOR / 2,
    borderWidth: 3,
    height: TAMANO_DISPARADOR,
    justifyContent: 'center',
    width: TAMANO_DISPARADOR,
  },
  interior: { borderRadius: TAMANO_INTERIOR / 2, height: TAMANO_INTERIOR, width: TAMANO_INTERIOR },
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
