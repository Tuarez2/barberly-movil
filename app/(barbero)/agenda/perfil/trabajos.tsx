// Perfil del barbero → "Mis trabajos" (E4D.F, T10.24, D-74).
// Cuadrícula de hasta 30 fotos con contador "N de 30", subida (cámara o galería con
// expo-image-picker), chips de ESTILOS_CORTE, descripción opcional (máx. 120), casilla obligatoria
// de consentimiento con sugerencia sin rostro y borrado con confirmación.
// Imágenes públicas con expo-image cachePolicy="disk". Sin conexión: "Agregar" deshabilitado.
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { borrarTemporales, comprimirFoto } from '@/api/asesor';
import { ErrorApi, urlArchivo } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import {
  ESTILOS_CORTE,
  MAXIMO_FOTOS_PORTAFOLIO,
  type CodigoEstiloCorte,
  type FotoPortafolio,
} from '@/api/contrato';
import {
  analizarFotoPortafolio,
  nombreEstiloCorte,
  TIEMPO_MAXIMO_ANALISIS_PORTAFOLIO_MS,
  useEliminarFotoPortafolio,
  usePortafolioBarbero,
  useSubirFotoPortafolio,
} from '@/api/portafolio';
import { Aviso } from '@/componentes/aviso';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { Chip } from '@/componentes/chip';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.portafolio;
const tAgregar = textos.portafolio.hojaAgregar;
const tBorrar = textos.portafolio.hojaBorrar;
const TAMANO_VOLVER = 44;
const MAXIMO_DESCRIPCION = 120;

