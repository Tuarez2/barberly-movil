// Bienvenida (54:18, T10.59) con "Continuar con Google" (AUT-01, AUT-02, D-40).
import { useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { IconoGoogle } from '@/componentes/icono-google';
import { DURACION_ENTRADA_INICIO, ESCALONADO_INICIO } from '@/componentes/inicio/constantes-corte';
import { useInicio } from '@/componentes/inicio/contexto-inicio';
import { LogoBarberly } from '@/componentes/logo-barberly';
import { CODIGOS_ACCESO, entrarConGoogle } from '@/firebase/acceso';
import { useAcceso } from '@/firebase/usar-acceso';
import { textos } from '@/textos';
import { esCodigo, esDemasiadosIntentos, MENSAJES_ACCESO, mensajeDeError } from '@/textos/errores';
import { espacios, tipografia, useTema } from '@/tema';

const ALTO_MINIMO_PORTADA = 260;
const ALTO_FUNDIDO = espacios.espacio7 + espacios.espacio5;

export default function Bienvenida() {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const { width: ancho } = useWindowDimensions();
  const google = useAcceso(entrarConGoogle);
  const cancelado = esCodigo(google.error, CODIGOS_ACCESO.googleCancelado);
  const {
    splashActivo,
    fuentesListas,
    contenidoListoParaEntrar,
    ocultarLogoDestino,
    registrarMarcoLogo,
  } = useInicio();
  const [desdeSplash] = useState(splashActivo);
  const [logoLayoutListo, setLogoLayoutListo] = useState(false);
  const logoRef = useRef<ComponentRef<typeof View>>(null);

  // Mide la posición real de <LogoBarberly /> en ventana solo cuando las fuentes ya cargaron,
  // para que el wordmark animado aterrice al píxel sobre el logo sin saltos.
  const medirLogo = useCallback(() => {
    if (!fuentesListas || !splashActivo) return;
    logoRef.current?.measureInWindow?.((x, y, width, height) => {
      if (width > 0 && height > 0) {
        registrarMarcoLogo({ x, y, ancho: width, alto: height });
      }
    });
  }, [fuentesListas, registrarMarcoLogo, splashActivo]);

  useEffect(() => {
    if (!fuentesListas || !splashActivo || !logoLayoutListo) return;
    const id = requestAnimationFrame(medirLogo);
    return () => cancelAnimationFrame(id);
  }, [fuentesListas, logoLayoutListo, medirLogo, splashActivo]);

  const pasoEntrada = desdeSplash ? ESCALONADO_INICIO : undefined;
  const duracionEntrada = desdeSplash ? DURACION_ENTRADA_INICIO : undefined;
  const indiceBase = desdeSplash ? 0 : 1;

  return (
    <ScrollView
      bounces={false}
      contentContainerStyle={estilos.pantalla}
      style={[estilos.desplazamiento, { backgroundColor: colores.colorFondo }]}
    >
      <View style={[estilos.portada, { paddingTop: margenes.top }]} testID="portada-bienvenida">
        <Image
          accessibilityElementsHidden
          importantForAccessibility="no"
          resizeMode="cover"
          source={require('@/assets/imagenes/foto-portada.jpg')}
          style={[StyleSheet.absoluteFill, estilos.foto]}
        />
        {/* El fundido va aparte y con medidas numéricas: en Android un Svg en porcentaje no toma el
            tamaño del bloque y dejaba ver la foto junto al texto (T10.59). */}
        <View pointerEvents="none" style={estilos.fundido} testID="fundido-bienvenida">
          <Svg width={ancho} height={ALTO_FUNDIDO}>
            <Defs>
              <LinearGradient id="degradado-bienvenida" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colores.colorFondo} stopOpacity={0} />
                <Stop offset="0.67" stopColor={colores.colorFondo} stopOpacity={0.94} />
                <Stop offset="1" stopColor={colores.colorFondo} />
              </LinearGradient>
            </Defs>
            <Rect width={ancho} height={ALTO_FUNDIDO} fill="url(#degradado-bienvenida)" />
          </Svg>
        </View>
        <View
          style={[
            estilos.contenido,
            {
              backgroundColor: colores.colorFondo,
              paddingLeft: espacios.espacio4 + margenes.left,
              paddingRight: espacios.espacio4 + margenes.right,
            },
          ]}
          testID="bloque-bienvenida"
        >
          <View
            ref={logoRef}
            collapsable={false}
            onLayout={() => {
              setLogoLayoutListo(true);
              medirLogo();
            }}
            style={[estilos.marcoLogo, ocultarLogoDestino && estilos.logoOculto]}
          >
            {desdeSplash ? (
              <LogoBarberly />
            ) : (
              <Entrada indice={0}>
                <LogoBarberly />
              </Entrada>
            )}
          </View>
          <Entrada
            indice={indiceBase}
            paso={pasoEntrada}
            duracion={duracionEntrada}
            activo={contenidoListoParaEntrar}
          >
            <Text
              accessibilityRole="header"
              style={[tipografia.tituloGrande, { color: colores.colorTinta }]}
            >
              {textos.bienvenida.lema}
            </Text>
          </Entrada>
          <Entrada
            indice={indiceBase + 1}
            paso={pasoEntrada}
            duracion={duracionEntrada}
            activo={contenidoListoParaEntrar}
          >
            <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
              {textos.bienvenida.descripcion}
            </Text>
          </Entrada>
        </View>
      </View>
      <View
        style={[
          estilos.acciones,
          {
            paddingBottom: espacios.espacio5 + margenes.bottom,
            paddingLeft: espacios.espacio4 + margenes.left,
            paddingRight: espacios.espacio4 + margenes.right,
          },
        ]}
      >
        {google.isError ? (
          <Aviso
            tipo={
              cancelado ? 'informacion' : esDemasiadosIntentos(google.error) ? 'espera' : 'error'
            }
            mensaje={mensajeDeError(google.error, MENSAJES_ACCESO)}
            testID="aviso-google"
          />
        ) : null}
        <Entrada
          indice={indiceBase + 2}
          paso={pasoEntrada}
          duracion={duracionEntrada}
          activo={contenidoListoParaEntrar}
        >
          <Boton
            etiqueta={textos.bienvenida.crearCuenta}
            alPresionar={() => router.push('/registro')}
            testID="boton-crear-cuenta"
          />
        </Entrada>
        <Entrada
          indice={indiceBase + 3}
          paso={pasoEntrada}
          duracion={duracionEntrada}
          activo={contenidoListoParaEntrar}
        >
          <Boton
            etiqueta={textos.bienvenida.google}
            tipo="secundario"
            iconoIzquierdo={<IconoGoogle />}
            cargando={google.isPending}
            alPresionar={() => google.mutate()}
            testID="boton-google"
          />
        </Entrada>
        <Entrada
          indice={indiceBase + 4}
          paso={pasoEntrada}
          duracion={duracionEntrada}
          activo={contenidoListoParaEntrar}
        >
          <Boton
            etiqueta={textos.bienvenida.iniciarSesion}
            tipo="texto"
            alPresionar={() => router.push('/iniciar-sesion')}
            testID="boton-ir-iniciar-sesion"
          />
        </Entrada>
      </View>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  desplazamiento: { flex: 1 },
  pantalla: { flexGrow: 1 },
  portada: {
    flexGrow: 1,
    minHeight: ALTO_MINIMO_PORTADA,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  foto: { height: '100%', width: '100%' },
  // Un píxel de solape para que no asome una línea de la foto entre la franja y el bloque.
  fundido: { height: ALTO_FUNDIDO, marginBottom: -1 },
  contenido: { gap: espacios.espacio2 },
  marcoLogo: { alignSelf: 'flex-start' },
  logoOculto: { opacity: 0 },
  acciones: {
    gap: espacios.espacio3,
    paddingTop: espacios.espacio5,
  },
});
