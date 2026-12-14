// HU-AUT-01 (AUT-01, D-40, D-53): registro en Firebase y canje del ID token. Nodos 67:286 y 67:324.
// Incluye iconos en campos, boton ojo, prefijo fijo "+593" con 9 digitos (quita 0 inicial), filtro
// de nombre y casilla obligatoria de Terminos y privacidad.
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { esquemaClave, esquemaCorreo, esquemaNombre, NOMBRE_MAXIMO } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { CasillaTerminos } from '@/componentes/casilla-terminos';
import { Icono } from '@/componentes/icono';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { registrarConCorreo } from '@/firebase/acceso';
import { useAcceso } from '@/firebase/usar-acceso';
import { textos } from '@/textos';
import { esCodigo, esDemasiadosIntentos, MENSAJES_ACCESO, mensajeDeError } from '@/textos/errores';
import { useTema } from '@/tema';
import {
  esquemaTelefonoEcuador,
  filtrarNombre,
  filtrarTelefonoEcuador,
} from '@/utilidades/campos-acceso';

const esquemaFormulario = z.object({
  nombre: esquemaNombre,
  correo: esquemaCorreo,
  telefono: esquemaTelefonoEcuador,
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
  const { colores } = useTema();
  const { control, handleSubmit, setError } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquemaFormulario),
    defaultValues: { nombre: '', correo: '', telefono: '', clave: '', aceptarTerminos: false },
  });

  const mutacion = useAcceso(registrarConCorreo);
  const error = mutacion.error;
  const enCampo = esCodigo(error, ...EN_CORREO, ...EN_CLAVE);
  const errorGeneral = mutacion.isError && !enCampo ? mensajeDeError(error, MENSAJES_ACCESO) : null;
  const enviar = handleSubmit((datos) =>
    mutacion.mutate(
      {
        nombre: datos.nombre,
        correo: datos.correo,
        telefono: datos.telefono,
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
            icono="usuario"
            autoCapitalize="words"
            autoComplete="name"
            maxLength={NOMBRE_MAXIMO}
            placeholder={textos.registro.pistaNombre}
            textContentType="name"
            value={field.value}
            onChangeText={(texto) => field.onChange(filtrarNombre(texto))}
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
            icono="correo"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            maxLength={120}
            textContentType="emailAddress"
            placeholder={textos.inicioSesion.pistaCorreo}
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
            icono="telefono"
            prefijo="+593"
            autoComplete="tel"
            keyboardType="number-pad"
            maxLength={10}
            textContentType="telephoneNumber"
            placeholder={textos.registro.pistaTelefono}
            value={field.value}
            onChangeText={(texto) => field.onChange(filtrarTelefonoEcuador(texto))}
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
            icono="candado"
            esClave
            autoComplete="new-password"
            maxLength={72}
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
        iconoIzquierdo={
          <Icono
            nombre="correo"
            color={colores.colorSobrePrimario}
            tamano={18}
            testID="icono-correo-registro"
          />
        }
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
