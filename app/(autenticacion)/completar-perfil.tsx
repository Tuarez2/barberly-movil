// Completa tu perfil (D-40, D-53, D-116, HU-AUT-02). Se muestra solo lo que falta: el nombre si es
// vacío o por defecto ("Cliente" o "Usuario", T8.31, sin precargar) y, solo en cuentas con alguna
// membresía, el teléfono. Si terminosVigentes es falso, exige la casilla y llama PRIMERO a
// POST /usuarios/yo/aceptar-terminos y DESPUÉS a PATCH /usuarios/yo (RN-CTA-A). Al terminar vuelve a
// la entrada, que decide el destino (¿Cómo usarás Barlis?, destino guardado o el inicio del rol).
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { ErrorApi } from '@/api/cliente';
import {
  type EntradaEdicionPerfil,
  esquemaNombre,
  NOMBRE_MAXIMO,
  VERSION_TERMINOS_VIGENTE,
} from '@/api/contrato';
import { aceptarTerminos, editarPerfil } from '@/api/usuarios';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { CasillaTerminos } from '@/componentes/casilla-terminos';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { olvidarRegistroPendiente } from '@/firebase/acceso';
import { datosFaltantesDelPerfil, type DatosFaltantes } from '@/sesion/perfil-requerido';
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
// El teléfono es opcional en el esquema: solo se exige cuando la cuenta lo necesita (membresía).
const esquemaFormulario = z.object({
  nombre: z
    .string()
    .refine((valor) => valor.trim() !== '', t.nombreObligatorio)
    .pipe(esquemaNombre),
  telefono: z.string(),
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
      key={perfil.id}
      nombre={filtrarNombre(nombreInicialPerfil(perfil.nombre))}
      telefono={digitosTelefonoEcuador(perfil.telefono)}
      faltan={datosFaltantesDelPerfil(perfil)}
      requiereTerminos={!perfil.terminosVigentes}
      versionTerminos={perfil.versionTerminosVigente ?? VERSION_TERMINOS_VIGENTE}
    />
  );
}

interface PropiedadesFormulario {
  nombre: string;
  telefono: string;
  faltan: DatosFaltantes;
  requiereTerminos: boolean;
  versionTerminos: string;
}

function Formulario({
  nombre,
  telefono,
  faltan: faltanAhora,
  requiereTerminos,
  versionTerminos,
}: PropiedadesFormulario) {
  const router = useRouter();
  const { salir } = useSesion();
  // Lo que falta se decide al abrir: al guardar, el perfil se actualiza y los campos no desaparecen
  // a mitad de la acción.
  const [faltan] = useState(faltanAhora);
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
    mutationFn: async (datos: EntradaEdicionPerfil) => {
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
      // La entrada decide: ¿Cómo usarás Barlis? (una sola vez), el destino guardado o el inicio.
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
  const enviar = handleSubmit((datos) => {
    // Solo se envía lo que faltaba: lo demás del perfil no se toca.
    const entrada: EntradaEdicionPerfil = {};
    let hayErrores = false;
    if (faltan.nombre) entrada.nombre = datos.nombre;
    if (faltan.telefono) {
      const telefonoValido = esquemaTelefonoEcuador.safeParse(datos.telefono);
      if (telefonoValido.success) {
        entrada.telefono = telefonoValido.data;
      } else {
        setError('telefono', { message: telefonoValido.error.issues[0]?.message });
        hayErrores = true;
      }
    }
    if (requiereTerminos && !terminosMarcados) {
      setErrorTerminos(textos.terminos.obligatorio);
      hayErrores = true;
    } else {
      setErrorTerminos(undefined);
    }
    if (hayErrores) return;
    mutacion.mutate(entrada);
  });

  // Sin nada que pedir (ni campos ni términos) no hay formulario: la entrada decide.
  if (!faltan.nombre && !faltan.telefono && !requiereTerminos) return <Redirect href="/" />;

  const subtitulo =
    faltan.nombre && faltan.telefono
      ? t.subtitulo
      : faltan.telefono
        ? t.subtituloTelefono
        : t.subtituloNombre;

  return (
    <PantallaFormulario titulo={t.tituloPremium} subtitulo={subtitulo} ocultarVolver>
      {errorGeneral ? <Aviso mensaje={errorGeneral} testID="aviso-completar-perfil" /> : null}
      {faltan.nombre ? (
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
      ) : null}
      {faltan.telefono ? (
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
      ) : null}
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
