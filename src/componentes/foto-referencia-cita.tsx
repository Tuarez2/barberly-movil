// Foto de referencia de una cita (RES-14, RN-31, CU-07 A6, D-38): el cliente elige de su galería una
// imagen para su corte; su barbero la ve en la ficha de estilo. Sin foto se muestra el recuadro
// punteado (72:838); con foto, la miniatura con Cambiar y Quitar (sin nodo propio en Figma).
// La imagen nunca se guarda en el teléfono: la galería y la compresión dejan archivos en la caché de
// la app que se borran tras subir, al cambiarla o al salir, y la de la API (URL temporal de 10 min)
// se muestra solo con caché en memoria.
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { borrarTemporales, comprimirFoto } from '@/api/asesor';
import { useQueryClient } from '@tanstack/react-query';

import {
  claveCita,
  obtenerCita,
  useQuitarFotoReferencia,
  useSubirFotoReferencia,
} from '@/api/citas';
import { urlArchivo } from '@/api/cliente';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Aviso } from './aviso';
import { Boton } from './boton';
import { HojaConfirmar } from './hoja-confirmar';
import { Esqueleto } from './esqueleto';
import { FotoReferencia } from './foto-referencia';
import { VisorFotoReferencia } from './visor-foto-referencia';

const t = textos.fotoReferencia;
const tResumen = textos.reserva.resumen;
const TAMANO_MINIATURA = 88;
const TAMANO_MINIATURA_RESUMEN = 56;
const HIT_SLOP_QUITAR = { top: 10, bottom: 10, left: 10, right: 10 };

// Foto lista para subir: el JPEG comprimido (bajo 5 MB) y los archivos temporales que dejó.
export interface FotoPreparada {
  uri: string;
  temporales: string[];
}

// Abre la galería y comprime a JPEG. null si la persona canceló; lanza si no se pudo preparar (los
// temporales que alcanzó a crear ya quedan borrados).
export async function elegirFotoReferencia(): Promise<FotoPreparada | null> {
  const temporales: string[] = [];
  try {
    const eleccion = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      exif: false,
    });
    const original = eleccion.canceled ? undefined : eleccion.assets[0];
    if (!original) return null;
    temporales.push(original.uri);
    const { uri } = await comprimirFoto(original.uri, temporales);
    return { uri, temporales };
  } catch (error) {
    borrarTemporales(temporales);
    throw error;
  }
}

export function descartarFoto(foto: FotoPreparada | null | undefined): void {
  if (foto) borrarTemporales(foto.temporales);
}

// Foto elegida que aún no sube (Resumen: la cita no existe todavía). Al cambiarla, quitarla o salir
// de la pantalla, sus temporales se borran.
export function useFotoPendiente() {
  const [foto, setFoto] = useState<FotoPreparada | null>(null);
  const actual = useRef<FotoPreparada | null>(null);
  const [fallo, setFallo] = useState(false);
  // La galería abierta: un segundo toque no la abre otra vez.
  const eligiendo = useRef(false);

  const fijar = useCallback((nueva: FotoPreparada | null) => {
    if (actual.current !== nueva) descartarFoto(actual.current);
    actual.current = nueva;
    setFoto(nueva);
  }, []);

  useEffect(() => () => descartarFoto(actual.current), []);

  const elegir = async (): Promise<boolean> => {
    if (eligiendo.current) return false;
    eligiendo.current = true;
    setFallo(false);
    try {
      const nueva = await elegirFotoReferencia();
      if (nueva) {
        fijar(nueva);
        return true;
      }
      return false;
    } catch {
      haptica.error();
      setFallo(true);
      return false;
    } finally {
      eligiendo.current = false;
    }
  };

  // Entrega la foto a quien la sube: desde aquí ya no se borra al salir.
  const soltar = () => {
    const entregada = actual.current;
    actual.current = null;
    return entregada;
  };

  return {
    foto,
    error: fallo ? t.noSePudoPreparar : null,
    elegir,
    quitar: () => {
      setFallo(false);
      fijar(null);
    },
    soltar,
  };
}

