// Hoja inferior para cambiar el servicio de una cita CONFIRMADA (O6, E4D.H, D-83, RN-CS-A, RN-CS-B).
// Reutilizada por el detalle de la cita del cliente (ofrece reprogramar si no cabe) y del barbero.
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useBarberosBarberia, useServiciosBarberia } from '@/api/barberias';
import { centavos, useCambiarServicioCita } from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Esqueleto } from '@/componentes/esqueleto';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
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
  puedeReprogramar?: boolean;
  alReprogramar?: () => void;
  alCambiar?: () => void;
  alCerrar: () => void;
}

export function HojaCambiarServicio(propiedades: PropiedadesHojaCambiarServicio) {
  return (
    <HojaInferior
      visible={propiedades.visible}
      alCerrar={propiedades.alCerrar}
      etiquetaCerrar={t.cancelar}
      testID="hoja-cambiar-servicio"
    >
      {propiedades.visible ? <ContenidoCambiarServicio {...propiedades} /> : null}
    </HojaInferior>
  );
}

export function ContenidoCambiarServicio({
  citaId,
  barberiaId,
  barberoId,
  servicioActualId,
  anticipoPagado,
  puedeReprogramar = false,
  alReprogramar,
  alCambiar,
  alCerrar,
}: PropiedadesHojaCambiarServicio) {
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const servicios = useServiciosBarberia(barberiaId);
  const barberos = useBarberosBarberia(barberiaId);
  const mutacion = useCambiarServicioCita();
  const enviando = useRef(false);
  const [elegidoId, setElegidoId] = useState<string | null>(null);

  const anticipoCentavos = anticipoPagado ? centavos(anticipoPagado) : 0;

  const opciones = useMemo(() => {
    const listaServicios = servicios.data ?? [];
    const barbero = (barberos.data ?? []).find((b) => b.id === barberoId);
    if (!barbero) return listaServicios;
    const ofrecidos = new Set(barbero.servicios);
    return listaServicios.filter((servicio) => ofrecidos.has(servicio.id));
  }, [servicios.data, barberos.data, barberoId]);

  const cargando = servicios.isPending || barberos.isPending;
  const errorCarga = servicios.isError ? servicios.error : barberos.isError ? barberos.error : null;

  const noCabe =
    mutacion.isError &&
    mutacion.error instanceof ErrorApi &&
    CODIGOS_NO_CABE.has(mutacion.error.codigo);

  const mensajeError = mutacion.isError
    ? noCabe
      ? puedeReprogramar
        ? t.noCabeCliente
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
          {puedeReprogramar ? t.subtitulo : t.subtituloPersonal}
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

      {cargando ? (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-cambiar-servicio"
        >
          <Esqueleto alto={64} radio={radios.radioOpcion} />
          <Esqueleto alto={64} radio={radios.radioOpcion} />
        </View>
      ) : errorCarga ? (
        <View style={estilos.lista} testID="error-carga-servicios">
          <Aviso mensaje={mensajeDeError(errorCarga)} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            alPresionar={() => {
              void servicios.refetch();
              void barberos.refetch();
            }}
            testID="boton-reintentar-servicios"
          />
        </View>
      ) : opciones.length === 0 ? (
        <Text
          style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}
          testID="sin-opciones-servicio"
        >
          {t.sinOpciones}
        </Text>
      ) : (
        <ScrollView style={estilos.scroll} contentContainerStyle={estilos.lista}>
          {opciones.map((servicio) => {
            const esActual = servicio.id === servicioActualId;
            const superaAnticipo =
              anticipoCentavos > 0 && centavos(servicio.precio) < anticipoCentavos;
            const deshabilitado = esActual || superaAnticipo || mutacion.isPending;
            const seleccionado = elegidoId === servicio.id;
            const duracion = textos.detalleBarberia.duracion(servicio.duracionMinutos);
            const precio = textos.detalleBarberia.precio(servicio.precio);

            return (
              <Pressable
                key={servicio.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: seleccionado, disabled: deshabilitado }}
                disabled={deshabilitado}
                onPress={() => {
                  haptica.toque();
                  mutacion.reset();
                  setElegidoId(servicio.id);
                }}
                testID={`opcion-servicio-${servicio.id}`}
                style={[
                  estilos.opcion,
                  {
                    backgroundColor: seleccionado
                      ? conAlfa(colores.colorPrimario, 0.08)
                      : colores.colorSuperficie,
                    borderColor: seleccionado ? colores.colorPrimario : colores.colorBorde,
                    opacity: deshabilitado ? 0.55 : 1,
                  },
                ]}
              >
                <View style={estilos.filaOpcion}>
                  <Text
                    style={[
                      tipografia.cuerpoFuerte,
                      estilos.nombreOpcion,
                      { color: colores.colorTinta },
                    ]}
                  >
                    {servicio.nombre}
                  </Text>
                  {esActual ? (
                    <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
                      {t.actual}
                    </Text>
                  ) : null}
                </View>
                <Text
                  style={[
                    tipografia.textoChico,
                    estilos.cifra,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {textos.detalleBarberia.precioDuracion(precio, duracion)}
                </Text>
                {superaAnticipo && anticipoPagado ? (
                  <Text style={[tipografia.ayuda, { color: colores.colorError }]}>
                    {t.anticipoSupera(anticipoPagado)}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {mensajeError ? (
        <Aviso
          tipo={noCabe && puedeReprogramar ? 'espera' : 'error'}
          mensaje={mensajeError}
          testID="aviso-cambiar-servicio"
        />
      ) : null}

      {noCabe && puedeReprogramar && alReprogramar ? (
        <Boton
          etiqueta={t.reprogramar}
          deshabilitado={!enLinea || mutacion.isPending}
          alPresionar={() => {
            alCerrar();
            alReprogramar();
          }}
          testID="boton-ir-reprogramar"
        />
      ) : (
        <Boton
          etiqueta={t.confirmar}
          cargando={mutacion.isPending}
          deshabilitado={!elegidoId || !enLinea || cargando}
          alPresionar={confirmar}
          testID="boton-confirmar-cambio-servicio"
        />
      )}

      <Boton
        etiqueta={t.cancelar}
        tipo="secundario"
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
  scroll: { maxHeight: 260 },
  lista: { gap: espacios.espacio2 },
  opcion: {
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  filaOpcion: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  nombreOpcion: { flex: 1 },
  cifra: { fontVariant: ['tabular-nums'] },
});
