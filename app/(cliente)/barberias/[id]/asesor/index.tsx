// Asesor de estilo: "Descubre tu estilo" (App 2.0, nodo 73:665; T5.2, IA-01, RN-28, HU-IA-01,
// D-39). Sin consentimiento pide la casilla y lo guarda con PUT /usuarios/yo/consentimiento-ia al
// elegir selfie o galería. Con consentimiento (T5.4, IA-02, IA-03, RN-27, CU-16 A3/A4, D-26):
// cámara frontal con guía (58:135) o galería, compresión a JPEG < 5 MB, envío multipart y
// animación de análisis (73:791); los estados foto no válida (73:716), límite (74:726), sin
// coincidencias (74:705) y no disponible (74:753). Con recomendaciones lleva a
// asesor/recomendaciones con el resultado en la caché (sin la foto). El diseño la pinta siempre
// oscura. T5.8 (IA-07, D-35): el contador de consultas del día sale de GET /usuarios/yo (se vuelve a
// pedir al entrar y se ajusta con cada respuesta); en 0 muestra el límite sin dejar consultar.
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type DatosConsultaEstilo,
  useCambiarConsentimientoIa,
  useConsultarEstilo,
} from '@/api/asesor';
import { useBarberia } from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import { descartarFotoAsesor } from '@/asesor/foto-asesor';
import { AnalisisAsesor } from '@/componentes/analisis-asesor';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CorteDiagonal } from '@/componentes/corte-diagonal';
import { Entrada } from '@/componentes/entrada';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { conAlfa, espacios, ForzarModo, radios, tipografia, useTema } from '@/tema';
import { rutaPaso } from '@/reserva/estado-reserva';
import { horaLocal } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.asesor;
const ELEGIR_BARBERIA = '/(cliente)/asesor';
// D-34: el límite diario se renueva a la medianoche de Ecuador.
const ZONA_LIMITE = 'America/Guayaquil';

// Medidas del diseño (73:665): botón cerrar de 44 px, muestra de 232 px con la guía de 120 × 160 y
// la casilla de 24 px. La muestra no usa fotos: la guía del rostro se dibuja con un borde.
const TAMANO_CERRAR = 44;
const ALTO_MUESTRA = 232;
const GUIA = { ancho: 120, alto: 160, arriba: 22 } as const;
const TAMANO_CASILLA = 24;
const ALFA_INSIGNIA = 0.18;
const ALFA_GUIA = 0.7;
// Cámara (58:135): vista de 304 × 435, esquinas de 28 px, disparador de 76 px y botones de 48 px.
const PROPORCION_CAMARA = 0.7;
const ESQUINA = 28;
const GROSOR_ESQUINA = 3;
const GUIA_CAMARA = { ancho: 190, alto: 260 } as const;
const TAMANO_DISPARADOR = 76;
const TAMANO_INTERIOR = 64;
const TAMANO_LATERAL = 48;
const TAMANO_PUNTO_VIVO = 8;
const ALFA_VELO_CAMARA = 0.55;
// Estados (74:705, 74:726, 74:753): círculo de 144 px dentro de un anillo punteado de 172 px.
const TAMANO_CIRCULO = 144;
const TAMANO_ANILLO = 172;
const ALFA_CIRCULO_ERROR = 0.22;
const TAMANO_CONSEJO = 36;
// Contador (73:694): una raya de 16 × 6 por consulta del día (IA_LIMITE_DIARIO 5, RN-29).
const CONSULTAS_DIARIAS = 5;
const RAYA = { ancho: 16, alto: 6 } as const;

type Vista = 'camara' | 'analizando' | 'noValida' | 'limite' | 'sinCoincidencias' | 'noDisponible';

