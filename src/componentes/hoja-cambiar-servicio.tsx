// Hoja inferior para cambiar el servicio de una cita CONFIRMADA (O6, E4D.H, D-83, RN-CS-A, RN-CS-B).
// Reutilizada por el detalle de la cita del cliente (ofrece reprogramar si no cabe) y del barbero.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useCambiarServicioCita } from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { ListaServiciosBarbero, useOpcionesServicio } from '@/componentes/lista-servicios-barbero';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useEncajeServicio } from '@/reserva/encaje-servicio';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, tipografia, useTema } from '@/tema';
import { horaLocal } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.detalleCita.cambiarServicio;

// Códigos donde el servicio elegido no cabe en el horario actual de la cita (O6).
const CODIGOS_NO_CABE = new Set([
  'HORARIO_OCUPADO',
  'FUERA_DE_HORARIO',
  'BARBERO_NO_DISPONIBLE',
  'CRUCE_DEL_CLIENTE',
]);

export interface PropiedadesHojaCambiarServicio {
  visible: boolean;
  citaId: string;
  barberiaId: string;
  barberoId: string;
  servicioActualId: string;
  anticipoPagado: string | null;
  barberoNombre: string;
  // La cita tal como está, para decir cómo quedaría (D-143).
  iniciaEn: string;
  zona: string;
  duracionActual: number;
  puedeReprogramar?: boolean;
  // D-146: Fecha y hora con el servicio elegido, para cambiar los dos a la vez.
  alReprogramar?: (servicioId: string) => void;
  alCambiar?: () => void;
  alCerrar: () => void;
}

export function HojaCambiarServicio(propiedades: PropiedadesHojaCambiarServicio) {
  // D-142: mientras guarda, ni el velo ni el gesto la cierran.
  const [guardando, setGuardando] = useState(false);
  return (
    <HojaInferior
      visible={propiedades.visible}
      alCerrar={() => {
        if (!guardando) propiedades.alCerrar();
      }}
      etiquetaCerrar={t.cancelar}
      desplazable
      testID="hoja-cambiar-servicio"
    >
      {propiedades.visible ? (
        <ContenidoCambiarServicio {...propiedades} alCambiarGuardando={setGuardando} />
      ) : null}
    </HojaInferior>
  );
}

