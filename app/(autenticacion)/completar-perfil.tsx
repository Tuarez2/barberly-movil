// Completa tu perfil (D-40, D-53, HU-AUT-02). Una cuenta creada con Firebase no tiene teléfono
// (perfilCompleto falso). Si terminosVigentes es falso, exige la casilla y llama PRIMERO a
// POST /usuarios/yo/aceptar-terminos y DESPUÉS a PATCH /usuarios/yo (RN-CTA-A). Tras completar el
// primer registro muestra "¿Cómo usarás Barberly?" hasta que el usuario elige (por usuarioId).
// T8.31: un nombre por defecto ("Cliente" o "Usuario") no se precarga: el campo empieza vacío y es
// obligatorio.
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { almacenSesion } from '@/api/almacen-sesion';
import { ErrorApi } from '@/api/cliente';
import { esquemaNombre, NOMBRE_MAXIMO, VERSION_TERMINOS_VIGENTE } from '@/api/contrato';
import { aceptarTerminos, editarPerfil } from '@/api/usuarios';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { CasillaTerminos } from '@/componentes/casilla-terminos';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { olvidarRegistroPendiente, telefonoPendiente } from '@/firebase/acceso';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import {
  digitosTelefonoEcuador,
  esquemaTelefonoEcuador,
  filtrarNombre,
  filtrarTelefonoEcuador,
  nombreInicialPerfil,
} from '@/utilidades/campos-acceso';
import { haptica } from '@/utilidades/haptica';

const t = textos.completarPerfil;
const esquemaFormulario = z.object({
  nombre: z
    .string()
    .refine((valor) => valor.trim() !== '', t.nombreObligatorio)
    .pipe(esquemaNombre),
  telefono: esquemaTelefonoEcuador,
});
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
      usuarioId={perfil.id}
      nombre={filtrarNombre(nombreInicialPerfil(perfil.nombre))}
      telefono={digitosTelefonoEcuador(perfil.telefono ?? telefonoPendiente(perfil.correo))}
      requiereTerminos={!perfil.terminosVigentes}
      versionTerminos={perfil.versionTerminosVigente ?? VERSION_TERMINOS_VIGENTE}
    />
  );
}

interface PropiedadesFormulario {
  usuarioId: string;
  nombre: string;
  telefono: string;
  requiereTerminos: boolean;
  versionTerminos: string;
}

function Formulario({
  usuarioId,
  nombre,
  telefono,
  requiereTerminos,
  versionTerminos,
}: PropiedadesFormulario) {
  const router = useRouter();
  const { salir, iniciarEleccionUso } = useSesion();
  const [terminosMarcados, setTerminosMarcados] = useState(false);
  const [errorTerminos, setErrorTerminos] = useState<string | undefined>();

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
    mutationFn: async (datos: Salida) => {
      // D-53: antes de guardar, para que cerrar la app en cualquier punto retome la elección.
      if (!(await almacenSesion.bienvenidaUsoVista(usuarioId))) {
        await iniciarEleccionUso(usuarioId);
      }
      // D-53, RN-CTA-A: PATCH /usuarios/yo no esta en la lista blanca de TERMINOS_PENDIENTES;
      // se llama primero a POST /usuarios/yo/aceptar-terminos y luego a PATCH /usuarios/yo.
      if (requiereTerminos) {
        await aceptarTerminos(versionTerminos);
      }
      return editarPerfil(datos);
    },
    onSuccess: async () => {
      haptica.exito();
      olvidarRegistroPendiente();
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      const yaVista = await almacenSesion.bienvenidaUsoVista(usuarioId);
      router.replace(yaVista ? '/' : '/como-usaras');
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
  const enviar = handleSubmit((datos) => {
    if (requiereTerminos && !terminosMarcados) {
      setErrorTerminos(textos.terminos.obligatorio);
      return;
    }
    setErrorTerminos(undefined);
    mutacion.mutate(datos);
  });

  return (
    <PantallaFormulario titulo={t.titulo} subtitulo={t.subtitulo} ocultarVolver>
      {errorGeneral ? <Aviso mensaje={errorGeneral} testID="aviso-completar-perfil" /> : null}
      <Controller
        control={control}
        name="nombre"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={t.nombre}
            icono="usuario"
            autoCapitalize="words"
            autoComplete="name"
            maxLength={NOMBRE_MAXIMO}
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
        name="telefono"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={t.telefono}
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
            onSubmitEditing={() => enviar()}
            error={fieldState.error?.message}
            testID="campo-telefono"
          />
        )}
      />
      {requiereTerminos ? (
        <CasillaTerminos
          marcado={terminosMarcados}
          alCambiar={(valor) => {
            setTerminosMarcados(valor);
            if (valor) setErrorTerminos(undefined);
          }}
          error={errorTerminos}
          deshabilitado={mutacion.isPending}
        />
      ) : null}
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
