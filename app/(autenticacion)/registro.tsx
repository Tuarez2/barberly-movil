// HU-AUT-01 (AUT-01, D-40, D-53, D-116): registro en Firebase y canje del ID token. Nodos 67:286 y
// 67:324. Sin teléfono: se pide al confirmar la primera cita. Sin «Continuar con Google» (va en la
// Bienvenida, Iniciar sesión y la hoja del invitado): nombre, correo, contraseña con requisitos en
// vivo y la casilla de términos.
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { type ComponentRef, useRef } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { TextInput } from 'react-native';
import { z } from 'zod';

import { useFreno } from '@/utilidades/freno';
import { esquemaClave, esquemaCorreo, esquemaNombre, NOMBRE_MAXIMO } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { CasillaTerminos } from '@/componentes/casilla-terminos';
import { EnlaceDosTonos } from '@/componentes/enlace-dos-tonos';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { espacioParaRequisitos, RequisitosClave } from '@/componentes/requisitos-clave';
import { registrarConCorreo } from '@/firebase/acceso';
import { useAcceso } from '@/firebase/usar-acceso';
import { listaRequisitosClave, requisitosDeClave } from '@/perfil/clave-nueva';
import { textos } from '@/textos';
import { esCodigo, esDemasiadosIntentos, MENSAJES_ACCESO, mensajeDeError } from '@/textos/errores';
import { espacios } from '@/tema';
import { filtrarNombre } from '@/utilidades/campos-acceso';

const esquemaFormulario = z.object({
  nombre: esquemaNombre,
  correo: esquemaCorreo,
  clave: esquemaClave,
  aceptarTerminos: z.boolean().refine((valor) => valor, textos.terminos.obligatorio),
});
type Entrada = z.input<typeof esquemaFormulario>;
type Salida = z.output<typeof esquemaFormulario>;

// Errores de Firebase que se marcan en su campo; el resto va en el aviso.
const EN_CORREO = ['auth/email-already-in-use', 'auth/invalid-email'];
const EN_CLAVE = ['auth/weak-password'];

export default function Registro() {
  const router = useRouter();
  const frenar = useFreno();
  const { control, handleSubmit, setError } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquemaFormulario),
    defaultValues: { nombre: '', correo: '', clave: '', aceptarTerminos: false },
  });
  const claveEscrita = useWatch({ control, name: 'clave' });
  const requisitos = listaRequisitosClave(requisitosDeClave(claveEscrita));
  const correoRef = useRef<ComponentRef<typeof TextInput>>(null);
  const claveRef = useRef<ComponentRef<typeof TextInput>>(null);

  const mutacion = useAcceso(registrarConCorreo);
  const error = mutacion.error;
  const enCampo = esCodigo(error, ...EN_CORREO, ...EN_CLAVE);
  const errorGeneral = mutacion.isError && !enCampo ? mensajeDeError(error, MENSAJES_ACCESO) : null;
  const enviar = handleSubmit((datos) =>
    mutacion.mutate(
      {
        nombre: datos.nombre,
        correo: datos.correo,
        clave: datos.clave,
        aceptarTerminos: true,
      },
      {
        onError: (fallo) => {
          if (esCodigo(fallo, ...EN_CORREO)) setError('correo', { message: mensajeDeError(fallo) });
          if (esCodigo(fallo, ...EN_CLAVE)) setError('clave', { message: mensajeDeError(fallo) });
        },
      },
    ),
  );

  return (
    <PantallaFormulario
      titulo={textos.registro.tituloPremium}
      subtitulo={textos.registro.subtitulo}
      respaldoVolver="/bienvenida"
      // Con el teclado abierto, los requisitos de la contraseña (justo debajo del campo) siguen a la vista.
      espacioSobreTeclado={espacios.espacio6 + espacioParaRequisitos(requisitos.length)}
    >
      {errorGeneral ? (
        <Aviso
          tipo={esDemasiadosIntentos(error) ? 'espera' : 'error'}
          mensaje={errorGeneral}
          testID="aviso-registro"
        />
      ) : null}
      <Controller
        control={control}
        name="nombre"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={textos.registro.nombre}
            icono="usuario"
            autoCapitalize="words"
            autoComplete="name"
            maxLength={NOMBRE_MAXIMO}
            placeholder={textos.registro.pistaNombre}
            returnKeyType="next"
            submitBehavior="submit"
            textContentType="name"
            value={field.value}
            onChangeText={(texto) => field.onChange(filtrarNombre(texto))}
            onBlur={field.onBlur}
            onSubmitEditing={() => correoRef.current?.focus()}
            error={fieldState.error?.message}
            testID="campo-nombre"
          />
        )}
      />
      <Controller
        control={control}
        name="correo"
        render={({ field, fieldState }) => (
          <CampoTexto
            ref={correoRef}
            etiqueta={textos.registro.correo}
            icono="correo"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            keyboardType="email-address"
            maxLength={120}
            returnKeyType="next"
            spellCheck={false}
            submitBehavior="submit"
            textContentType="emailAddress"
            placeholder={textos.inicioSesion.pistaCorreo}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            onSubmitEditing={() => claveRef.current?.focus()}
            error={fieldState.error?.message}
            testID="campo-correo"
          />
        )}
      />
      <Controller
        control={control}
        name="clave"
        render={({ field, fieldState }) => (
          <CampoTexto
            ref={claveRef}
            etiqueta={textos.registro.clave}
            icono="candado"
            esClave
            autoComplete="new-password"
            maxLength={72}
            returnKeyType="done"
            textContentType="newPassword"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            onSubmitEditing={() => enviar()}
            error={fieldState.error?.message}
            placeholder={textos.registro.pistaClave}
            testID="campo-clave"
          />
        )}
      />
      <RequisitosClave requisitos={requisitos} />
      <Controller
        control={control}
        name="aceptarTerminos"
        render={({ field, fieldState }) => (
          <CasillaTerminos
            marcado={field.value}
            alCambiar={field.onChange}
            error={fieldState.error?.message}
            deshabilitado={mutacion.isPending}
          />
        )}
      />
      <Boton
        etiqueta={textos.registro.crear}
        cargando={mutacion.isPending}
        etiquetaEnCurso={textos.enCurso.creandoCuenta}
        alPresionar={enviar}
        testID="boton-registro"
      />
      <EnlaceDosTonos
        pregunta={textos.registro.conCuentaPrefijo}
        accion={textos.registro.conCuentaAccion}
        alPresionar={() => frenar(() => router.replace('/iniciar-sesion'))}
        testID="enlace-ir-iniciar-sesion"
      />
    </PantallaFormulario>
  );
}