function vistaDe(
  pendiente: boolean,
  error: unknown,
  datos: DatosConsultaEstilo | undefined,
  sinConsultas: boolean,
): Vista {
  if (pendiente) return 'analizando';
  if (datos?.sinCoincidencias) return 'sinCoincidencias';
  if (error instanceof ErrorApi) {
    if (error.codigo === 'IMAGEN_NO_VALIDA') return 'noValida';
    if (error.codigo === 'LIMITE_IA_ALCANZADO') return 'limite';
    if (error.codigo === 'IA_NO_DISPONIBLE') return 'noDisponible';
  }
  return sinConsultas ? 'limite' : 'camara';
}

// LIMITE_IA_ALCANZADO trae `detalles.renuevaEn` en ISO 8601 UTC (docs/errores.md).
function renovacionDe(error: unknown): string | null {
  if (!(error instanceof ErrorApi)) return null;
  const detalles = error.detalles as { renuevaEn?: unknown } | undefined;
  return typeof detalles?.renuevaEn === 'string' ? detalles.renuevaEn : null;
}

export default function Asesor() {
  return (
    <ForzarModo modo="oscuro">
      <StatusBar style="light" />
      <ContenidoAsesor />
    </ForzarModo>
  );
}

function ContenidoAsesor() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const id = String(parametros.id);
  const router = useRouter();
  const { perfil } = useSesion();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const barberia = useBarberia(id);
  const consentimiento = useCambiarConsentimientoIa();
  const [acepta, setAcepta] = useState(false);
  const consulta = useConsultarEstilo(id);
  const [permiso, pedirPermiso] = useCameraPermissions();
  const camara = useRef<CameraView>(null);
  const [lado, setLado] = useState<'front' | 'back'>('front');
  const [camaraLista, setCamaraLista] = useState(false);
  const [capturando, setCapturando] = useState(false);
  const [fallaFoto, setFallaFoto] = useState(false);
  const clienteConsultas = useQueryClient();

  // IA-07: el contador puede venir de otra barbería o de ayer; se pide de nuevo al entrar.
  useEffect(() => {
    void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
  }, [clienteConsultas]);

  // RN-27, RN-IA-B: al salir del asesor se descarta la foto que quedó en memoria para Pruébatelo.
  useEffect(() => descartarFotoAsesor, []);

  if (!perfil) return <PantallaCarga />;

  const cerrar = () => (router.canGoBack() ? router.back() : router.replace(ELEGIR_BARBERIA));
  const noEncontrada =
    barberia.error instanceof ErrorApi && barberia.error.codigo === 'NO_ENCONTRADO';
  const conConsentimiento = perfil.consentimientoIaEn !== null;
  const sinConsultas = perfil.consultasIaRestantes <= 0;

  const aceptar = () => {
    if (!acepta || consentimiento.isPending) return;
    consentimiento.mutate(true, {
      onSuccess: () => haptica.exito(),
      onError: () => haptica.error(),
    });
  };

  // RN-27: la foto va del archivo temporal a la API; useConsultarEstilo borra los temporales.
  const enviar = (uri: string) => {
    setFallaFoto(false);
    consulta.mutate(uri, {
      onSuccess: (datos) => {
        if (datos.sinCoincidencias) {
          haptica.error();
          return;
        }
        haptica.exito();
        router.push({
          pathname: '/(cliente)/barberias/[id]/asesor/recomendaciones',
          params: { id },
        });
        consulta.reset();
      },
      onError: () => haptica.error(),
    });
  };

  const capturar = async () => {
    if (!camara.current || !camaraLista || capturando || consulta.isPending) return;
    haptica.toque();
    setCapturando(true);
    try {
      const foto = await camara.current.takePictureAsync({ quality: 0.9, exif: false });
      enviar(foto.uri);
    } catch {
      setFallaFoto(true);
      haptica.error();
    } finally {
      setCapturando(false);
    }
  };

  const elegirGaleria = async () => {
    if (consulta.isPending) return;
    haptica.toque();
    try {
      const eleccion = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
        exif: false,
      });
      const foto = eleccion.canceled ? undefined : eleccion.assets[0];
      if (foto) enviar(foto.uri);
    } catch {
      setFallaFoto(true);
      haptica.error();
    }
  };

  const otraFoto = () => {
    haptica.toque();
    setFallaFoto(false);
    consulta.reset();
  };

  const reservar = () =>
    router.push(rutaPaso('servicio', { barberiaId: id, servicioId: null, barberoId: null }));
  const volverBarberia = () =>
    router.dismissTo({ pathname: '/(cliente)/barberias/[id]', params: { id } });

  const alternar = () => {
    haptica.toque();
    setAcepta((actual) => !actual);
  };

  const marco = (
    contenido: ReactNode,
    acciones?: ReactNode,
    opciones: { subtitulo?: string; soloCerrar?: boolean } = {},
  ) => (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]} testID="asesor">
      <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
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
        {opciones.soloCerrar ? null : (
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
              ) : barberia.data ? (
                <Text
                  numberOfLines={1}
                  style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                  testID="nombre-barberia"
                >
                  {barberia.data.nombre}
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
      <ScrollView contentContainerStyle={estilos.contenido}>{contenido}</ScrollView>
      {acciones ? (
        <View style={[estilos.acciones, { paddingBottom: margenes.bottom + espacios.espacio4 }]}>
          {acciones}
        </View>
      ) : null}
    </View>
  );

  if (noEncontrada) {
    return marco(
      <Entrada>
        <View style={estilos.estado} testID="asesor-barberia-no-disponible">
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloEstado, { color: colores.colorTinta }]}
          >
            {textos.detalleBarberia.noDisponibleTitulo}
          </Text>
          <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
            {textos.detalleBarberia.noDisponible}
          </Text>
          <Boton etiqueta={textos.volver} tipo="secundario" alPresionar={cerrar} />
        </View>
      </Entrada>,
    );
  }

  // Límite alcanzado (74:726): la hora sale del error o, antes de consultar, del perfil (D-35).
  const pantallaLimite = () => {
    const renuevaEn = renovacionDe(consulta.error) ?? perfil.renuevaEn;
    return marco(
      <EstadoAsesor
        icono="reloj"
        titulo={t.limiteTitulo}
        mensaje={renuevaEn ? t.limite(horaLocal(renuevaEn, ZONA_LIMITE)) : t.limiteSinHora}
        testID="asesor-limite"
      />,
      <>
        <Boton etiqueta={t.reservarCita} alPresionar={reservar} testID="boton-reservar" />
        <Boton
          etiqueta={t.volverBarberia}
          tipo="secundario"
          alPresionar={volverBarberia}
          testID="boton-volver-barberia"
        />
      </>,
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
    const vista = vistaDe(consulta.isPending, consulta.error, consulta.data, sinConsultas);
    const nombreBarberia = barberia.data?.nombre ?? t.estaBarberia;

    if (vista === 'analizando') {
      return marco(
        <Entrada>
          <AnalisisAsesor
            titulo={t.analizando}
            detalle={t.analizandoDetalle}
            pasos={t.pasosAnalisis(nombreBarberia)}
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
          mensaje={t.sinCoincidencias}
          testID="asesor-sin-coincidencias"
        />,
        <>
          <Boton etiqueta={t.reservarCita} alPresionar={reservar} testID="boton-reservar" />
          <Boton
            etiqueta={t.otraFoto}
            tipo="secundario"
            alPresionar={otraFoto}
            testID="boton-otra-foto"
          />
        </>,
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
            etiqueta={t.volverBarberia}
            tipo="secundario"
            alPresionar={volverBarberia}
            testID="boton-volver-barberia"
          />
        </>,
        { soloCerrar: true },
      );
    }

    // Cámara (58:135). Otros errores (sin conexión, DATOS_INVALIDOS, DEMASIADAS_SOLICITUDES…) se
    // avisan aquí mismo para tomar otra foto.
    const conPermiso = permiso?.granted === true;
    const avisoError = fallaFoto
      ? t.errorFoto
      : consulta.isError
        ? consulta.error instanceof ErrorApi
          ? mensajeDeError(consulta.error)
          : t.errorFoto
        : null;
    return marco(
      <>
        <Entrada indice={0}>
          <View style={[estilos.camara, { backgroundColor: colores.colorSuperficie }]}>
            {conPermiso ? (
              <>
                <CameraView
                  ref={camara}
                  accessibilityLabel={t.camara}
                  facing={lado}
                  mirror={lado === 'front'}
                  onCameraReady={() => setCamaraLista(true)}
                  style={StyleSheet.absoluteFill}
                  testID="camara-asesor"
                />
                <GuiaEncuadre />
              </>
            ) : (
              <View style={estilos.permiso} testID="asesor-permiso-camara">
                <TituloDestacado tramos={[t.permisoTitulo[0], { texto: t.permisoTitulo[1] }]} />
                <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                  {permiso && !permiso.canAskAgain ? t.permisoBloqueado : t.permiso}
                </Text>
                {permiso && !permiso.canAskAgain ? null : (
                  <Boton
                    etiqueta={t.permitirCamara}
                    tipo="secundario"
                    alPresionar={() => void pedirPermiso()}
                    testID="boton-permitir-camara"
                  />
                )}
              </View>
            )}
          </View>
        </Entrada>
        <Entrada indice={1}>
          <View style={estilos.chips}>
            {t.consejosCamara.map((consejo) => (
              <View key={consejo} style={[estilos.chip, { borderColor: colores.colorBorde }]}>
                <Text style={[tipografia.ayuda, { color: colores.colorTinta }]}>{consejo}</Text>
              </View>
            ))}
          </View>
        </Entrada>
        <Entrada indice={1}>
          <ContadorConsultas restantes={perfil.consultasIaRestantes} />
        </Entrada>
        <Entrada indice={2}>
          <View style={estilos.seAnaliza}>
            <Icono nombre="escudo" color={colores.colorExito} tamano={14} />
            <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
              {t.seAnaliza}
            </Text>
          </View>
        </Entrada>
        {avisoError ? <Aviso mensaje={avisoError} testID="aviso-asesor" /> : null}
      </>,
      <View style={estilos.controles}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.abrirGaleria}
          onPress={() => void elegirGaleria()}
          style={[estilos.lateral, { backgroundColor: colores.colorSuperficie }]}
          testID="boton-galeria"
        >
          <Icono nombre="imagen" color={colores.colorTinta} tamano={22} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.capturar}
          accessibilityHint={t.pistaCapturar}
          accessibilityState={{ disabled: !conPermiso || capturando }}
          disabled={!conPermiso || capturando}
          onPress={() => void capturar()}
          style={[
            estilos.disparador,
            { borderColor: colores.colorTinta },
            !conPermiso && estilos.inactivo,
          ]}
          testID="boton-capturar"
        >
          <View style={[estilos.interior, { backgroundColor: colores.colorPrimario }]} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.girarCamara}
          accessibilityState={{ disabled: !conPermiso }}
          disabled={!conPermiso}
          onPress={() => {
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
      </View>,
      { subtitulo: t.pasoCamara },
    );
  }

  if (sinConsultas) return pantallaLimite();

  return marco(
    <>
      <Entrada indice={0}>
        <Muestra />
      </Entrada>
      <Entrada indice={1}>
        <View style={estilos.encabezadoDescubre}>
          <TituloDestacado tramos={[t.descubre[0], { texto: t.descubre[1] }]} />
          <ContadorConsultas restantes={perfil.consultasIaRestantes} />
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
      <Boton
        etiqueta={t.tomarSelfie}
        deshabilitado={!acepta}
        cargando={consentimiento.isPending}
        alPresionar={aceptar}
        testID="boton-tomar-selfie"
      />
      <Boton
        etiqueta={t.elegirGaleria}
        tipo="secundario"
        deshabilitado={!acepta || consentimiento.isPending}
        alPresionar={aceptar}
        testID="boton-elegir-galeria"
      />
    </>,
  );
}