interface PropiedadesFotoReferenciaCita {
  // URI local (recién elegida) o URL temporal de la API; null sin foto.
  uri: string | null;
  alElegir: () => void;
  alQuitar: () => void;
  ocupada?: 'subiendo' | 'quitando' | null;
  deshabilitada?: boolean;
  error?: string | null;
  testID?: string;
  // Abre la foto completa (D-119): solo si no se está subiendo ni quitando; la variante «resumen» no lo usa.
  alVerCompleta?: () => void;
  // Dentro de otra tarjeta, la miniatura va sin borde ni fondo propios.
  sinMarco?: boolean;
  // Variante del Resumen Premium (D-110): botón con subtítulo y tarjeta compacta con miniatura 56.
  variante?: 'normal' | 'resumen';
}

// Vista de la foto: recuadro para agregarla o miniatura con Cambiar y Quitar.
export function FotoReferenciaCita({
  uri,
  alElegir,
  alQuitar,
  ocupada = null,
  deshabilitada = false,
  error,
  testID = 'foto-referencia',
  sinMarco = false,
  alVerCompleta,
  variante = 'normal',
}: PropiedadesFotoReferenciaCita) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const inactiva = deshabilitada || ocupada !== null;
  const esResumen = variante === 'resumen';
  const miniatura = uri ? (
    <Image
      accessibilityLabel={t.etiquetaFoto}
      source={{ uri: urlArchivo(uri) }}
      contentFit="cover"
      // Nunca en disco (RN-27 aplicada a esta foto): solo en memoria.
      cachePolicy="memory"
      transition={reducir ? 0 : movimiento.duracionBase}
      style={[estilos.miniatura, { backgroundColor: colores.colorFondo }]}
      testID={`${testID}-miniatura`}
    />
  ) : null;

  return (
    <View style={estilos.seccion}>
      {uri ? (
        esResumen ? (
          <View
            style={[
              estilos.tarjetaResumen,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
            testID={`${testID}-con-foto`}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.cambiar}
              accessibilityState={{ disabled: inactiva, busy: ocupada === 'subiendo' }}
              disabled={inactiva}
              onPress={() => {
                haptica.toque();
                alElegir();
              }}
              style={[estilos.infoResumen, inactiva && estilos.inactivo]}
              testID={`${testID}-cambiar`}
            >
              <Image
                accessibilityLabel={t.etiquetaFoto}
                source={{ uri: urlArchivo(uri) }}
                contentFit="cover"
                // Nunca en disco (RN-27 aplicada a esta foto): solo en memoria.
                cachePolicy="memory"
                transition={reducir ? 0 : movimiento.duracionBase}
                style={[estilos.miniaturaResumen, { backgroundColor: colores.colorFondo }]}
                testID={`${testID}-miniatura`}
              />
              <View style={estilos.textosResumen}>
                {ocupada === 'subiendo' ? (
                  <View
                    accessibilityLabel={t.subiendo}
                    accessibilityRole="progressbar"
                    style={estilos.subiendo}
                  >
                    <Esqueleto
                      ancho={espacios.espacio4}
                      alto={espacios.espacio4}
                      radio={radios.radioTotal}
                    />
                    <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
                      {t.subiendo}
                    </Text>
                  </View>
                ) : (
                  <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
                    {tResumen.fotoAdjunta}
                  </Text>
                )}
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.quitar}
              accessibilityState={{ disabled: inactiva, busy: ocupada === 'quitando' }}
              disabled={inactiva}
              hitSlop={HIT_SLOP_QUITAR}
              onPress={() => {
                haptica.toque();
                alQuitar();
              }}
              style={[estilos.enlaceQuitar, inactiva && estilos.inactivo]}
              testID={`${testID}-quitar`}
            >
              <Text
                style={[
                  tipografia.textoChicoFuerte,
                  estilos.subrayado,
                  { color: colores.colorTinta },
                ]}
              >
                {t.quitar}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View
            style={[
              estilos.tarjeta,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              sinMarco && estilos.sinMarco,
            ]}
            testID={`${testID}-con-foto`}
          >
            {alVerCompleta && !inactiva ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.verCompleta}
                onPress={() => {
                  haptica.toque();
                  alVerCompleta();
                }}
                testID={`${testID}-ver-completa`}
              >
                {miniatura}
              </Pressable>
            ) : (
              miniatura
            )}
            <View style={estilos.textos}>
              <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
                {t.titulo}
              </Text>
              {ocupada === 'subiendo' ? (
                <View
                  accessibilityLabel={t.subiendo}
                  accessibilityRole="progressbar"
                  style={estilos.subiendo}
                >
                  <Esqueleto
                    ancho={espacios.espacio4}
                    alto={espacios.espacio4}
                    radio={radios.radioTotal}
                  />
                  <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                    {t.subiendo}
                  </Text>
                </View>
              ) : (
                <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                  {t.ayuda}
                </Text>
              )}
              <View style={estilos.acciones}>
                <Boton
                  etiqueta={t.cambiar}
                  tipo="textoTinta"
                  deshabilitado={inactiva}
                  alPresionar={alElegir}
                  testID={`${testID}-cambiar`}
                />
                <Boton
                  etiqueta={t.quitar}
                  tipo="textoNeutro"
                  deshabilitado={inactiva}
                  cargando={ocupada === 'quitando'}
                  etiquetaEnCurso={textos.enCurso.quitando}
                  alPresionar={alQuitar}
                  testID={`${testID}-quitar`}
                />
              </View>
            </View>
          </View>
        )
      ) : (
        <FotoReferencia
          etiqueta={esResumen ? tResumen.fotoAgregar : t.agregar}
          subtitulo={esResumen ? tResumen.fotoSubtitulo : undefined}
          icono={esResumen ? 'camara' : 'imagen'}
          cargando={ocupada === 'subiendo'}
          deshabilitado={deshabilitada}
          alPresionar={alElegir}
          testID={testID}
        />
      )}
      {error ? <Aviso mensaje={error} testID={`${testID}-error`} /> : null}
    </View>
  );
}

