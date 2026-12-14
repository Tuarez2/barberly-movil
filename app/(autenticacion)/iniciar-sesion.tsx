// HU-AUT-02 (AUT-02, D-40): correo y contraseña en Firebase y canje del ID token. Estados:
// credenciales inválidas (67:201) y demasiados intentos (67:251, de Firebase o del canje).
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';

import { esquemaCorreo } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { IconoGoogle } from '@/componentes/icono-google';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { CODIGOS_ACCESO, entrarConCorreo, entrarConGoogle } from '@/firebase/acceso';
import { useAcceso } from '@/firebase/usar-acceso';
import { textos } from '@/textos';
import { esCodigo, esDemasiadosIntentos, MENSAJES_ACCESO, mensajeDeError } from '@/textos/errores';
import { espacios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const esquemaFormulario = z.object({
  correo: esquemaCorreo,
  clave: z.string().min(1, 'Escribe tu contraseña'),
});
type Entrada = z.input<typeof esquemaFormulario>;
type Salida = z.output<typeof esquemaFormulario>;

export default function IniciarSesion() {
  const router = useRouter();
  const { colores } = useTema();
  const parametros = useLocalSearchParams<{ correo?: string }>();
  const { control, handleSubmit, setError, getValues } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquemaFormulario),
    defaultValues: { correo: parametros.correo ?? '', clave: '' },
  });

  const mutacion = useAcceso(entrarConCorreo);
  const google = useAcceso(entrarConGoogle);
  const googleCancelado = esCodigo(google.error, CODIGOS_ACCESO.googleCancelado);
  const error = mutacion.error;
  const correoInvalido = esCodigo(error, 'auth/invalid-email');
  const enEspera = esDemasiadosIntentos(error);
  const errorGeneral =
    mutacion.isError && !correoInvalido ? mensajeDeError(error, MENSAJES_ACCESO) : null;

  const enviar = handleSubmit((datos) =>
    mutacion.mutate(datos, {
      onError: (fallo) => {
        if (esCodigo(fallo, 'auth/invalid-email')) {
          setError('correo', { message: mensajeDeError(fallo) });
        }
      },
    }),
  );
  // Tras el aviso de espera, escribir de nuevo habilita el botón.
  const alEscribir = (cambiar: (valor: string) => void) => (valor: string) => {
    if (enEspera) mutacion.reset();
    cambiar(valor);
  };

  return (
    <PantallaFormulario
      titulo={textos.inicioSesion.titulo}
      subtitulo={textos.inicioSesion.subtitulo}
    >
      {errorGeneral ? (
        <Aviso
          tipo={enEspera ? 'espera' : 'error'}
          mensaje={errorGeneral}
          testID="aviso-inicio-sesion"
        />
      ) : null}
      <Controller
        control={control}
        name="correo"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={textos.inicioSesion.correo}
            icono="correo"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            placeholder={textos.inicioSesion.pistaCorreo}
            value={field.value}
            onChangeText={alEscribir(field.onChange)}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            testID="campo-correo"
          />
        )}
      />
      <View style={estilos.bloqueClave}>
        <Controller
          control={control}
          name="clave"
          render={({ field, fieldState }) => (
            <CampoTexto
              etiqueta={textos.inicioSesion.clave}
              icono="candado"
              esClave
              autoComplete="current-password"
              textContentType="password"
              placeholder={textos.inicioSesion.pistaClave}
              value={field.value}
              onChangeText={alEscribir(field.onChange)}
              onBlur={field.onBlur}
              onSubmitEditing={() => enviar()}
              error={fieldState.error?.message}
              testID="campo-clave"
            />
          )}
        />
        <View style={estilos.olvideContenedor}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={textos.inicioSesion.olvideClave}
            hitSlop={espacios.espacio2}
            onPress={() => {
              haptica.toque();
              router.push({
                pathname: '/recuperar-clave',
                params: { correo: getValues('correo') },
              });
            }}
            style={estilos.olvideEnlace}
            testID="boton-olvide-clave"
          >
            <Text style={[tipografia.textoChicoMedio, { color: colores.colorTextoSecundario }]}>
              {textos.inicioSesion.olvideClave}
            </Text>
          </Pressable>
        </View>
      </View>
      <Boton
        etiqueta={textos.inicioSesion.entrar}
        cargando={mutacion.isPending}
        deshabilitado={enEspera || google.isPending}
        alPresionar={enviar}
        testID="boton-iniciar-sesion"
      />
      <View accessibilityElementsHidden style={estilos.separador}>
        <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
        <Text
          style={[
            tipografia.textoChicoMedio,
            estilos.textoSeparador,
            { color: colores.colorTextoSecundario },
          ]}
        >
          {textos.inicioSesion.separadorGoogle}
        </Text>
        <View style={[estilos.linea, { backgroundColor: colores.colorBorde }]} />
      </View>
      {google.isError ? (
        <Aviso
          tipo={
            googleCancelado
              ? 'informacion'
              : esDemasiadosIntentos(google.error)
                ? 'espera'
                : 'error'
          }
          mensaje={mensajeDeError(google.error, MENSAJES_ACCESO)}
          testID="aviso-google"
        />
      ) : null}
      <Boton
        etiqueta={textos.bienvenida.google}
        tipo="secundario"
        iconoIzquierdo={<IconoGoogle />}
        cargando={google.isPending}
        deshabilitado={mutacion.isPending}
        alPresionar={() => google.mutate()}
        testID="boton-google"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={textos.inicioSesion.sinCuenta}
        hitSlop={espacios.espacio2}
        onPress={() => {
          haptica.toque();
          router.replace('/registro');
        }}
        style={estilos.sinCuenta}
        testID="boton-ir-registro"
      >
        <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
          {textos.inicioSesion.sinCuentaPrefijo}
          <Text
            style={[tipografia.textoChicoFuerte, estilos.subrayado, { color: colores.colorTinta }]}
          >
            {textos.inicioSesion.sinCuentaAccion}
          </Text>
        </Text>
      </Pressable>
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  bloqueClave: { gap: espacios.espacio1 },
  olvideContenedor: { alignItems: 'flex-end' },
  olvideEnlace: { justifyContent: 'center', minHeight: 36, paddingVertical: espacios.espacio1 },
  separador: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio1,
  },
  textoSeparador: { paddingHorizontal: espacios.espacio1 },
  linea: {
    flex: 1,
    height: 1,
  },
  sinCuenta: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingVertical: espacios.espacio2,
  },
  subrayado: { textDecorationLine: 'underline' },
});
