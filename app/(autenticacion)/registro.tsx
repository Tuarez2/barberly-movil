// HU-AUT-01 (AUT-01, D-40): la cuenta se crea en Firebase y el ID token se canjea en la API. Con
// errores: nodo 67:324. El correo nuevo pasa por Verifica tu correo; el teléfono escrito aquí
// rellena Completa tu perfil.
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { esquemaClave, esquemaCorreo, esquemaNombre, esquemaTelefono } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { registrarConCorreo } from '@/firebase/acceso';
import { useAcceso } from '@/firebase/usar-acceso';
import { textos } from '@/textos';
import { esCodigo, esDemasiadosIntentos, MENSAJES_ACCESO, mensajeDeError } from '@/textos/errores';

const esquemaFormulario = z.object({
  nombre: esquemaNombre,
  correo: esquemaCorreo,
  telefono: esquemaTelefono,
  clave: esquemaClave,
});
type Entrada = z.input<typeof esquemaFormulario>;
type Salida = z.output<typeof esquemaFormulario>;

// Errores de Firebase que se marcan en su campo; el resto va en el aviso.
const EN_CORREO = ['auth/email-already-in-use', 'auth/invalid-email'];
const EN_CLAVE = ['auth/weak-password'];

export default function Registro() {
  const router = useRouter();
  const { control, handleSubmit, setError } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquemaFormulario),
    defaultValues: { nombre: '', correo: '', telefono: '', clave: '' },
  });

  const mutacion = useAcceso(registrarConCorreo);
  const error = mutacion.error;
  const enCampo = esCodigo(error, ...EN_CORREO, ...EN_CLAVE);
  const errorGeneral = mutacion.isError && !enCampo ? mensajeDeError(error, MENSAJES_ACCESO) : null;
  const enviar = handleSubmit((datos) =>
    mutacion.mutate(datos, {
      onError: (fallo) => {
        if (esCodigo(fallo, ...EN_CORREO)) setError('correo', { message: mensajeDeError(fallo) });
        if (esCodigo(fallo, ...EN_CLAVE)) setError('clave', { message: mensajeDeError(fallo) });
      },
    }),
  );

  return (
    <PantallaFormulario titulo={textos.registro.titulo} subtitulo={textos.registro.subtitulo}>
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
            autoComplete="name"
            textContentType="name"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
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
            etiqueta={textos.registro.correo}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            placeholder="tu@correo.com"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            testID="campo-correo"
          />
        )}
      />
      <Controller
        control={control}
        name="telefono"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={textos.registro.telefono}
            autoComplete="tel"
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            placeholder="0991234567"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            testID="campo-telefono"
          />
        )}
      />
      <Controller
        control={control}
        name="clave"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={textos.registro.clave}
            esClave
            autoComplete="new-password"
            textContentType="newPassword"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            onSubmitEditing={() => enviar()}
            error={fieldState.error?.message}
            placeholder={textos.registro.ayudaClave}
            testID="campo-clave"
          />
        )}
      />
      <Boton
        etiqueta={textos.registro.crear}
        cargando={mutacion.isPending}
        alPresionar={enviar}
        testID="boton-registro"
      />
      <Boton
        etiqueta={textos.registro.conCuenta}
        tipo="texto"
        alPresionar={() => router.replace('/iniciar-sesion')}
      />
    </PantallaFormulario>
  );
}
