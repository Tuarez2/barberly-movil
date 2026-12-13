// Bienvenida (54:18, E4B.P T8.59/T8.66) con "Continuar con Google" (AUT-01, AUT-02, D-40).
import { useRouter } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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

const ALTURA_FOTO = 260;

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
      style={{ backgroundColor: colores.colorFondo }}
    >
      {/* T8.66: foto y bloque de marca/texto juntos arriba para evitar huecos vacíos en teléfonos altos. */}
      <View style={estilos.superior}>
        <Image
          accessibilityElementsHidden
          importantForAccessibility="no"
          resizeMode="cover"
          source={require('@/assets/imagenes/foto-portada.jpg')}
          style={estilos.foto}
        />
        <View style={estilos.contenido}>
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
      <View style={[estilos.acciones, { paddingBottom: espacios.espacio5 + margenes.bottom }]}>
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
  pantalla: { flexGrow: 1, justifyContent: 'space-between' },
  superior: { gap: espacios.espacio4 },
  foto: { height: ALTURA_FOTO, width: '100%' },
  contenido: {
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
  },
  acciones: {
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio5,
  },
});
