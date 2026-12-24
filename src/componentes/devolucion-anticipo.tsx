import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Text, View } from 'react-native';

import { pedir } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import type { Devolucion, EntradaResponderDevolucion } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { Tarjeta } from '@/componentes/tarjeta';
import { espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';

const t = textos.devolucion;

const formatoFecha = new Intl.DateTimeFormat('es-EC', {
  timeZone: 'America/Guayaquil',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function fecha(iso: string) {
  return formatoFecha.format(new Date(iso));
}

export function DevolucionAnticipo({ citaId }: { citaId: string }) {
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const cliente = useQueryClient();
  const avisoBreve = useAvisoBreve();
  const clave = ['devolucion-anticipo', citaId];
  const ruta = `/citas/${encodeURIComponent(citaId)}/devolucion`;
  const consulta = useQuery({
    queryKey: clave,
    queryFn: async ({ signal }) =>
      (await pedir<Devolucion | null>(ruta, { autenticado: true, senal: signal })).datos,
    refetchInterval: (consulta) =>
      ['REVERTIDA', 'RECIBIDA'].includes(consulta.state.data?.estado ?? '') ? false : 60_000,
  });
  const responder = useMutation({
    mutationFn: async (cuerpo: EntradaResponderDevolucion) =>
      (await pedir<Devolucion>(ruta, { metodo: 'PATCH', cuerpo, autenticado: true })).datos,
    onSuccess: (caso, cuerpo) => {
      cliente.setQueryData(clave, caso);
      avisoBreve.mostrar(
        cuerpo.recibido
          ? textos.confirmaciones.reembolsoRecibido
          : textos.confirmaciones.reembolsoNoRecibido,
      );
    },
    onSettled: () => cliente.invalidateQueries({ queryKey: clave }),
  });
  if (consulta.isError && !consulta.data) {
    return <Aviso mensaje={mensajeDeError(consulta.error)} />;
  }
  const caso = consulta.data;
  if (!caso) return null;
  const ayuda = [tipografia.ayuda, { color: colores.colorTextoSecundario }];
  return (
    <Tarjeta>
      <View style={{ gap: espacios.espacio3 }}>
        <Text
          accessibilityRole="header"
          style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
        >
          {t.estados[caso.estado]}
        </Text>
        <Text style={ayuda}>{t.monto(caso.monto)}</Text>
        {caso.venceEn && ['PENDIENTE', 'VENCIDA'].includes(caso.estado) ? (
          <Text style={ayuda}>{t.plazo(fecha(caso.venceEn))}</Text>
        ) : null}
        {caso.cobradoEn ? <Text style={ayuda}>{t.cobrado(fecha(caso.cobradoEn))}</Text> : null}
        {caso.canceladaEn ? (
          <Text style={ayuda}>{t.cancelada(fecha(caso.canceladaEn))}</Text>
        ) : null}
        {caso.politica && caso.aceptadaEn ? (
          <Text style={ayuda}>{t.politica(fecha(caso.aceptadaEn), caso.politica.condiciones)}</Text>
        ) : null}
        {caso.historial.map((evento) => (
          <Text key={evento.version} style={ayuda}>
            {t.evento(t.estados[evento.estado], fecha(evento.fecha))}
            {evento.comprobante ? t.comprobante(evento.comprobante) : ''}
            {evento.cierreAutomatico ? t.automatico : ''}
          </Text>
        ))}
        {caso.estado === 'MARCADA' && caso.responderHastaEn ? (
          <>
            <Text style={ayuda}>{t.responderHasta(fecha(caso.responderHastaEn))}</Text>
            <Boton
              etiqueta={t.recibi}
              cargando={responder.isPending && responder.variables?.recibido === true}
              etiquetaEnCurso={textos.enCurso.enviando}
              deshabilitado={!enLinea || responder.isPending}
              alPresionar={() => responder.mutate({ recibido: true, version: caso.version })}
            />
            <Boton
              etiqueta={t.noRecibi}
              tipo="secundario"
              cargando={responder.isPending && responder.variables?.recibido === false}
              etiquetaEnCurso={textos.enCurso.enviando}
              deshabilitado={!enLinea || responder.isPending}
              alPresionar={() => responder.mutate({ recibido: false, version: caso.version })}
            />
          </>
        ) : null}
        {responder.error ? <Aviso mensaje={mensajeDeError(responder.error, t.errores)} /> : null}
      </View>
    </Tarjeta>
  );
}
