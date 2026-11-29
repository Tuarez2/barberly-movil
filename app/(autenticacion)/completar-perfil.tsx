// Completa tu perfil (D-40, HU-AUT-02). Sin nodo en Figma: se arma con los componentes base. Una cuenta
// creada con Firebase no tiene teléfono (perfilCompleto falso); se pide antes de la pantalla del rol
// y se guarda con PATCH /usuarios/yo.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { ErrorApi } from '@/api/cliente';
import { esquemaNombre, esquemaTelefono } from '@/api/contrato';
import { editarPerfil } from '@/api/usuarios';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { olvidarRegistroPendiente, telefonoPendiente } from '@/firebase/acceso';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';

const t = textos.completarPerfil;
const esquemaFormulario = z.object({ nombre: esquemaNombre, telefono: esquemaTelefono });
type Entrada = z.input<typeof esquemaFormulario>;
type Salida = z.output<typeof esquemaFormulario>;
type Campo = keyof Entrada;
const CAMPOS: Campo[] = ['nombre', 'telefono'];

export default function CompletarPerfil() {
  const { estado, perfil } = useSesion();
  if (estado === 'sin-sesion') return <Redirect href="/bienvenida" />;
  if (!perfil) return <PantallaCarga />;
  return (
    <Formulario
      nombre={perfil.nombre}
      telefono={perfil.telefono ?? telefonoPendiente(perfil.correo) ?? ''}
    />
  );
}

function Formulario({ nombre, telefono }: { nombre: string; telefono: string }) {
  const router = useRouter();
  const { salir } = useSesion();
  const cerrarSesion = () => {
    olvidarRegistroPendiente();
    void salir();
  };
  const clienteConsultas = useQueryClient();
  const { control, handleSubmit, setError } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquemaFormulario),
    defaultValues: { nombre, telefono },
  });

  const mutacion = useMutation({
    mutationFn: editarPerfil,
    onSuccess: async () => {
      haptica.exito();
      olvidarRegistroPendiente();
      // Con el perfil al día, el inicio lleva a la pantalla del rol.
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      router.replace('/');
    },
    onError: (error) => {
      haptica.error();
      for (const [campo, mensaje] of Object.entries(erroresPorCampo(error))) {
        if (CAMPOS.includes(campo as Campo)) setError(campo as Campo, { message: mensaje });
      }
    },
  });

  const porCampo =
    mutacion.error instanceof ErrorApi &&
    mutacion.error.codigo === 'DATOS_INVALIDOS' &&
    Object.keys(erroresPorCampo(mutacion.error)).some((campo) => CAMPOS.includes(campo as Campo));
  const errorGeneral = mutacion.isError && !porCampo ? mensajeDeError(mutacion.error) : null;
  const enviar = handleSubmit((datos) => mutacion.mutate(datos));

  return (
    <PantallaFormulario titulo={t.titulo} subtitulo={t.subtitulo}>
      {errorGeneral ? <Aviso mensaje={errorGeneral} testID="aviso-completar-perfil" /> : null}
      <Controller
        control={control}
        name="nombre"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={t.nombre}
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
        name="telefono"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={t.telefono}
            autoComplete="tel"
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            placeholder="0991234567"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            onSubmitEditing={() => enviar()}
            error={fieldState.error?.message}
            testID="campo-telefono"
          />
        )}
      />
      <Boton
        etiqueta={t.guardar}
        cargando={mutacion.isPending}
        alPresionar={enviar}
        testID="boton-completar-perfil"
      />
      <Boton
        etiqueta={t.salir}
        tipo="texto"
        alPresionar={cerrarSesion}
        testID="boton-salir-completar"
      />
    </PantallaFormulario>
  );
}