interface PropiedadesFotoReferenciaGuardada {
  citaId: string;
  // urlFotoReferencia de la <cita>; null o ausente sin foto.
  url: string | null | undefined;
  // Avisa la URL nueva (o null) cuando la pantalla no lee la cita de la caché (Cita lista).
  alCambiar?: (url: string | null) => void;
  // Error inicial, por ejemplo la subida que falló al reservar (CU-07 A6).
  errorInicial?: string | null;
  testID?: string;
  sinMarco?: boolean;
}

// Foto de una cita ya creada (Cita lista y Detalle): elegir sube al instante con PUT (reemplaza la
// anterior, RN-31) y Quitar hace DELETE. Los temporales se borran al terminar, con éxito o error.
export function FotoReferenciaGuardada({
  citaId,
  url,
  alCambiar,
  errorInicial = null,
  testID,
  sinMarco,
}: PropiedadesFotoReferenciaGuardada) {
  const subir = useSubirFotoReferencia();
  const quitar = useQuitarFotoReferencia();
  const [error, setError] = useState<string | null>(errorInicial);
  // La foto elegida se ve mientras sube.
  const [enCamino, setEnCamino] = useState<string | null>(null);
  // D-105: Quitar borra la foto en la API, así que primero se confirma dentro de una hoja.
  const [confirmandoQuitar, setConfirmandoQuitar] = useState(false);
  const [errorQuitar, setErrorQuitar] = useState<string | null>(null);
  const [viendoCompleta, setViendoCompleta] = useState(false);
  const clienteConsultas = useQueryClient();
  // Freno síncrono: la galería abierta o la subida en curso no admiten otro toque.
  const eligiendo = useRef(false);
  const ocupada = subir.isPending || enCamino ? 'subiendo' : quitar.isPending ? 'quitando' : null;
  // Sin foto (quitada) o mientras sube otra, el visor se da por cerrado: así no se abre solo cuando la
  // foto nueva llega (D-120). Se ajusta durante el render, que es lo que React recomienda para esto.
  if (viendoCompleta && (!url || ocupada)) setViendoCompleta(false);

  const elegir = async () => {
    if (ocupada || eligiendo.current) return;
    eligiendo.current = true;
    setError(null);
    let foto: FotoPreparada | null;
    try {
      foto = await elegirFotoReferencia();
    } catch {
      eligiendo.current = false;
      haptica.error();
      setError(t.noSePudoPreparar);
      return;
    }
    if (!foto) {
      eligiendo.current = false;
      return;
    }
    setEnCamino(foto.uri);
    try {
      const cita = await subir.mutateAsync({ id: citaId, uri: foto.uri });
      haptica.exito();
      alCambiar?.(cita.urlFotoReferencia);
    } catch (fallo) {
      haptica.error();
      setError(mensajeDeError(fallo, t.errores));
    } finally {
      descartarFoto(foto);
      setEnCamino(null);
      eligiendo.current = false;
    }
  };

  // La URL firmada dura 10 minutos: al fallar el visor se vuelve a pedir la cita y se toma la nueva.
  const renovarUrl = async (): Promise<string | null> => {
    try {
      const cita = await clienteConsultas.fetchQuery({
        queryKey: claveCita(citaId),
        queryFn: () => obtenerCita(citaId),
        staleTime: 0,
      });
      return cita.urlFotoReferencia;
    } catch {
      return null;
    }
  };

  const pedirQuitar = () => {
    if (ocupada) return;
    setError(null);
    setErrorQuitar(null);
    setConfirmandoQuitar(true);
  };

  const borrar = async () => {
    setErrorQuitar(null);
    try {
      await quitar.mutateAsync(citaId);
      setConfirmandoQuitar(false);
      alCambiar?.(null);
    } catch (fallo) {
      haptica.error();
      setErrorQuitar(mensajeDeError(fallo, t.errores));
    }
  };

  return (
    <>
      <FotoReferenciaCita
        uri={enCamino ?? url ?? null}
        alElegir={() => void elegir()}
        alQuitar={pedirQuitar}
        ocupada={ocupada}
        error={error}
        testID={testID}
        sinMarco={sinMarco}
        alVerCompleta={url ? () => setViendoCompleta(true) : undefined}
      />
      {viendoCompleta && url && !ocupada ? (
        <VisorFotoReferencia
          uri={url}
          alRenovar={renovarUrl}
          alCerrar={() => setViendoCompleta(false)}
        />
      ) : null}
      <HojaConfirmar
        visible={confirmandoQuitar}
        titulo={t.hojaQuitar.titulo}
        texto={t.hojaQuitar.texto}
        etiquetaConfirmar={t.hojaQuitar.confirmar}
        etiquetaCancelar={t.hojaQuitar.cancelar}
        destructiva
        cargando={quitar.isPending}
        etiquetaEnCurso={textos.enCurso.quitando}
        error={errorQuitar}
        alConfirmar={borrar}
        alCerrar={() => setConfirmandoQuitar(false)}
        testID="hoja-quitar-foto"
      />
    </>
  );
}