const ICONOS_CONSEJO: readonly NombreIcono[] = ['usuario', 'camara', 'tijera'];

// Contador de consultas del día (73:694; IA-07): una raya encendida por cada consulta que queda.
function ContadorConsultas({ restantes }: { restantes: number }) {
  const { colores } = useTema();
  const texto = t.consultasRestantes(restantes);
  const rayas = Math.max(CONSULTAS_DIARIAS, restantes);
  return (
    <View
      accessible
      accessibilityLabel={texto}
      style={estilos.contador}
      testID="contador-consultas"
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

// Guía de encuadre sobre la cámara (58:135): esquinas, óvalo punteado, línea de los ojos y una
// pista fija (no hay detección de rostro en el teléfono).
function GuiaEncuadre() {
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
      <View style={[estilos.ovalo, { borderColor: colores.colorAcento }]} />
      <View style={[estilos.ojos, { backgroundColor: conAlfa(colores.colorAcento, ALFA_GUIA) }]} />
      <View
        style={[estilos.pista, { backgroundColor: conAlfa(colores.colorFondo, ALFA_VELO_CAMARA) }]}
      >
        <View style={[estilos.puntoVivo, { backgroundColor: colores.colorExito }]} />
        <Text style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}>
          {t.centraRostro}
        </Text>
      </View>
    </View>
  );
}