export function ContenidoCambiarServicio({
  citaId,
  barberiaId,
  barberoId,
  servicioActualId,
  anticipoPagado,
  barberoNombre,
  iniciaEn,
  zona,
  duracionActual,
  puedeReprogramar = false,
  alReprogramar,
  alCambiar,
  alCerrar,
  alCambiarGuardando,
}: PropiedadesHojaCambiarServicio & { alCambiarGuardando?: (guardando: boolean) => void }) {
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const opciones = useOpcionesServicio(barberiaId, barberoId);
  const mutacion = useCambiarServicioCita();
  const enviando = useRef(false);
  const [elegidoId, setElegidoId] = useState<string | null>(null);

  const elegido = opciones.opciones.find((servicio) => servicio.id === elegidoId);
  const { comprobando, encaje } = useEncajeServicio({
    activo: puedeReprogramar,
    barberiaId,
    barberoId,
    citaId,
    iniciaEn,
    zona,
    duracionActual,
    servicio: elegido,
  });

  const noCabe =
    mutacion.isError &&
    mutacion.error instanceof ErrorApi &&
    CODIGOS_NO_CABE.has(mutacion.error.codigo);

  // El cliente puede llevarse el servicio a otra hora; al personal solo se le dice que no cabe.
  const ofreceOtraHora =
    puedeReprogramar && Boolean(alReprogramar) && Boolean(elegido) && (noCabe || Boolean(encaje));
  const textoNoCabe = (motivo: 'cruce' | 'no-cabe') =>
    elegido
      ? (motivo === 'cruce' ? t.cruceHora : t.noCabeHora)(
          textos.detalleBarberia.duracion(elegido.duracionMinutos),
          horaLocal(iniciaEn, zona),
        )
      : null;
  const mensajeError = mutacion.isError
    ? noCabe
      ? puedeReprogramar
        ? // Si la disponibilidad ya lo dice, no se repite.
          encaje
          ? null
          : textoNoCabe(
              mutacion.error instanceof ErrorApi && mutacion.error.codigo === 'CRUCE_DEL_CLIENTE'
                ? 'cruce'
                : 'no-cabe',
            )
        : t.noCabePersonal
      : mensajeDeError(mutacion.error, t.mensajes)
    : null;

  const confirmar = () => {
    if (!elegidoId || enviando.current || !enLinea) return;
    enviando.current = true;
    mutacion.mutate(
      { id: citaId, barberiaId, entrada: { servicioId: elegidoId } },
      {
        onSuccess: () => {
          enviando.current = false;
          haptica.exito();
          alCambiar?.();
          alCerrar();
        },
        onError: () => {
          enviando.current = false;
          haptica.error();
        },
      },
    );
  };

  useEffect(() => {
    alCambiarGuardando?.(mutacion.isPending);
    return () => alCambiarGuardando?.(false);
  }, [alCambiarGuardando, mutacion.isPending]);

  const cerrar = () => {
    if (!mutacion.isPending) alCerrar();
  };

  return (
    <View style={estilos.contenido}>
      <View style={estilos.cabecera}>
        <TituloDestacado
          tramos={[t.titulo[0], { texto: t.titulo[1] }]}
          estilo={tipografia.tituloHoja}
        />
        <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
          {t.subtitulo(barberoNombre)}
        </Text>
      </View>

      {anticipoPagado ? (
        <Aviso
          tipo="informacion"
          mensaje={
            puedeReprogramar
              ? t.anticipoNota(anticipoPagado)
              : t.anticipoNotaPersonal(anticipoPagado)
          }
          testID="nota-anticipo-cambio"
        />
      ) : null}

      <ListaServiciosBarbero
        estado={opciones}
        servicioActualId={servicioActualId}
        elegidoId={elegidoId}
        alElegir={(servicio) => {
          mutacion.reset();
          setElegidoId(servicio.id);
        }}
        anticipoPagado={anticipoPagado}
        notaAnticipo={t.anticipoSupera}
        bloqueado={mutacion.isPending}
      />

      {elegido ? (
        <Text
          style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}
          testID="nuevo-horario-servicio"
        >
          {t.nuevoHorario(
            horaLocal(iniciaEn, zona),
            horaLocal(
              new Date(Date.parse(iniciaEn) + elegido.duracionMinutos * 60_000).toISOString(),
              zona,
            ),
            textos.detalleBarberia.precio(elegido.precio),
          )}
        </Text>
      ) : null}

      {encaje && elegido ? (
        <Aviso tipo="espera" mensaje={textoNoCabe(encaje)!} testID="aviso-encaje-servicio" />
      ) : null}

      {mensajeError ? (
        <Aviso
          tipo={noCabe && puedeReprogramar ? 'espera' : 'error'}
          mensaje={mensajeError}
          testID="aviso-cambiar-servicio"
        />
      ) : null}

      {ofreceOtraHora ? (
        <Boton
          etiqueta={t.elegirOtraHora}
          deshabilitado={!enLinea || mutacion.isPending}
          alPresionar={() => {
            alCerrar();
            alReprogramar!(elegido!.id);
          }}
          testID="boton-ir-reprogramar"
        />
      ) : (
        <Boton
          etiqueta={t.confirmar}
          cargando={mutacion.isPending || comprobando}
          etiquetaEnCurso={comprobando ? textos.enCurso.comprobando : textos.enCurso.guardando}
          deshabilitado={!elegidoId || !enLinea || opciones.cargando}
          alPresionar={confirmar}
          testID="boton-confirmar-cambio-servicio"
        />
      )}

      <Boton
        etiqueta={t.cancelar}
        tipo="textoNeutro"
        deshabilitado={mutacion.isPending}
        alPresionar={cerrar}
        testID="boton-cerrar-cambio-servicio"
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espacios.espacio3 },
  cabecera: { gap: espacios.espacio1 },
});
