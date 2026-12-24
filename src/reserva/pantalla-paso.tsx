// Marco común de los pasos de la reserva (T3.7, App 2.0 en T3.10): encabezado con pasos, título,
// contenido desplazable, barra de abajo y los estados de carga, error y barbería no disponible de
// las consultas que usa cada paso.
import { type UseQueryResult, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRouter } from 'expo-router';
import { Children, isValidElement, type ReactNode, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFreno } from '@/utilidades/freno';
import { reiniciarOfertaDeBarbero } from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import { reintentarConRed } from '@/api/conexion';
import { ALTO_BARRA_INFERIOR } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { EncabezadoPaso } from '@/componentes/encabezado-paso';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { type TramoTitulo, TituloDestacado } from '@/componentes/titulo-destacado';
import { limpiarBorradorReserva } from '@/reserva/borrador-reserva';
import { rutaPaso, TOTAL_PASOS, useEstadoReserva } from '@/reserva/estado-reserva';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';

interface PropiedadesPantallaPaso {
  paso: number;
  totalPasos?: number;
  // Título con la palabra destacada en cursiva (App 2.0): "Elige tu *servicio.*".
  titulo: readonly TramoTitulo[];
  // Lo elegido hasta aquí, con su icono (tijera, ubicación).
  subtitulo?: { icono: NombreIcono; texto: string };
  // Barra fija de abajo con la acción del paso (BarraInferior).
  pie?: ReactNode;
  // Si el usuario ya eligió algo en la reserva: al tocar Cerrar (X) pide confirmación.
  hayEleccion?: boolean;
  // Mientras se guarda (POST /citas o la foto de referencia) no se puede volver ni cerrar: la cita
  // se crearía igual sin que el usuario se entere.
  ocupado?: boolean;
  testID: string;
  children: ReactNode;
}

interface PropiedadesMarcoPantallaPaso extends Omit<PropiedadesPantallaPaso, 'hayEleccion'> {
  alVolver: () => void;
  alCerrar?: () => void;
  etiquetaCerrar?: string;
  hoja?: ReactNode;
  // D-111: mantiene el pie sobre el teclado en formularios cortos donde la acción primaria es
  // el único paso siguiente (ej. datos del cliente al registrar una cita).
  pieSobreTeclado?: boolean;
}

// Presentación compartida entre la reserva y el registro de citas (D-107).
export function MarcoPantallaPaso({
  paso,
  totalPasos = TOTAL_PASOS,
  titulo,
  subtitulo,
  pie,
  pieSobreTeclado = false,
  ocupado = false,
  alVolver,
  alCerrar,
  etiquetaCerrar,
  hoja,
  testID,
  children,
}: PropiedadesMarcoPantallaPaso) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <KeyboardAwareScrollView
        testID={testID}
        bottomOffset={
          pieSobreTeclado && pie ? ALTO_BARRA_INFERIOR + espacios.espacio4 : espacios.espacio6
        }
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: espacios.espacio5,
            paddingBottom: (pie ? 0 : margenes.bottom) + espacios.espacio5,
          },
        ]}
      >
        <EncabezadoPaso
          paso={paso}
          total={totalPasos}
          alVolver={alVolver}
          alCerrar={alCerrar}
          etiquetaCerrar={etiquetaCerrar}
          deshabilitado={ocupado}
        />
        <Entrada>
          <View style={estilos.cabecera}>
            <TituloDestacado tramos={titulo} />
            {subtitulo ? (
              <View style={estilos.subtitulo}>
                <Icono nombre={subtitulo.icono} color={colores.colorTextoPrimario} tamano={16} />
                <Text
                  style={[
                    tipografia.textoChicoMedio,
                    estilos.textoSubtitulo,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {subtitulo.texto}
                </Text>
              </View>
            ) : null}
          </View>
        </Entrada>
        {children}
      </KeyboardAwareScrollView>
      {pie && pieSobreTeclado ? (
        <KeyboardStickyView
          offset={{ closed: 0, opened: margenes.bottom }}
          testID="pie-sobre-teclado"
        >
          {pie}
        </KeyboardStickyView>
      ) : (
        pie
      )}
      {hoja}
    </View>
  );
}

