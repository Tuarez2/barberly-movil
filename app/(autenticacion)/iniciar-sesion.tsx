// HU-AUT-02 (AUT-02, D-40): correo y contraseña en Firebase y canje del ID token. Estados:
// credenciales inválidas (67:201) y demasiados intentos (67:251, de Firebase o del canje).
// D-117: encabezado premium; con credenciales incorrectas se conserva el correo y se vacía y enfoca
// solo la contraseña; el aviso queda hasta que la persona escriba de nuevo; Google cancelado no avisa.
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useRef } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, type TextInput, View } from 'react-native';
import { z } from 'zod';

import { useFreno } from '@/utilidades/freno';
import { esquemaCorreo } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { EnlaceDosTonos } from '@/componentes/enlace-dos-tonos';
import { EnlaceFormulario } from '@/componentes/enlace-formulario';
import { IconoGoogle } from '@/componentes/icono-google';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { SeparadorTexto } from '@/componentes/separador-texto';
import { CODIGOS_ACCESO, entrarConCorreo, entrarConGoogle } from '@/firebase/acceso';
import { useAcceso } from '@/firebase/usar-acceso';
import { textos } from '@/textos';
import { esCodigo, esDemasiadosIntentos, MENSAJES_ACCESO, mensajeDeError } from '@/textos/errores';
import { espacios } from '@/tema';

const esquemaFormulario = z.object({
  correo: esquemaCorreo,
  clave: z.string().min(1, 'Escribe tu contraseña'),
});
type Entrada = z.input<typeof esquemaFormulario>;
type Salida = z.output<typeof esquemaFormulario>;

// Firebase responde lo mismo para una cuenta inexistente y para una contraseña equivocada.
const CREDENCIALES_INCORRECTAS = [
  'auth/invalid-credential',
  'auth/wrong-password',
  'auth/user-not-found',
] as const;

export default function IniciarSesion() {
  const router = useRouter();
  const frenar = useFreno();
  const parametros = useLocalSearchParams<{ correo?: string }>();
  const { control, handleSubmit, setError, setValue, clearErrors, getValues } = useForm<
    Entrada,
    unknown,
    Salida
  >({
    resolver: zodResolver(esquemaFormulario),
    defaultValues: { correo: parametros.correo ?? '', clave: '' },
  });

  const claveRef = useRef<ComponentRef<typeof TextInput>>(null);

  const mutacion = useAcceso(entrarConCorreo);
  const google = useAcceso(entrarConGoogle);
  const googleCancelado = esCodigo(google.error, CODIGOS_ACCESO.googleCancelado);
  const error = mutacion.error;
  const correoInvalido = esCodigo(error, 'auth/invalid-email');
  const enEspera = esDemasiadosIntentos(error);
  const credencialesIncorrectas = esCodigo(error, ...CREDENCIALES_INCORRECTAS);
  const errorGeneral =
    mutacion.isError && !correoInvalido ? mensajeDeError(error, MENSAJES_ACCESO) : null;

  // Solo la contraseña: el correo queda y la regla «Escribe tu contraseña» no se dispara.
  useEffect(() => {
    if (!esCodigo(error, ...CREDENCIALES_INCORRECTAS)) return;
    setValue('clave', '', { shouldValidate: false });
    clearErrors('clave');
    claveRef.current?.focus();
  }, [error, setValue, clearErrors]);

  const enviar = handleSubmit((datos) =>
    mutacion.mutate(datos, {
      onError: (fallo) => {
        if (esCodigo(fallo, 'auth/invalid-email')) {
          setError('correo', { message: mensajeDeError(fallo) });
        }
      },
    }),
  );
  // Tras el aviso de espera o de credenciales incorrectas, escribir de nuevo lo retira.
  const alEscribir = (cambiar: (valor: string) => void) => (valor: string) => {
    if (enEspera || credencialesIncorrectas) mutacion.reset();
    cambiar(valor);
  };

  return (
    <PantallaFormulario
      titulo={textos.inicioSesion.tituloPremium}
      subtitulo={textos.inicioSesion.subtitulo}
      respaldoVolver="/bienvenida"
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
            autoCorrect={false}
            keyboardType="email-address"
            returnKeyType="next"
            spellCheck={false}
            submitBehavior="submit"
            textContentType="emailAddress"
            placeholder={textos.inicioSesion.pistaCorreo}
            value={field.value}
            onChangeText={alEscribir(field.onChange)}
            onBlur={field.onBlur}
            onSubmitEditing={() => claveRef.current?.focus()}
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
              ref={claveRef}
              etiqueta={textos.inicioSesion.clave}
              icono="candado"
              esClave
              autoComplete="current-password"
              returnKeyType="done"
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
        <EnlaceFormulario
          etiqueta={textos.inicioSesion.olvideClave}
          alPresionar={() =>
            frenar(() =>
              router.push({
                pathname: '/recuperar-clave',
                params: { correo: getValues('correo') },
              }),
            )
          }
          testID="boton-olvide-clave"
        />
      </View>
      <Boton
        etiqueta={textos.inicioSesion.entrar}
        cargando={mutacion.isPending}
        etiquetaEnCurso={textos.enCurso.entrando}
        deshabilitado={enEspera || google.isPending}
        alPresionar={enviar}
        testID="boton-iniciar-sesion"
      />
      <SeparadorTexto texto={textos.inicioSesion.separadorGoogle} />
      {google.isError && !googleCancelado ? (
        <Aviso
          tipo={esDemasiadosIntentos(google.error) ? 'espera' : 'error'}
          mensaje={mensajeDeError(google.error, MENSAJES_ACCESO)}
          testID="aviso-google"
        />
      ) : null}
      <Boton
        etiqueta={textos.bienvenida.google}
        tipo="secundario"
        iconoIzquierdo={<IconoGoogle />}
        cargando={google.isPending}
        etiquetaEnCurso={textos.enCurso.entrando}
        deshabilitado={mutacion.isPending}
        alPresionar={() => google.mutate()}
        testID="boton-google"
      />
      <EnlaceDosTonos
        pregunta={textos.inicioSesion.sinCuentaPrefijo}
        accion={textos.inicioSesion.sinCuentaAccion}
        etiquetaAccesible={textos.inicioSesion.sinCuenta}
        alPresionar={() => frenar(() => router.replace('/registro'))}
        testID="boton-ir-registro"
      />
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  bloqueClave: { gap: espacios.espacio1 },
});