const estilos = StyleSheet.create({
  seccion: { gap: espacios.espacioCompacto },
  tarjeta: {
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    padding: espacios.espacio3,
  },
  sinMarco: { backgroundColor: 'transparent', borderWidth: 0, padding: 0 },
  miniatura: {
    borderRadius: radios.radioBoton,
    height: TAMANO_MINIATURA,
    width: TAMANO_MINIATURA,
  },
  tarjetaResumen: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    padding: espacios.espacio3,
  },
  infoResumen: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
  },
  miniaturaResumen: {
    borderRadius: radios.radioBoton,
    height: TAMANO_MINIATURA_RESUMEN,
    width: TAMANO_MINIATURA_RESUMEN,
  },
  textosResumen: { flex: 1 },
  enlaceQuitar: {
    justifyContent: 'center',
    minHeight: espacios.espacio6,
    paddingHorizontal: espacios.espacio1,
  },
  subrayado: { textDecorationLine: 'underline' },
  inactivo: { opacity: 0.5 },
  textos: { flex: 1, gap: espacios.espacio1 },
  subiendo: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  // «Cambiar» y «Quitar»: 48 de alto y 16 de separación; con letra grande pasan a otra fila.
  acciones: {
    columnGap: espacios.espacio4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginLeft: -espacios.espacio3,
    rowGap: espacios.espacio1,
  },
});
