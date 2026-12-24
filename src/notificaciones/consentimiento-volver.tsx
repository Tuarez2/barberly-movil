// Hoja de consentimiento LOPDP para recordatorios "Ya te toca cortarte" (E4D.B, T10.7, D-68).
// Se muestra al cliente tras completar su primera cita si `volver === null`:
// - "Sí, avísame" guarda `volver: true`.
// - "Ahora no" guarda `volver: false`.
// - Cerrar sin responder (velo / atrás / escape) NO rechaza la 1.ª vez: envía `omitirVolverCitaId`
//   (en API queda `volver: null`, `volverPreguntadoVeces: 1`) y solo vuelve a mostrarse tras otra
//   cita completada distinta; si tampoco responde en esa 2.ª ocasión, la API guarda `volver: false`.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CLAVE_MIS_CITAS, listarMisCitas } from '@/api/citas';
import type { PreferenciasNotificaciones } from '@/api/contrato';
import {
  useActualizarPreferenciasNotificaciones,
  usePreferenciasNotificaciones,
} from '@/api/notificaciones';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.notificaciones.hojaVolver;

export function debePreguntarVolver(
  preferencias: PreferenciasNotificaciones | undefined,
  ultimaCitaCompletadaId: string | null,
): boolean {
  if (!preferencias || !ultimaCitaCompletadaId) return false;
  if (preferencias.volver !== null) return false;
  if (preferencias.volverPreguntadoVeces >= 2) return false;
  if (
    preferencias.volverPreguntadoVeces === 1 &&
    preferencias.volverPreguntadoCitaId === ultimaCitaCompletadaId
  ) {
    return false;
  }
  return true;
}

export function ConsentimientoVolver() {
  const { colores } = useTema();
  const preferencias = usePreferenciasNotificaciones();
  const actualizar = useActualizarPreferenciasNotificaciones();
  const [ocultaParaCitaId, setOcultaParaCitaId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const avisoBreve = useAvisoBreve();

  const necesitaConsultarCompletadas =
    preferencias.data !== undefined &&
    preferencias.data.volver === null &&
    preferencias.data.volverPreguntadoVeces < 2;

  const completadas = useQuery({
    queryKey: [...CLAVE_MIS_CITAS, 'ultima-completada-volver'],
    queryFn: () => listarMisCitas({ estados: ['COMPLETADA'] }, 1, 1),
    enabled: necesitaConsultarCompletadas,
  });

  const ultimaCitaId = completadas.data?.datos[0]?.id ?? null;
  const visible =
    debePreguntarVolver(preferencias.data, ultimaCitaId) && ocultaParaCitaId !== ultimaCitaId;

  const responder = (aceptar: boolean) => {
    if (!ultimaCitaId || actualizar.isPending) return;
    // D-140: la hoja sigue a la vista hasta que la respuesta queda guardada, para que se vea la
    // espera y, si falla, el error junto a los botones.
    setError(null);
    actualizar.mutate(
      { volver: aceptar },
      {
        onSuccess: () => {
          setOcultaParaCitaId(ultimaCitaId);
          if (aceptar) haptica.exito();
          avisoBreve.mostrar(
            aceptar
              ? textos.confirmaciones.avisoVolverActivado
              : textos.confirmaciones.avisoVolverRechazado,
          );
        },
        onError: (fallo) => {
          setError(mensajeDeError(fallo));
          haptica.error();
        },
      },
    );
  };

  const cerrarSinResponder = () => {
    if (!ultimaCitaId || actualizar.isPending) return;
    setOcultaParaCitaId(ultimaCitaId);
    actualizar.mutate({ omitirVolverCitaId: ultimaCitaId });
  };

  if (!visible) return null;

  return (
    <HojaInferior
      visible={visible}
      alCerrar={cerrarSinResponder}
      etiquetaCerrar={t.cerrar}
      testID="hoja-consentimiento-volver"
    >
      <View style={estilos.textos}>
        <TituloDestacado
          tramos={[t.titulo[0], { texto: t.titulo[1] }]}
          estilo={tipografia.titulo}
        />
        <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
          {t.texto}
        </Text>
      </View>
      <View style={estilos.acciones}>
        {error ? <Aviso mensaje={error} testID="error-consentimiento-volver" /> : null}
        <Boton
          etiqueta={t.aceptar}
          cargando={actualizar.isPending && actualizar.variables?.volver !== false}
          deshabilitado={actualizar.isPending}
          etiquetaEnCurso={textos.enCurso.guardando}
          alPresionar={() => responder(true)}
          testID="boton-aceptar-volver"
        />
        <Boton
          etiqueta={t.rechazar}
          tipo="texto"
          cargando={actualizar.isPending && actualizar.variables?.volver === false}
          deshabilitado={actualizar.isPending}
          etiquetaEnCurso={textos.enCurso.guardando}
          alPresionar={() => responder(false)}
          testID="boton-rechazar-volver"
        />
      </View>
    </HojaInferior>
  );
}

const estilos = StyleSheet.create({
  textos: { gap: espacios.espacio2 },
  acciones: { gap: espacios.espacio2 },
});