// Estados límite (74:726), sin coincidencias (74:705) y no disponible (74:753): ícono en un círculo
// con anillo punteado y el corte diagonal de la marca.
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
    <View style={estilos.estadoIa} testID={testID}>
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
          <View style={estilos.corte}>
            <CorteDiagonal ancho={64} />
          </View>
        </View>
      </Entrada>
      <Entrada indice={1} estilo={estilos.textoEstado}>
        <TituloDestacado tramos={[titulo[0], { texto: titulo[1] }]} />
        <Text
          accessibilityLiveRegion="polite"
          style={[
            tipografia.cuerpoMedio,
            estilos.centrado,
            { color: colores.colorTextoSecundario },
          ]}
        >
          {mensaje}
        </Text>
      </Entrada>
    </View>
  );
}

// Muestra del análisis (73:681): guía del rostro y dos etiquetas sobre la superficie. Es una
// ilustración fija, sin fotos; nunca la foto del cliente (RN-27).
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
        style={[estilos.etiqueta, estilos.etiquetaAbajo, { backgroundColor: colores.colorAcento }]}
      >
        <Icono nombre="destello" color={colores.colorFondo} tamano={12} />
        <Text style={[tipografia.ayudaFuerte, { color: colores.colorFondo }]}>
          {t.muestraCorte}
        </Text>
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
  cerrar: {
    alignItems: 'center',
    borderRadius: TAMANO_CERRAR / 2,
    height: TAMANO_CERRAR,
    justifyContent: 'center',
    width: TAMANO_CERRAR,
  },
  // El ícono "mas" girado 45° es la equis del diseño (73:668).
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
  camara: {
    aspectRatio: PROPORCION_CAMARA,
    borderRadius: radios.radioPestana,
    overflow: 'hidden',
    width: '100%',
  },
  encuadre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  esquina: { height: ESQUINA, position: 'absolute', width: ESQUINA },
  ovalo: {
    borderRadius: GUIA_CAMARA.ancho / 2,
    borderStyle: 'dashed',
    borderWidth: 2,
    height: GUIA_CAMARA.alto,
    width: GUIA_CAMARA.ancho,
  },
  ojos: { height: 1.5, left: espacios.espacio4, position: 'absolute', right: espacios.espacio4 },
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
  corte: { position: 'absolute', right: -espacios.espacio5, top: espacios.espacio3 },
  textoEstado: { alignItems: 'center', gap: espacios.espacio2 },
  centrado: { textAlign: 'center' },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5 },
});
