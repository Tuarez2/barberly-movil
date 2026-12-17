// Bienvenida (54:18, T10.59) con "Continuar con Google" (AUT-01, AUT-02, D-40).
import { useRouter } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { IconoGoogle } from '@/componentes/icono-google';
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
  const google = useAcceso(entrarConGoogle);
  const cancelado = esCodigo(google.error, CODIGOS_ACCESO.googleCancelado);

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
        <View
          style={[
            estilos.contenido,
            {
              paddingLeft: espacios.espacio4 + margenes.left,
              paddingRight: espacios.espacio4 + margenes.right,
            },
          ]}
        >
          <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient
                id="fundido-bienvenida"
                gradientUnits="userSpaceOnUse"
                x1={0}
                x2={0}
                y1={0}
                y2={ALTO_FUNDIDO}
              >
                <Stop offset="0" stopColor={colores.colorFondo} stopOpacity={0} />
                <Stop offset="0.67" stopColor={colores.colorFondo} stopOpacity={0.94} />
                <Stop offset="1" stopColor={colores.colorFondo} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#fundido-bienvenida)" />
          </Svg>
          <Entrada indice={0}>
            <LogoBarberly />
          </Entrada>
          <Entrada indice={1}>
            <Text
              accessibilityRole="header"
              style={[tipografia.tituloGrande, { color: colores.colorTinta }]}
            >
              {textos.bienvenida.lema}
            </Text>
          </Entrada>
          <Entrada indice={2}>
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
        <Entrada indice={3}>
          <Boton
            etiqueta={textos.bienvenida.crearCuenta}
            alPresionar={() => router.push('/registro')}
            testID="boton-crear-cuenta"
          />
        </Entrada>
        <Entrada indice={4}>
          <Boton
            etiqueta={textos.bienvenida.google}
            tipo="secundario"
            iconoIzquierdo={<IconoGoogle />}
            cargando={google.isPending}
            alPresionar={() => google.mutate()}
            testID="boton-google"
          />
        </Entrada>
        <Entrada indice={5}>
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
  contenido: {
    gap: espacios.espacio2,
    paddingTop: espacios.espacio7,
  },
  acciones: {
    gap: espacios.espacio3,
    paddingTop: espacios.espacio5,
  },
});
