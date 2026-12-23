// Perfil del barbero → "Mis trabajos" (D-74, D-77 y D-106).
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { borrarTemporales, comprimirFoto } from '@/api/asesor';
import { ErrorApi, urlArchivo } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import {
  MAXIMO_FOTOS_PORTAFOLIO,
  type CodigoEstiloCorte,
  type FotoPortafolio,
} from '@/api/contrato';
import {
  analizarFotoPortafolio,
  nombreEstiloCorte,
  TIEMPO_MAXIMO_ANALISIS_PORTAFOLIO_MS,
  useEditarFotoPortafolio,
  useEliminarFotoPortafolio,
  useEliminarFotosPortafolio,
  usePortafolioBarbero,
  useSubirFotoPortafolio,
} from '@/api/portafolio';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { BotonCircular } from '@/componentes/boton-circular';
import { CampoTexto } from '@/componentes/campo-texto';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { HojaEstiloCorte } from '@/componentes/hoja-estilo-corte';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { VisorTrabajos } from '@/perfil/visor-trabajos';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.portafolio;
const tAgregar = textos.portafolio.hojaAgregar;
const tBorrar = textos.portafolio.hojaBorrar;
const tSeleccion = textos.portafolio.seleccion;
const TAMANO_VOLVER = 44;
const MAXIMO_DESCRIPCION = 120;

type HojaTrabajo = { modo: 'agregar' } | { modo: 'editar'; foto: FotoPortafolio };
type SolicitudBorrado = { modo: 'una'; fotoId: string } | { modo: 'varias'; ids: string[] };