export default function MisTrabajos() {
  const router = useRouter();
  const { activa } = useSesion();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const enLinea = useEnLinea();

  const barberiaId = activa?.barberia.id ?? '';
  const perfilId = activa?.barberoId ?? '';

  const consulta = usePortafolioBarbero(barberiaId, perfilId);
  const subida = useSubirFotoPortafolio(barberiaId, perfilId);
  const borrado = useEliminarFotoPortafolio(barberiaId, perfilId);

  const fotos = consulta.data?.pages.flatMap((pagina) => pagina.datos) ?? [];
  const total = consulta.data?.pages[0]?.meta.total ?? fotos.length;
  const enLimite = total >= MAXIMO_FOTOS_PORTAFOLIO;

  const [hojaAgregarAbierta, setHojaAgregarAbierta] = useState(false);
  const [fotoABorrar, setFotoABorrar] = useState<FotoPortafolio | null>(null);
  const [avisoPantalla, setAvisoPantalla] = useState<{
    tipo: 'informacion' | 'error';
    texto: string;
  } | null>(null);

  // Estado del formulario de subida dentro de la hoja inferior.
  const [uriElegida, setUriElegida] = useState<string | null>(null);
  const [estiloElegido, setEstiloElegido] = useState<CodigoEstiloCorte | null>(null);
  const [descripcion, setDescripcion] = useState('');
  const [consentimiento, setConsentimiento] = useState(false);
  const [errorSubida, setErrorSubida] = useState<string | null>(null);
  const [analizandoFoto, setAnalizandoFoto] = useState(false);
  const [rostroFrontalDetectado, setRostroFrontalDetectado] = useState(false);
  const temporalesRef = useRef<string[]>([]);
  const eligiendoRef = useRef(false);
  const controladorAnalisisRef = useRef<AbortController | null>(null);
  const temporizadorAnalisisRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idAnalisisRef = useRef(0);
  const estiloTocadoRef = useRef(false);
  const descripcionTocadaRef = useRef(false);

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

  const limpiarFormulario = () => {
    cancelarAnalisis();
    borrarTemporales(temporalesRef.current);
    temporalesRef.current = [];
    estiloTocadoRef.current = false;
    descripcionTocadaRef.current = false;
    setUriElegida(null);
    setEstiloElegido(null);
    setDescripcion('');
    setConsentimiento(false);
    setErrorSubida(null);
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
    setHojaAgregarAbierta(true);
  };

  const cerrarHojaAgregar = () => {
    if (subida.isPending) return;
    setHojaAgregarAbierta(false);
    limpiarFormulario();
  };

  const seleccionarImagen = async (origen: 'camara' | 'galeria') => {
    if (subida.isPending || eligiendoRef.current) return;
    eligiendoRef.current = true;
    setErrorSubida(null);
    try {
      if (origen === 'camara') {
        const permiso = await ImagePicker.requestCameraPermissionsAsync();
        if (!permiso.granted) {
          haptica.error();
          setErrorSubida(tAgregar.permisoCamaraDenegado);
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
      setErrorSubida(error instanceof ErrorApi ? mensajeDeError(error) : tAgregar.errorFoto);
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
    if (!puedePublicar || !uriElegida || !estiloElegido) return;
    // D-77: la subida de la foto nunca espera a la IA; cancela el analisis si sigue en curso.
    cancelarAnalisis();
    setErrorSubida(null);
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
      setHojaAgregarAbierta(false);
      limpiarFormulario();
      setAvisoPantalla({ tipo: 'informacion', texto: t.subidaExito });
    } catch (error) {
      haptica.error();
      setErrorSubida(mensajeDeError(error));
    }
  };

  const confirmarBorrado = async () => {
    if (!fotoABorrar || borrado.isPending) return;
    try {
      await borrado.mutateAsync(fotoABorrar.id);
      haptica.exito();
      setFotoABorrar(null);
      setAvisoPantalla({ tipo: 'informacion', texto: t.borradaExito });
    } catch (error) {
      haptica.error();
      setFotoABorrar(null);
      setAvisoPantalla({ tipo: 'error', texto: mensajeDeError(error) });
    }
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
      <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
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
          <Text style={[tipografia.ayudaFuerte, estilos.cifra, { color: colores.colorTinta }]}>
            {t.contador(total, MAXIMO_FOTOS_PORTAFOLIO)}
          </Text>
        </View>
      </View>

      <FlatList
        testID="lista-mis-trabajos"
        data={fotos}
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
                <Boton
                  etiqueta={t.agregar}
                  deshabilitado={!enLinea || enLimite || !barberiaId || !perfilId}
                  alPresionar={abrirHojaAgregar}
                  testID="boton-agregar-trabajo"
                />
              </View>
              {!enLinea ? <NotaSinConexion /> : null}
              {enLimite ? <Aviso tipo="informacion" mensaje={t.limiteAlcanzado} /> : null}
              {avisoPantalla ? (
                <Aviso
                  tipo={avisoPantalla.tipo}
                  mensaje={avisoPantalla.texto}
                  testID="aviso-mis-trabajos"
                />
              ) : null}
            </View>
          </Entrada>
        }
        renderItem={({ item }) => {
          const nombreEstilo = nombreEstiloCorte(item.estilo);
          return (
            <View
              style={[
                estilos.tarjetaFoto,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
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
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.borrarEtiqueta(nombreEstilo)}
                  disabled={!enLinea || borrado.isPending}
                  hitSlop={espacios.espacio1}
                  onPress={() => {
                    haptica.toque();
                    setFotoABorrar(item);
                  }}
                  style={[
                    estilos.botonBorrar,
                    {
                      backgroundColor: conAlfa(colores.colorFondo, 0.92),
                      opacity: enLinea ? 1 : 0.45,
                    },
                  ]}
                  testID={`boton-borrar-foto-${item.id}`}
                >
                  <Icono nombre="basura" color={colores.colorError} tamano={18} />
                </Pressable>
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
            </View>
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
                style={[tipografia.tituloSeccion, estilos.centrado, { color: colores.colorTinta }]}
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
          { paddingBottom: margenes.bottom + espacios.espacio5 },
        ]}
      />

      {/* Hoja para subir nueva foto */}
      <HojaInferior
        visible={hojaAgregarAbierta}
        alCerrar={cerrarHojaAgregar}
        etiquetaCerrar={tBorrar.cancelar}
        testID="hoja-agregar-trabajo"
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={estilos.contenidoHoja}
        >
          <TituloDestacado tramos={[tAgregar.titulo[0], { texto: tAgregar.titulo[1] }]} />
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
            <View style={estilos.chipsEstilos}>
              {ESTILOS_CORTE.map((estilo) => (
                <Chip
                  key={estilo.codigo}
                  etiqueta={estilo.nombre}
                  seleccionado={estiloElegido === estilo.codigo}
                  alPresionar={() => {
                    estiloTocadoRef.current = true;
                    setEstiloElegido(estilo.codigo);
                  }}
                  testID={`chip-estilo-${estilo.codigo}`}
                />
              ))}
            </View>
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
                  backgroundColor: consentimiento ? colores.colorPrimario : colores.colorSuperficie,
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

          {errorSubida ? <Aviso mensaje={errorSubida} testID="error-subida-portafolio" /> : null}

          <Boton
            etiqueta={subida.isPending ? tAgregar.publicando : tAgregar.publicar}
            cargando={subida.isPending}
            deshabilitado={!puedePublicar}
            alPresionar={() => void publicar()}
            testID="boton-publicar-trabajo"
          />
        </ScrollView>
      </HojaInferior>

      {/* Hoja de confirmación de borrado */}
      <HojaInferior
        visible={fotoABorrar !== null}
        alCerrar={() => {
          if (!borrado.isPending) setFotoABorrar(null);
        }}
        etiquetaCerrar={tBorrar.cancelar}
        testID="hoja-borrar-trabajo"
      >
        <View style={estilos.contenidoHoja}>
          <TituloDestacado tramos={[tBorrar.titulo[0], { texto: tBorrar.titulo[1] }]} />
          <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
            {tBorrar.texto}
          </Text>
          <Boton
            etiqueta={tBorrar.confirmar}
            tipo="peligro"
            cargando={borrado.isPending}
            alPresionar={() => void confirmarBorrado()}
            testID="boton-confirmar-borrar-foto"
          />
          <Boton
            etiqueta={tBorrar.cancelar}
            tipo="secundario"
            deshabilitado={borrado.isPending}
            alPresionar={() => setFotoABorrar(null)}
            testID="boton-cancelar-borrar-foto"
          />
        </View>
      </HojaInferior>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: espacios.espacio4,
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
  botonBorrar: {
    alignItems: 'center',
    borderRadius: radios.radioPestana,
    height: 44,
    justifyContent: 'center',
    position: 'absolute',
    right: espacios.espacio2,
    top: espacios.espacio2,
    width: 44,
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
  bloque: { gap: espacios.espacio2 },
  filaEncabezadoEstilo: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: espacios.espacio2,
  },
  chipsEstilos: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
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
