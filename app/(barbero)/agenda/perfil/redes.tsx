import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';

import { claveBarberos } from '@/api/barberias';
import { pedir } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import {
  camposRedesSocialesVacios,
  esquemaRedesSociales,
  esquemaRespuestaMisRedes,
  REDES_SOCIALES,
  type RedesSociales,
  URL_RED_SOCIAL_MAXIMO,
} from '@/api/contrato';
import { clavePortafolioRaiz } from '@/api/portafolio';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { Esqueleto } from '@/componentes/esqueleto';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { textosRedesSociales as t } from '@/textos/redes-sociales';
import { radios } from '@/tema';
import { haptica } from '@/utilidades/haptica';

// D-150: ?perfil=barbero asegura que un propietario que atiende edite las redes de su
// PerfilBarbero sin pisar sus redes de propietario.
const rutaRedes = (id: string) => `/barberias/${encodeURIComponent(id)}/mis-redes?perfil=barbero`;
const claveRedes = (barberiaId: string, perfilId: string) =>
  ['mis-redes', barberiaId, perfilId] as const;

export default function RedesBarbero() {
  const { activa } = useSesion();
  const barberiaId = activa?.barberia.id ?? '';
  const perfilId = activa?.barberoId ?? '';
  const enLinea = useEnLinea();
  const consulta = useQuery({
    queryKey: claveRedes(barberiaId, perfilId),
    enabled: Boolean(barberiaId && perfilId),
    queryFn: async ({ signal }) =>
      esquemaRespuestaMisRedes.parse(
        await pedir(rutaRedes(barberiaId), { autenticado: true, senal: signal }),
      ).datos,
  });

  return (
    <PantallaFormulario
      titulo={t.tituloPantalla}
      subtitulo={t.descripcion}
      respaldoVolver="/(barbero)/agenda/(pestanas)/perfil"
    >
      {consulta.isRefetchError && consulta.data ? (
        <Aviso mensaje={mensajeDeError(consulta.error)} testID="error-refresco-redes" />
      ) : null}
      {!enLinea && !consulta.data ? (
        <Aviso mensaje={textos.sinConexion.mensaje} />
      ) : consulta.isError && !consulta.data ? (
        <>
          <Aviso mensaje={mensajeDeError(consulta.error)} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            alPresionar={() => void consulta.refetch()}
          />
        </>
      ) : consulta.data ? (
        <FormularioRedes
          key={perfilId}
          enlaces={consulta.data.enlaces}
          barberiaId={barberiaId}
          perfilId={perfilId}
          enLinea={enLinea}
        />
      ) : (
        <Esqueleto alto={54} radio={radios.radioTarjeta} />
      )}
    </PantallaFormulario>
  );
}

function FormularioRedes({
  enlaces,
  barberiaId,
  perfilId,
  enLinea,
}: {
  enlaces: RedesSociales;
  barberiaId: string;
  perfilId: string;
  enLinea: boolean;
}) {
  const cliente = useQueryClient();
  const formulario = useForm({
    resolver: zodResolver(esquemaRedesSociales),
    defaultValues: { ...camposRedesSocialesVacios, ...enlaces },
  });
  const mutacion = useMutation({
    mutationFn: async (enlaces: RedesSociales) =>
      esquemaRespuestaMisRedes.parse(
        await pedir(rutaRedes(barberiaId), {
          autenticado: true,
          metodo: 'PUT',
          cuerpo: { enlaces, publicar: true },
        }),
      ).datos,
    onSuccess: (redes) => {
      formulario.reset({ ...camposRedesSocialesVacios, ...redes.enlaces });
      cliente.setQueryData(claveRedes(barberiaId, perfilId), redes);
      void cliente.invalidateQueries({ queryKey: clavePortafolioRaiz(barberiaId, perfilId) });
      void cliente.invalidateQueries({ queryKey: claveBarberos(barberiaId) });
      haptica.exito();
    },
    onError: () => haptica.error(),
  });
  const guardar = formulario.handleSubmit((datos) => mutacion.mutate(datos));
  return (
    <>
      {REDES_SOCIALES.map((red) => (
        <Controller
          key={red.id}
          control={formulario.control}
          name={red.id}
          render={({ field, fieldState }) => (
            <CampoTexto
              etiqueta={red.nombre}
              icono={red.id}
              error={fieldState.error?.message}
              placeholder={red.ejemplo}
              value={field.value ?? ''}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              maxLength={URL_RED_SOCIAL_MAXIMO}
              editable={enLinea && !mutacion.isPending}
            />
          )}
        />
      ))}
      {!enLinea ? <Aviso mensaje={textos.sinConexion.mensaje} /> : null}
      {mutacion.isError ? <Aviso mensaje={mensajeDeError(mutacion.error)} /> : null}
      {mutacion.isSuccess && !formulario.formState.isDirty ? (
        <Aviso tipo="informacion" mensaje={t.guardadas} />
      ) : null}
      <Boton
        etiqueta={t.guardar}
        cargando={mutacion.isPending}
        deshabilitado={!enLinea || !formulario.formState.isDirty}
        alPresionar={() => void guardar()}
      />
    </>
  );
}
