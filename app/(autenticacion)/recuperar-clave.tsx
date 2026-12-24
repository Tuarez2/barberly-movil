// Recuperar contraseña (AUT-07, D-40, D-81). Sin nodo en Figma: se arma con los componentes base.
// Solicita el enlace a POST /autenticacion/recuperar-clave y muestra el mismo mensaje exista o no la
// cuenta; solo la falta de conexión y el límite de intentos se informan como error.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';

import { useFreno } from '@/utilidades/freno';
import { esquemaRecuperarClave } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { recuperarClave } from '@/firebase/acceso';
import { textos } from '@/textos';
import { esDemasiadosIntentos, mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';

type Entrada = z.input<typeof esquemaRecuperarClave>;
type Salida = z.output<typeof esquemaRecuperarClave>;

export default function RecuperarClave() {
  const router = useRouter();
  const frenar = useFreno();
  const parametros = useLocalSearchParams<{ correo?: string }>();
  const { control, handleSubmit, getValues } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquemaRecuperarClave),
    defaultValues: { correo: parametros.correo ?? '' },
  });

  const mutacion = useMutation({
    mutationFn: ({ correo }: Salida) => recuperarClave(correo),
    onSuccess: () => haptica.exito(),
    onError: () => haptica.error(),
  });

  const enviar = handleSubmit((datos) => mutacion.mutate(datos));

  return (
    <PantallaFormulario
      titulo={textos.recuperarClave.tituloPremium}
      subtitulo={textos.recuperarClave.subtitulo}
      respaldoVolver="/bienvenida"
    >
      {mutacion.isError ? (
        <Aviso
          tipo={esDemasiadosIntentos(mutacion.error) ? 'espera' : 'error'}
          mensaje={mensajeDeError(mutacion.error)}
          testID="aviso-recuperar-clave"
        />
      ) : null}
      {mutacion.isSuccess ? (
        <Aviso
          tipo="informacion"
          mensaje={textos.recuperarClave.enviado}
          testID="aviso-enlace-enviado"
        />
      ) : null}
      <Controller
        control={control}
        name="correo"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={textos.recuperarClave.correo}
            icono="correo"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            keyboardType="email-address"
            spellCheck={false}
            textContentType="emailAddress"
            placeholder={textos.inicioSesion.pistaCorreo}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            onSubmitEditing={() => enviar()}
            error={fieldState.error?.message}
            testID="campo-correo"
          />
        )}
      />
      <Boton
        etiqueta={textos.recuperarClave.enviar}
        cargando={mutacion.isPending}
        etiquetaEnCurso={textos.enCurso.enviando}
        alPresionar={enviar}
        testID="boton-enviar-enlace"
      />
      <Boton
        etiqueta={textos.recuperarClave.volverInicio}
        tipo="texto"
        alPresionar={() =>
          frenar(() =>
            router.replace({
              pathname: '/iniciar-sesion',
              params: { correo: getValues('correo') },
            }),
          )
        }
        testID="boton-volver-inicio"
      />
    </PantallaFormulario>
  );
}