export default function MisTrabajos() {
  const router = useRouter();
  const { activa } = useSesion();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const { height: altoVentana } = useWindowDimensions();
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();

  const barberiaId = activa?.barberia.id ?? '';
  const perfilId = activa?.barberoId ?? '';

  const consulta = usePortafolioBarbero(
    barberiaId,
    perfilId,
    undefined,
    true,
    MAXIMO_FOTOS_PORTAFOLIO,
  );
  const subida = useSubirFotoPortafolio(barberiaId, perfilId);
  const edicion = useEditarFotoPortafolio(barberiaId, perfilId);
  const borrado = useEliminarFotoPortafolio(barberiaId, perfilId);
  const borradoMultiple = useEliminarFotosPortafolio(barberiaId, perfilId);

  const fotos = consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? [];
  const total = consulta.data?.pages[0]?.meta.total ?? fotos.length;
  const enLimite = total >= MAXIMO_FOTOS_PORTAFOLIO;

  const [hoja, setHoja] = useState<HojaTrabajo>({ modo: 'agregar' });
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [fotoVisibleId, setFotoVisibleId] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<ReadonlySet<string> | null>(null);
  const [solicitudBorrado, setSolicitudBorrado] = useState<SolicitudBorrado | null>(null);
  const [confirmacionAbierta, setConfirmacionAbierta] = useState(false);
  const [avisoSubida, setAvisoSubida] = useState(false);
  const fotoEnEdicion = hoja.modo === 'editar' ? hoja.foto : null;
  const tituloHoja = fotoEnEdicion ? t.hojaEditar.titulo : tAgregar.titulo;
  const indiceVisor = fotos.findIndex((foto) => foto.id === fotoVisibleId);
  const cerrarVisor = () => setFotoVisibleId(null);
  const enSeleccion = seleccion !== null;
  const idsSeleccionados = fotos.filter((foto) => seleccion?.has(foto.id)).map((foto) => foto.id);
  const borrandoVarias = solicitudBorrado?.modo === 'varias';
  const cantidadBorrado = solicitudBorrado?.modo === 'varias' ? solicitudBorrado.ids.length : 1;
  const mutacionBorrado = borrandoVarias ? borradoMultiple : borrado;

  // Estado del formulario de subida dentro de la hoja inferior.
  const [uriElegida, setUriElegida] = useState<string | null>(null);
  const [estiloElegido, setEstiloElegido] = useState<CodigoEstiloCorte | null>(null);
  // D-131: lo que propuso la IA para la foto y la hoja con la lista de cortes.
  const [estiloSugerido, setEstiloSugerido] = useState<CodigoEstiloCorte | null>(null);
  const [eligiendoEstilo, setEligiendoEstilo] = useState(false);
  const [descripcion, setDescripcion] = useState('');
  const [consentimiento, setConsentimiento] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState<string | null>(null);
  const [analizandoFoto, setAnalizandoFoto] = useState(false);
  const [rostroFrontalDetectado, setRostroFrontalDetectado] = useState(false);
  const temporalesRef = useRef<string[]>([]);
  const eligiendoRef = useRef(false);
  const controladorAnalisisRef = useRef<AbortController | null>(null);
  const temporizadorAnalisisRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idAnalisisRef = useRef(0);
  const estiloTocadoRef = useRef(false);
  const descripcionTocadaRef = useRef(false);
  const guardandoRef = useRef(false);

  const cancelarAnalisis = () => {
    idAnalisisRef.current += 1;
    if (temporizadorAnalisisRef.current) {
      clearTimeout(temporizadorAnalisisRef.current);
      temporizadorAnalisisRef.current = null;
    }
    if (controladorAnalisisRef.current) {
      controladorAnalisisRef.current.abort();
      controladorAnalisisRef.current = null;
    }
    setAnalizandoFoto(false);
  };

  useEffect(() => () => cancelarAnalisis(), []);

  useEffect(() => {
    if (!enSeleccion) return;
    const retroceso = BackHandler.addEventListener('hardwareBackPress', () => {
      setSeleccion(null);
      return true;
    });
    return () => retroceso.remove();
  }, [enSeleccion]);

  const limpiarFormulario = () => {
    cancelarAnalisis();
    borrarTemporales(temporalesRef.current);
    temporalesRef.current = [];
    estiloTocadoRef.current = false;
    descripcionTocadaRef.current = false;
    setUriElegida(null);
    setEstiloElegido(null);
    setEstiloSugerido(null);
    setEligiendoEstilo(false);
    setDescripcion('');
    setConsentimiento(false);
    setErrorFormulario(null);
    setRostroFrontalDetectado(false);
    subida.reset();
  };

  const iniciarAnalisisFoto = (uriReducida: string) => {
    cancelarAnalisis();
    if (!enLinea || !barberiaId || !perfilId) return;
    const idActual = idAnalisisRef.current;
    const controlador = new AbortController();
    controladorAnalisisRef.current = controlador;
    setAnalizandoFoto(true);
    // D-77: si la sugerencia tarda mas de 8 s, se cancela y el flujo sigue sin sugerencia.
    temporizadorAnalisisRef.current = setTimeout(() => {
      controlador.abort();
    }, TIEMPO_MAXIMO_ANALISIS_PORTAFOLIO_MS);

    void analizarFotoPortafolio(barberiaId, perfilId, uriReducida, controlador.signal)
      .then((datos) => {
        if (idAnalisisRef.current !== idActual || controlador.signal.aborted) return;
        setRostroFrontalDetectado(datos.rostroFrontal);
        setEstiloSugerido(datos.estilo);
        if (datos.estilo && !estiloTocadoRef.current) {
          setEstiloElegido(datos.estilo);
        }
        if (datos.descripcion && !descripcionTocadaRef.current) {
          setDescripcion(datos.descripcion.slice(0, MAXIMO_DESCRIPCION));
        }
      })
      .catch(() => {
        // D-77, I1: si la IA falla, tarda o llega al limite, el flujo sigue como hoy sin bloquear.
      })
      .finally(() => {
        if (temporizadorAnalisisRef.current) {
          clearTimeout(temporizadorAnalisisRef.current);
          temporizadorAnalisisRef.current = null;
        }
        if (controladorAnalisisRef.current === controlador) {
          controladorAnalisisRef.current = null;
        }
        if (idAnalisisRef.current === idActual) {
          setAnalizandoFoto(false);
        }
      });
  };

  const abrirHojaAgregar = () => {
    limpiarFormulario();
    setHoja({ modo: 'agregar' });
    setHojaAbierta(true);
  };

  const abrirHojaEditar = (foto: FotoPortafolio) => {
    if (!enLinea) return;
    limpiarFormulario();
    setEstiloElegido(foto.estilo);
    setDescripcion(foto.descripcion ?? '');
    setHoja({ modo: 'editar', foto });
    setHojaAbierta(true);
  };

  const cerrarHoja = () => {
    if (guardandoRef.current) return;
    setHojaAbierta(false);
    if (!fotoEnEdicion) limpiarFormulario();
  };

  const seleccionarImagen = async (origen: 'camara' | 'galeria') => {
    if (subida.isPending || eligiendoRef.current) return;
    eligiendoRef.current = true;
    setErrorFormulario(null);
    try {
      if (origen === 'camara') {
        const permiso = await ImagePicker.requestCameraPermissionsAsync();
        if (!permiso.granted) {
          haptica.error();
          setErrorFormulario(tAgregar.permisoCamaraDenegado);
          return;
        }
      }
      const resultado =
        origen === 'camara'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 1,
              exif: false,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 1,
              exif: false,
            });
      const imagen = resultado.canceled ? undefined : resultado.assets[0];
      if (!imagen) return;
      const previos = temporalesRef.current;
      const nuevosTemporales: string[] = [imagen.uri];
      // D-76, D-77: copia reducida (~768 px JPEG sin metadatos) usada para el analisis y la subida.
      const { uri } = await comprimirFoto(imagen.uri, nuevosTemporales, false);
      borrarTemporales(previos);
      temporalesRef.current = nuevosTemporales;
      estiloTocadoRef.current = false;
      descripcionTocadaRef.current = false;
      setRostroFrontalDetectado(false);
      setUriElegida(uri);
      iniciarAnalisisFoto(uri);
    } catch (error) {
      haptica.error();
      setErrorFormulario(error instanceof ErrorApi ? mensajeDeError(error) : tAgregar.errorFoto);
    } finally {
      eligiendoRef.current = false;
    }
  };

  const puedePublicar =
    enLinea &&
    uriElegida !== null &&
    estiloElegido !== null &&
    consentimiento &&
    !subida.isPending &&
    !enLimite;

  const publicar = async () => {
    if (guardandoRef.current || !puedePublicar || !uriElegida || !estiloElegido) return;
    guardandoRef.current = true;
    // D-77: la subida de la foto nunca espera a la IA; cancela el analisis si sigue en curso.
    cancelarAnalisis();
    setErrorFormulario(null);
    try {
      await subida.mutateAsync({
        barberiaId,
        perfilId,
        uri: uriElegida,
        estilo: estiloElegido,
        descripcion,
        consentimiento: true,
      });
      haptica.exito();
      setHojaAbierta(false);
      limpiarFormulario();
      setAvisoSubida(true);
    } catch (error) {
      haptica.error();
      setErrorFormulario(mensajeDeError(error));
    } finally {
      guardandoRef.current = false;
    }
  };

  const descripcionLimpia = descripcion.trim() || null;
  const cambioEstilo = estiloElegido !== null && estiloElegido !== fotoEnEdicion?.estilo;
  const cambioDescripcion = descripcionLimpia !== fotoEnEdicion?.descripcion;
  const puedeEditar = enLinea && !edicion.isPending && (cambioEstilo || cambioDescripcion);

  const guardarEdicion = async () => {
    if (guardandoRef.current || !fotoEnEdicion || !puedeEditar) return;
    guardandoRef.current = true;
    setErrorFormulario(null);
    try {
      await edicion.mutateAsync({
        fotoId: fotoEnEdicion.id,
        cambios: {
          ...(cambioEstilo && estiloElegido ? { estilo: estiloElegido } : {}),
          ...(cambioDescripcion ? { descripcion: descripcionLimpia } : {}),
        },
      });
      haptica.exito();
      setHojaAbierta(false);
      setAvisoSubida(false);
      avisoBreve.mostrar(t.editadaExito);
    } catch (error) {
      haptica.error();
      setErrorFormulario(mensajeDeError(error));
    } finally {
      guardandoRef.current = false;
    }
  };

  const prepararBorrado = (foto: FotoPortafolio) => {
    if (!enLinea) return;
    borrado.reset();
    setSolicitudBorrado({ modo: 'una', fotoId: foto.id });
    setConfirmacionAbierta(true);
  };

  const prepararBorradoMultiple = () => {
    if (!enLinea || idsSeleccionados.length === 0) return;
    borradoMultiple.reset();
    setSolicitudBorrado({ modo: 'varias', ids: idsSeleccionados });
    setConfirmacionAbierta(true);
  };

  const confirmarBorrado = async () => {
    if (!enLinea || !solicitudBorrado || mutacionBorrado.isPending) return;
    try {
      if (solicitudBorrado.modo === 'varias') {
        await borradoMultiple.mutateAsync({ ids: solicitudBorrado.ids });
        setSeleccion(null);
      } else {
        const posicion = fotos.findIndex((foto) => foto.id === solicitudBorrado.fotoId);
        const siguiente = posicion >= 0 ? fotos[posicion + 1] : undefined;
        await borrado.mutateAsync(solicitudBorrado.fotoId);
        setFotoVisibleId(siguiente?.id ?? null);
      }
      haptica.exito();
      setConfirmacionAbierta(false);
      setAvisoSubida(false);
      avisoBreve.mostrar(
        cantidadBorrado === 1 ? t.borradaExito : tSeleccion.borradas(cantidadBorrado),
      );
    } catch {
      // El error de la mutación se muestra en la hoja para permitir el reintento.
      haptica.error();
    }
  };

  const tocarFoto = (id: string) => {
    haptica.toque();
    if (!enSeleccion) {
      setFotoVisibleId(id);
      return;
    }
    setSeleccion((actual) => {
      if (!actual) return null;
      const nuevas = new Set(actual);
      if (nuevas.has(id)) nuevas.delete(id);
      else nuevas.add(id);
      return nuevas;
    });
  };

  const volver = () => {
    haptica.toque();
    if (router.canGoBack()) router.back();
    else router.replace('/(barbero)/agenda/(pestanas)/perfil');
  };

  const cargarMas = () => {
    if (consulta.hasNextPage && !consulta.isFetchingNextPage && !consulta.isFetchNextPageError) {
      void consulta.fetchNextPage();
    }
  };

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="pantalla-mis-trabajos"
    >
      <View
        style={estilos.pantalla}
        accessibilityElementsHidden={indiceVisor >= 0}
        importantForAccessibility={indiceVisor >= 0 ? 'no-hide-descendants' : 'auto'}
      >
        <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
          {enSeleccion ? (
            <>
              <Text
                accessibilityLiveRegion="polite"
                style={[tipografia.cuerpoFuerte, estilos.flexible, { color: colores.colorTinta }]}
                testID="contador-fotos-seleccionadas"
              >
                {tSeleccion.cantidad(idsSeleccionados.length)}
              </Text>
              <Boton
                etiqueta={tSeleccion.cancelar}
                tipo="texto"
                alPresionar={() => setSeleccion(null)}
                testID="boton-cancelar-seleccion"
              />
            </>
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={textos.volver}
                onPress={volver}
                style={[estilos.volver, { backgroundColor: colores.colorSuperficie }]}
                testID="boton-volver-mis-trabajos"
              >
                <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
              </Pressable>
              <View style={estilos.contadorInsignia} testID="contador-portafolio">
                <Text
                  style={[tipografia.ayudaFuerte, estilos.cifra, { color: colores.colorTinta }]}
                >
                  {t.contador(total, MAXIMO_FOTOS_PORTAFOLIO)}
                </Text>
              </View>
              <Boton
                etiqueta={tSeleccion.iniciar}
                tipo="texto"
                deshabilitado={fotos.length === 0}
                alPresionar={() => setSeleccion(new Set())}
                testID="boton-seleccionar-trabajos"
              />
            </>
          )}
        </View>

        <FlatList
          testID="lista-mis-trabajos"
          data={fotos}
          extraData={seleccion}
          numColumns={2}
          keyExtractor={(foto) => foto.id}
          columnWrapperStyle={estilos.filaCuadricula}
          ListHeaderComponent={
            <Entrada indice={0}>
              <View style={estilos.encabezado}>
                <View style={estilos.filaTitulo}>
                  <View style={estilos.flexible}>
                    <TituloDestacado tramos={[t.tituloBarbero[0], { texto: t.tituloBarbero[1] }]} />
                  </View>
                  {!enSeleccion ? (
                    <BotonCircular
                      icono="mas"
                      etiqueta={t.agregarTrabajo}
                      deshabilitado={!enLinea || enLimite || !barberiaId || !perfilId}
                      alPresionar={abrirHojaAgregar}
                      testID="boton-agregar-trabajo"
                    />
                  ) : null}
                </View>
                {!enLinea && !enSeleccion ? <NotaSinConexion /> : null}
                {enLimite && !enSeleccion ? (
                  <Aviso tipo="informacion" mensaje={t.limiteAlcanzado} />
                ) : null}
                {avisoSubida && !enSeleccion ? (
                  <Aviso tipo="informacion" mensaje={t.subidaExito} testID="aviso-mis-trabajos" />
                ) : null}
              </View>
            </Entrada>
          }
          renderItem={({ item }) => {
            const nombreEstilo = nombreEstiloCorte(item.estilo);
            const seleccionada = seleccion?.has(item.id) ?? false;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  enSeleccion ? t.altFoto(nombreEstilo) : t.visor.abrir(nombreEstilo)
                }
                accessibilityState={enSeleccion ? { selected: seleccionada } : undefined}
                onPress={() => tocarFoto(item.id)}
                onLongPress={
                  enSeleccion
                    ? undefined
                    : () => {
                        haptica.toque();
                        setSeleccion(new Set([item.id]));
                      }
                }
                style={[
                  estilos.tarjetaFoto,
                  {
                    backgroundColor: colores.colorSuperficie,
                    borderColor: seleccionada ? colores.colorTinta : colores.colorBorde,
                  },
                ]}
                testID={`foto-portafolio-${item.id}`}
              >
                <View style={estilos.marcoFoto}>
                  <Image
                    accessibilityLabel={t.altFoto(nombreEstilo)}
                    source={{ uri: urlArchivo(item.url) }}
                    cachePolicy="disk"
                    contentFit="cover"
                    style={StyleSheet.absoluteFill}
                    testID={`imagen-portafolio-${item.id}`}
                  />
                  {enSeleccion ? (
                    <View
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                      style={[
                        estilos.marcaSeleccion,
                        {
                          backgroundColor: seleccionada
                            ? colores.colorTinta
                            : colores.colorSuperficie,
                          borderColor: seleccionada ? colores.colorFondo : colores.colorTinta,
                        },
                      ]}
                    >
                      {seleccionada ? (
                        <Icono nombre="check" tamano={16} color={colores.colorFondo} />
                      ) : null}
                    </View>
                  ) : null}
                </View>
                <View style={estilos.pieFoto}>
                  <Text
                    numberOfLines={1}
                    style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}
                  >
                    {nombreEstilo}
                  </Text>
                  {item.descripcion ? (
                    <Text
                      numberOfLines={2}
                      style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                    >
                      {item.descripcion}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            consulta.isPending ? (
              <View style={estilos.esqueletos} testID="esqueleto-mis-trabajos">
                <Esqueleto alto={180} ancho="48%" />
                <Esqueleto alto={180} ancho="48%" />
              </View>
            ) : consulta.isError ? (
              <View style={estilos.estado} testID="error-mis-trabajos">
                <Aviso mensaje={mensajeDeError(consulta.error)} />
                <Boton
                  etiqueta={t.reintentar}
                  tipo="secundario"
                  alPresionar={() => void consulta.refetch()}
                  testID="boton-reintentar-trabajos"
                />
              </View>
            ) : (
              <View style={estilos.estado} testID="vacio-mis-trabajos">
                <Icono nombre="imagen" color={colores.colorTextoSecundario} tamano={32} />
                <Text
                  style={[
                    tipografia.tituloSeccion,
                    estilos.centrado,
                    { color: colores.colorTinta },
                  ]}
                >
                  {t.vacioBarberoTitulo}
                </Text>
                <Text
                  style={[
                    tipografia.cuerpoMedio,
                    estilos.centrado,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {t.vacioBarberoTexto}
                </Text>
              </View>
            )
          }
          ListFooterComponent={
            consulta.hasNextPage ? (
              <View style={estilos.pieLista}>
                <Boton
                  etiqueta={t.cargarMas}
                  tipo="secundario"
                  cargando={consulta.isFetchingNextPage}
                  alPresionar={cargarMas}
                  testID="boton-cargar-mas-trabajos"
                />
              </View>
            ) : undefined
          }
          onEndReached={cargarMas}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={consulta.isRefetching && !consulta.isFetchingNextPage}
              onRefresh={() => void consulta.refetch()}
              colors={[colores.colorPrimario]}
              tintColor={colores.colorPrimario}
              progressBackgroundColor={colores.colorSuperficie}
            />
          }
          contentContainerStyle={[
            estilos.contenido,
            { paddingBottom: (enSeleccion ? 0 : margenes.bottom) + espacios.espacio5 },
          ]}
        />
        {enSeleccion ? (
          <View
            style={[
              estilos.barraSeleccion,
              {
                borderColor: colores.colorBorde,
                paddingBottom: margenes.bottom + espacios.espacio3,
              },
            ]}
          >
            <NotaSinConexion />
            <Boton
              etiqueta={tSeleccion.eliminar(idsSeleccionados.length)}
              tipo="peligro"
              deshabilitado={!enLinea || idsSeleccionados.length === 0}
              alPresionar={prepararBorradoMultiple}
              testID="boton-eliminar-seleccion"
            />
          </View>
        ) : null}
      </View>

      {indiceVisor >= 0 ? (
        <VisorTrabajos
          fotos={fotos}
          indice={indiceVisor}
          enLinea={enLinea}
          alCerrar={cerrarVisor}
          alCambiar={(foto) => setFotoVisibleId(foto.id)}
          alEditar={abrirHojaEditar}
          alEliminar={prepararBorrado}
        />
      ) : null}

      <HojaInferior
        visible={hojaAbierta}
        alCerrar={cerrarHoja}
        etiquetaCerrar={tBorrar.cancelar}
        testID={fotoEnEdicion ? 'hoja-editar-trabajo' : 'hoja-agregar-trabajo'}
      >
        <KeyboardAwareScrollView
          bottomOffset={espacios.espacio6}
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          style={{ maxHeight: altoVentana * 0.82 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={estilos.contenidoHoja}
        >
          <TituloDestacado tramos={[tituloHoja[0], { texto: tituloHoja[1] }]} />
          {!enLinea ? <NotaSinConexion testID="aviso-hoja-trabajo-sin-conexion" /> : null}
          {fotoEnEdicion ? (
            <Image
              source={{ uri: urlArchivo(fotoEnEdicion.url) }}
              cachePolicy="disk"
              contentFit="contain"
              style={[estilos.vistaPreviaEdicion, { backgroundColor: colores.colorSuperficie }]}
              testID="foto-fija-editar-trabajo"
            />
          ) : (
            <>
              <Aviso
                tipo="informacion"
                mensaje={tAgregar.sugerenciaSinRostro}
                testID="aviso-sugerencia-sin-rostro"
              />

              <View style={estilos.filaBotonesFoto}>
                <View style={estilos.flexible}>
                  <Boton
                    etiqueta={tAgregar.camara}
                    tipo="secundario"
                    deshabilitado={subida.isPending}
                    alPresionar={() => void seleccionarImagen('camara')}
                    testID="boton-foto-camara"
                  />
                </View>
                <View style={estilos.flexible}>
                  <Boton
                    etiqueta={tAgregar.galeria}
                    tipo="secundario"
                    deshabilitado={subida.isPending}
                    alPresionar={() => void seleccionarImagen('galeria')}
                    testID="boton-foto-galeria"
                  />
                </View>
              </View>

              {uriElegida ? (
                <View
                  style={[estilos.vistaPrevia, { borderColor: colores.colorBorde }]}
                  testID="vista-previa-trabajo"
                >
                  <Image
                    source={{ uri: urlArchivo(uriElegida) }}
                    cachePolicy="none"
                    contentFit="cover"
                    style={StyleSheet.absoluteFill}
                  />
                </View>
              ) : null}

              {rostroFrontalDetectado ? (
                <Aviso
                  tipo="informacion"
                  mensaje={tAgregar.avisoRostroFrontal}
                  testID="aviso-rostro-frontal-portafolio"
                />
              ) : null}
            </>
          )}

          <View style={estilos.bloque}>
            <View style={estilos.filaEncabezadoEstilo}>
              <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>
                {tAgregar.estilo}
              </Text>
              {analizandoFoto ? (
                <Text
                  style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                  testID="estado-analizando-portafolio"
                >
                  {tAgregar.analizandoFoto}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityHint={tAgregar.pistaElegirEstilo}
              onPress={() => {
                haptica.toque();
                setEligiendoEstilo(true);
              }}
              style={[
                estilos.selectorEstilo,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID="boton-elegir-estilo"
            >
              <Text
                style={[
                  tipografia.cuerpo,
                  estilos.flexible,
                  { color: estiloElegido ? colores.colorTinta : colores.colorTextoSecundario },
                ]}
              >
                {estiloElegido ? nombreEstiloCorte(estiloElegido) : tAgregar.elegirEstilo}
              </Text>
              <Icono nombre="abajo" color={colores.colorTextoSecundario} tamano={18} />
            </Pressable>
          </View>

          <CampoTexto
            etiqueta={tAgregar.descripcion}
            placeholder={tAgregar.placeholderDescripcion}
            value={descripcion}
            onChangeText={(texto) => {
              descripcionTocadaRef.current = true;
              setDescripcion(texto.slice(0, MAXIMO_DESCRIPCION));
            }}
            maxLength={MAXIMO_DESCRIPCION}
            ayuda={tAgregar.contadorDescripcion(descripcion.length, MAXIMO_DESCRIPCION)}
            testID="campo-descripcion-portafolio"
          />

          {!fotoEnEdicion ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consentimiento }}
              accessibilityLabel={tAgregar.consentimiento}
              onPress={() => {
                haptica.toque();
                setConsentimiento((previo) => !previo);
              }}
              style={estilos.filaConsentimiento}
              testID="casilla-consentimiento-portafolio"
            >
              <View
                style={[
                  estilos.cuadroCasilla,
                  {
                    borderColor: consentimiento ? colores.colorPrimario : colores.colorBorde,
                    backgroundColor: consentimiento
                      ? colores.colorPrimario
                      : colores.colorSuperficie,
                  },
                ]}
              >
                {consentimiento ? (
                  <Icono nombre="check" color={colores.colorSobrePrimario} tamano={16} />
                ) : null}
              </View>
              <Text style={[tipografia.detalle, estilos.flexible, { color: colores.colorTinta }]}>
                {tAgregar.consentimiento}
              </Text>
            </Pressable>
          ) : null}

          {errorFormulario ? (
            <Aviso
              mensaje={errorFormulario}
              testID={fotoEnEdicion ? 'error-edicion-portafolio' : 'error-subida-portafolio'}
            />
          ) : null}

          {fotoEnEdicion ? (
            <Boton
              etiqueta={t.hojaEditar.guardar}
              tipo="secundario"
              cargando={edicion.isPending}
              deshabilitado={!puedeEditar}
              alPresionar={() => void guardarEdicion()}
              testID="boton-guardar-trabajo"
            />
          ) : (
            <Boton
              etiqueta={subida.isPending ? tAgregar.publicando : tAgregar.publicar}
              tipo="secundario"
              cargando={subida.isPending}
              deshabilitado={!puedePublicar}
              alPresionar={() => void publicar()}
              testID="boton-publicar-trabajo"
            />
          )}
        </KeyboardAwareScrollView>
        {/* Dentro de la hoja del formulario: así queda encima de ella. */}
        <HojaEstiloCorte
          visible={eligiendoEstilo}
          elegido={estiloElegido}
          sugerido={estiloSugerido}
          alElegir={(codigo) => {
            estiloTocadoRef.current = true;
            setEstiloElegido(codigo);
            setEligiendoEstilo(false);
          }}
          alCerrar={() => setEligiendoEstilo(false)}
        />
      </HojaInferior>

      {/* Hoja de confirmación de borrado */}
      <HojaConfirmar
        visible={confirmacionAbierta}
        titulo={cantidadBorrado > 1 ? tSeleccion.tituloBorrar(cantidadBorrado) : tBorrar.titulo}
        texto={cantidadBorrado > 1 ? tSeleccion.textoBorrar : tBorrar.texto}
        etiquetaConfirmar={
          cantidadBorrado > 1 ? tSeleccion.confirmarBorrar(cantidadBorrado) : tBorrar.confirmar
        }
        etiquetaCancelar={tBorrar.cancelar}
        destructiva
        cargando={mutacionBorrado.isPending}
        error={
          !enLinea
            ? textos.sinConexion.explicacionAccion
            : mutacionBorrado.isError
              ? mensajeDeError(mutacionBorrado.error)
              : null
        }
        alConfirmar={confirmarBorrado}
        alCerrar={() => setConfirmacionAbierta(false)}
        testID={borrandoVarias ? 'hoja-borrar-trabajos' : 'hoja-borrar-trabajo'}
        ids={
          borrandoVarias
            ? undefined
            : {
                confirmar: 'boton-confirmar-borrar-foto',
                cancelar: 'boton-cancelar-borrar-foto',
              }
        }
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
    paddingHorizontal: espacios.espacio5,
    paddingBottom: espacios.espacio2,
  },
  volver: {
    alignItems: 'center',
    borderRadius: TAMANO_VOLVER / 2,
    height: TAMANO_VOLVER,
    justifyContent: 'center',
    width: TAMANO_VOLVER,
  },
  contadorInsignia: {
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacio1,
  },
  cifra: { fontVariant: ['tabular-nums'] },
  contenido: {
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio5,
  },
  encabezado: { gap: espacios.espacio3, paddingBottom: espacios.espacio2 },
  filaTitulo: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
  },
  flexible: { flex: 1 },
  filaCuadricula: { gap: espacios.espacio3 },
  tarjetaFoto: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flex: 1,
    maxWidth: '48.5%',
    overflow: 'hidden',
  },
  marcoFoto: { aspectRatio: 1, position: 'relative', width: '100%' },
  marcaSeleccion: {
    alignItems: 'center',
    borderRadius: radios.radioPestana,
    borderWidth: 1.5,
    height: 26,
    justifyContent: 'center',
    position: 'absolute',
    right: espacios.espacio2,
    top: espacios.espacio2,
    width: 26,
  },
  barraSeleccion: {
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio3,
  },
  pieFoto: { gap: 2, padding: espacios.espacio2 },
  esqueletos: { flexDirection: 'row', gap: espacios.espacio3 },
  estado: {
    alignItems: 'center',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio6,
  },
  centrado: { textAlign: 'center' },
  pieLista: { paddingTop: espacios.espacio2 },
  contenidoHoja: { gap: espacios.espacio4, paddingBottom: espacios.espacio3 },
  filaBotonesFoto: { flexDirection: 'row', gap: espacios.espacio3 },
  vistaPrevia: {
    alignSelf: 'center',
    aspectRatio: 1,
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    overflow: 'hidden',
    width: 180,
  },
  vistaPreviaEdicion: {
    borderRadius: radios.radioTarjeta,
    height: 112,
    width: '100%',
  },
  bloque: { gap: espacios.espacio2 },
  filaEncabezadoEstilo: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: espacios.espacio2,
  },
  selectorEstilo: {
    alignItems: 'center',
    borderRadius: radios.radioChico,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: espacios.espacio7,
    paddingHorizontal: espacios.espacio4,
  },
  filaConsentimiento: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: 48,
    paddingVertical: espacios.espacio1,
  },
  cuadroCasilla: {
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 1.5,
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
});