export function PantallaPaso({ hayEleccion, ocupado = false, ...marco }: PropiedadesPantallaPaso) {
  const { colores } = useTema();
  const estado = useEstadoReserva();
  const volver = useVolverReserva();
  const cerrar = useCerrarReserva();
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const tieneEleccion =
    hayEleccion ?? Boolean(estado.servicioId || estado.barberoId || estado.iniciaEn);
  const tSalir = textos.reserva.salir;

  const alPresionarCerrar = () => {
    if (ocupado) return;
    if (tieneEleccion) {
      setConfirmarSalida(true);
    } else {
      cerrar();
    }
  };

  return (
    <MarcoPantallaPaso
      {...marco}
      ocupado={ocupado}
      alVolver={volver}
      alCerrar={alPresionarCerrar}
      hoja={
        <HojaInferior
          visible={confirmarSalida && !ocupado}
          alCerrar={() => setConfirmarSalida(false)}
          etiquetaCerrar={tSalir.seguir}
          testID="hoja-salir-reserva"
        >
          <View style={estilos.cabeceraHoja}>
            <TituloDestacado
              tramos={[tSalir.titulo[0], { texto: tSalir.titulo[1] }]}
              estilo={tipografia.tituloHoja}
            />
            <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
              {tSalir.texto}
            </Text>
          </View>
          <Boton
            etiqueta={tSalir.confirmar}
            tipo="peligro"
            alPresionar={() => {
              setConfirmarSalida(false);
              cerrar();
            }}
            testID="boton-confirmar-salir"
          />
          <Boton
            etiqueta={tSalir.seguir}
            tipo="secundario"
            alPresionar={() => setConfirmarSalida(false)}
            testID="boton-seguir-reservando"
          />
        </HojaInferior>
      }
    />
  );
}

// Volver regresa al paso anterior; si el paso se abrió sin historial, al detalle de la barbería.
export function useVolverReserva() {
  const router = useRouter();
  const frenar = useFreno();
  const { barberiaId } = useEstadoReserva();
  return () =>
    frenar(() =>
      router.canGoBack()
        ? router.back()
        : router.replace({ pathname: '/(cliente)/barberias/[id]', params: { id: barberiaId } }),
    );
}

// T1: cierra el Stack anidado completo de `reserva/` y vuelve a la pantalla desde la que se entró
// (detalle de la barbería, "Dónde hacértelo" del asesor, Mis citas o detalle de cita al
// reprogramar). Hace goBack sobre el navegador padre, que quita la ruta `reserva` entera sin
// desmontar las pantallas de abajo: así Recomendaciones sigue montada y la foto de Pruébatelo viva
// (su ciclo depende de ello, PR #51). Sin padre ni historial (enlace directo) cae al detalle de la
// barbería, o al de la cita si se estaba reprogramando.
export function useCerrarReserva() {
  const router = useRouter();
  const frenar = useFreno();
  const navegacion = useNavigation();
  const { barberiaId, reprogramarCitaId } = useEstadoReserva();
  const cerrar = () => {
    limpiarBorradorReserva();
    const padre = navegacion.getParent();
    // Solo si el propio padre tiene una pantalla debajo: canGoBack() también mira los navegadores de
    // arriba y podría sacar todo el grupo (cliente) al abrir la reserva desde una notificación.
    if (padre && padre.getState().index > 0) {
      padre.goBack();
      return;
    }
    if (reprogramarCitaId) {
      router.replace({ pathname: '/(cliente)/citas/[id]', params: { id: reprogramarCitaId } });
      return;
    }
    router.replace({ pathname: '/(cliente)/barberias/[id]', params: { id: barberiaId } });
  };
  return () => frenar(cerrar);
}

const CODIGOS_NO_DISPONIBLE = new Set(['NO_ENCONTRADO', 'DATOS_INVALIDOS']);

interface PropiedadesConsultas {
  consultas: UseQueryResult<unknown>[];
  cargando: string;
  esqueleto?: ReactNode;
  mostrarDatosTrasError?: boolean;
  children: () => ReactNode;
}

// Muestra el contenido solo cuando todas las consultas tienen datos.
export function ContenidoConsultas({
  consultas,
  cargando,
  esqueleto,
  mostrarDatosTrasError = true,
  children,
}: PropiedadesConsultas) {
  const volver = useVolverReserva();
  // NO_ENCONTRADO o DATOS_INVALIDOS (un id mal formado en el enlace): reintentar no cambia nada.
  const noEncontrada = consultas.some(
    (c) => c.error instanceof ErrorApi && CODIGOS_NO_DISPONIBLE.has(c.error.codigo),
  );
  const fallida = consultas.find(
    (c) => c.isError && (!mostrarDatosTrasError || c.data === undefined),
  );

  if (noEncontrada) {
    return (
      <EstadoVacio
        icono="tienda"
        mensaje={textos.detalleBarberia.noDisponibleTitulo}
        etiquetaAccion={textos.volver}
        alAccionar={volver}
        tipoAccion="secundario"
        testID="barberia-no-disponible"
      />
    );
  }

  if (fallida) {
    return (
      <EstadoError
        mensaje={mensajeDeError(fallida.error)}
        etiquetaReintentar={textos.reserva.reintentar}
        cargando={consultas.some((c) => c.isFetching)}
        alReintentar={() => {
          void reintentarConRed(() =>
            Promise.all(consultas.filter((c) => c.isError).map((c) => c.refetch())),
          );
        }}
        testID="error-reserva"
        testIDReintentar="boton-reintentar"
      />
    );
  }

  if (consultas.some((c) => c.data === undefined)) {
    return esqueleto ?? <EsqueletoLista etiqueta={cargando} />;
  }

  return <>{children()}</>;
}

// Opciones del paso (OpcionTarjeta) una debajo de otra, entrando en cascada (D-26).
export function ListaOpciones({ children }: { children: ReactNode }) {
  return (
    <View style={estilos.opciones}>
      {/* Children.toArray da a cada opción la clave de su elemento (id del servicio o barbero). */}
      {Children.toArray(children).map((hijo, indice) => (
        <Entrada
          key={isValidElement(hijo) && hijo.key !== null ? hijo.key : indice}
          indice={indice}
        >
          {hijo}
        </Entrada>
      ))}
    </View>
  );
}

interface PropiedadesVolverAElegir {
  // Paso al que se vuelve: se borra lo elegido desde ahí en adelante.
  paso: 'servicio' | 'barbero' | 'fecha-hora';
  texto: string;
  testID: string;
}

const ETIQUETA_VOLVER = {
  servicio: textos.reserva.barbero.otroServicio,
  barbero: textos.reserva.barbero.otroBarbero,
  'fecha-hora': textos.reserva.fechaHora.otraHora,
} as const;

// Lo elegido ya no vale (servicio inactivo, barbero sin ese servicio, una hora que falta o un
// enlace manipulado).
export function VolverAElegir({ paso, texto, testID }: PropiedadesVolverAElegir) {
  const router = useRouter();
  const frenar = useFreno();
  const clienteConsultas = useQueryClient();
  const estado = useEstadoReserva();
  const mantenerBarbero = estado.barberoFijo && paso !== 'fecha-hora';
  const pasoDestino = mantenerBarbero ? 'servicio' : paso;
  const destino = {
    ...estado,
    servicioId: pasoDestino === 'servicio' ? null : estado.servicioId,
    barberoId: estado.barberoFijo || pasoDestino === 'fecha-hora' ? estado.barberoId : null,
    iniciaEn: null,
  };
  return (
    <View style={estilos.estado} testID={testID}>
      <MensajeVacio texto={texto} />
      <Boton
        etiqueta={ETIQUETA_VOLVER[pasoDestino]}
        tipo="secundario"
        alPresionar={() => {
          const ruta = rutaPaso(pasoDestino, destino);
          frenar(() => {
            if (mantenerBarbero && estado.barberoId) {
              void reiniciarOfertaDeBarbero(clienteConsultas, estado.barberiaId, estado.barberoId);
              router.dismissTo(ruta);
            } else router.replace(ruta);
          });
        }}
      />
    </View>
  );
}

export function MensajeVacio({ texto, testID }: { texto: string; testID?: string }) {
  const { colores } = useTema();
  return (
    <Text testID={testID} style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
      {texto}
    </Text>
  );
}

function EsqueletoLista({ etiqueta }: { etiqueta: string }) {
  return (
    <View
      accessible
      accessibilityLabel={etiqueta}
      accessibilityRole="progressbar"
      testID="esqueleto-reserva"
      style={estilos.opciones}
    >
      {[0, 1, 2].map((fila) => (
        <Esqueleto key={fila} alto={ALTO_OPCION_ESQUELETO} radio={radios.radioOpcion} />
      ))}
    </View>
  );
}

// Alto de una OpcionTarjeta de dos líneas (Figma 65:332).
const ALTO_OPCION_ESQUELETO = 76;

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { gap: espacios.espacio3, paddingHorizontal: espacios.espacio5 },
  cabecera: {
    gap: espacios.espacioIcono,
    paddingBottom: espacios.espacioIcono,
    paddingTop: espacios.espacio2,
  },
  cabeceraHoja: { gap: espacios.espacio2 },
  subtitulo: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  textoSubtitulo: { flexShrink: 1 },
  opciones: { gap: espacios.espacio3 },
  estado: { gap: espacios.espacio4 },
});
