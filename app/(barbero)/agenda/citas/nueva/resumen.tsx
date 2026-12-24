// Registrar cita 4 Resumen (D-107, T10.105; RES-16, D-66, D-67). Ticket con lo elegido y «Cambiar» por
// bloque. «Registrar cita» es la confirmación: POST /barberias/:id/citas con una claveIdempotencia
// por intento (D2) que vive en el borrador, así que un reintento del mismo envío la reutiliza y
// cualquier cambio de datos la renueva. HORARIO_OCUPADO vuelve a Fecha y hora; el resto de errores
// se muestra aquí. Al registrar, el layout vuelve a Hoy en la fecha de la cita.
import { Redirect, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  type EnvioDudoso,
  RUTAS_REGISTRAR_CITA,
  useCancelarRegistroCita,
  useRegistrarCitaEnPasos,
} from '@/agenda/registrar-cita/estado-registrar-cita';
import { useBarberia, useServiciosBarberia } from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import { esquemaRegistrarCita, mostrarCelular } from '@/api/contrato';
import { claveDelIntento, telefonoEcuador, useRegistrarCita } from '@/api/registrar-cita';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { EstadoError } from '@/componentes/estado-error';
import { FilaDato } from '@/componentes/fila-dato';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { Perforado } from '@/componentes/perforado';
import { MarcoPantallaPaso, MensajeVacio } from '@/reserva/pantalla-paso';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { fechaLocal, horaLocal, mayuscula, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';
import { generarUuid } from '@/utilidades/uuid';

const t = textos.registrarCita;
const tReserva = textos.reserva.resumen;
const tDetalle = textos.detalleBarberia;
const TITULO = [t.pasos.resumen] as const;
const MS_POR_MINUTO = 60_000;

// Sin respuesta (corte de red o tiempo agotado) o un fallo del servidor: la cita pudo crearse.
function esDudoso(error: unknown): boolean {
  // http 0: sin conexión o sin respuesta a tiempo (D-140).
  return !(error instanceof ErrorApi) || error.http === 0 || error.http >= 500;
}

export default function RegistrarCitaResumen() {
  const router = useRouter();
  const cancelarRegistro = useCancelarRegistroCita();
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();
  const {
    barberiaId,
    barberoId,
    borrador,
    setBorrador,
    enviando: enviandoContexto,
    setEnviando,
    registrada,
    setRegistrada,
    envioDudoso,
    setEnvioDudoso,
    abandonar,
    setAbandonar,
  } = useRegistrarCitaEnPasos();
  const barberia = useBarberia(barberiaId);
  const catalogo = useServiciosBarberia(barberiaId);
  const registrar = useRegistrarCita(barberiaId);
  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const [error, setError] = useState<unknown>(null);
  const [saliendo, setSaliendo] = useState(false);

  const dudoso = envioDudoso !== null;
  const { cliente, notas } = borrador;
  // Con un envío dudoso se muestra y se reenvía lo que se envió, no lo que el borrador tenga ahora.
  const enviado = envioDudoso?.entrada ?? null;
  const servicioId = enviado?.servicioId ?? borrador.servicioId;
  const iniciaEn = enviado?.iniciaEn ?? borrador.iniciaEn;
  const zona = barberia.data?.zonaHoraria;
  const servicioCatalogo = catalogo.data?.find((item) => item.id === servicioId);
  // Con un envío dudoso el ticket muestra el servicio guardado al enviar, no el catálogo de ahora.
  const servicio = envioDudoso ? envioDudoso.servicio : servicioCatalogo;
  const telefonoBorrador = telefonoEcuador(cliente.telefono);
  // Con un envío dudoso el ticket muestra lo enviado: cliente nuevo y notas salen de la entrada. El
  // cliente vinculado solo viaja como `clienteId`, así que su nombre sigue saliendo del borrador.
  const telefono = enviado ? (enviado.telefonoCliente ?? telefonoBorrador) : telefonoBorrador;
  const nombreCliente = enviado
    ? (enviado.nombreCliente ?? cliente.vinculado?.nombre ?? '')
    : (cliente.vinculado?.nombre ?? cliente.nombre);
  const notasMostradas = enviado ? (enviado.notas ?? '') : notas.trim();

  // Con un envío en curso o dudoso no se sale del Resumen: al desmontarse, TanStack ya no entrega el
  // resultado, el envío quedaría sin respuesta y cambiar la hora crearía otra cita si la primera
  // existe. Con el envío en curso Atrás no hace nada; con la duda pide confirmar la salida.
  const desactivarSalida = usePreventRemove(
    !registrada && !abandonar && (dudoso || enviandoContexto),
    () => {
      if (!enviandoContexto) setSaliendo(true);
    },
  );
  useEffect(() => {
    if (!abandonar) return;
    router.dismissTo({
      pathname: RUTAS_REGISTRAR_CITA.hoy,
      params: zona && iniciaEn ? { fecha: fechaLocal(new Date(iniciaEn), zona) } : {},
    });
  }, [abandonar, iniciaEn, router, zona]);

  if (!dudoso) {
    if (!servicioId) return <Redirect href={RUTAS_REGISTRAR_CITA.servicio} />;
    if (!iniciaEn) return <Redirect href={RUTAS_REGISTRAR_CITA.fechaHora} />;
    if (!telefono || !nombreCliente) return <Redirect href={RUTAS_REGISTRAR_CITA.cliente} />;
  }

  const cambiar = (ruta: string) => () => {
    if (enviando.current || dudoso) return;
    router.dismissTo(ruta as never);
  };

  // `mutateAsync` y no los callbacks de `mutate`: el resultado se aplica al proveedor aunque este paso
  // ya no esté montado.
  const enviar = async (envio: EnvioDudoso, zonaBarberia: string) => {
    const { entrada } = envio;
    enviando.current = true;
    setEnviando(true);
    setError(null);
    try {
      const cita = await registrar.mutateAsync(entrada);
      haptica.exito();
      avisoBreve.mostrar(t.pasos.registrada);
      setEnvioDudoso(null);
      setRegistrada({ cita: cita.id, fecha: fechaLocal(new Date(entrada.iniciaEn), zonaBarberia) });
    } catch (falla) {
      haptica.error();
      if (esDudoso(falla)) {
        // Se reintenta con la misma entrada y clave: si la cita existe, el servidor la devuelve.
        setEnvioDudoso(envio);
        setError(null);
        return;
      }
      // Respuesta definitiva: ya se puede cambiar lo que falte y la clave se renueva con los datos.
      setEnvioDudoso(null);
      if (falla instanceof ErrorApi && falla.codigo === 'HORARIO_OCUPADO') {
        desactivarSalida();
        // La hora ya no sirve: se vuelve a elegir con su aviso y la disponibilidad recargada.
        setBorrador((anterior) => ({ ...anterior, iniciaEn: null, horarioOcupado: true }));
        router.dismissTo(RUTAS_REGISTRAR_CITA.fechaHora);
        return;
      }
      setError(falla);
    } finally {
      enviando.current = false;
      setEnviando(false);
    }
  };

  const registrarCita = () => {
    if (enviando.current || !enLinea || !zona) return;
    // Reintento de un envío dudoso: exactamente lo mismo, con la misma clave.
    if (envioDudoso) {
      void enviar(envioDudoso, zona);
      return;
    }
    if (!servicioCatalogo || !iniciaEn || !servicioId || !telefono) return;
    const notasLimpias = notas.trim();
    const base = {
      servicioId: servicioCatalogo.id,
      barberoId,
      iniciaEn,
      ...(notasLimpias ? { notas: notasLimpias } : {}),
      ...(cliente.vinculado
        ? { clienteId: cliente.vinculado.id }
        : { nombreCliente: cliente.nombre.trim(), telefonoCliente: telefono }),
    };
    // D2: la clave se reutiliza solo si nada cambió desde el intento anterior.
    const intento = claveDelIntento(borrador.intento, base, generarUuid);
    const entrada = { ...base, claveIdempotencia: intento.clave };
    // La app solo adelanta lo evidente; el backend decide.
    if (!esquemaRegistrarCita.safeParse(entrada).success) {
      haptica.error();
      setError(new ErrorApi('DATOS_INVALIDOS', 400, t.mensajes.DATOS_INVALIDOS ?? ''));
      return;
    }
    setBorrador((anterior) => ({ ...anterior, intento }));
    void enviar(
      {
        entrada,
        servicio: {
          nombre: servicioCatalogo.nombre,
          duracionMinutos: servicioCatalogo.duracionMinutos,
          precio: servicioCatalogo.precio,
        },
      },
      zona,
    );
  };

  return (
    <MarcoPantallaPaso
      paso={4}
      titulo={TITULO}
      ocupado={registrar.isPending || enviandoContexto || dudoso}
      alVolver={() => router.dismissTo(RUTAS_REGISTRAR_CITA.cliente)}
      alCerrar={cancelarRegistro}
      etiquetaCerrar={t.pasos.cancelarRegistro}
      testID="registrar-cita-resumen"
      pie={
        <BarraInferior nota={!enLinea ? <NotaSinConexion /> : undefined}>
          <Boton
            etiqueta={dudoso ? t.reintentar : t.pasos.registrar}
            cargando={registrar.isPending}
            deshabilitado={!enLinea || !zona || (!servicio && !dudoso)}
            alPresionar={registrarCita}
            testID="boton-registrar-cita"
          />
        </BarraInferior>
      }
    >
      {(barberia.isError || catalogo.isError) && !(dudoso && zona) ? (
        <EstadoError
          testID="error-resumen"
          testIDReintentar="boton-reintentar"
          mensaje={mensajeDeError(barberia.error ?? catalogo.error)}
          cargando={barberia.isFetching || catalogo.isFetching}
          alReintentar={() =>
            void reintentarConRed(() => Promise.all([barberia.refetch(), catalogo.refetch()]))
          }
        />
      ) : !zona || (!dudoso && !catalogo.data) || !iniciaEn || !telefono ? null : !servicio ? (
        dudoso ? null : (
          <>
            <MensajeVacio texto={t.pasos.servicioNoDisponible} testID="servicio-no-disponible" />
            <Boton
              etiqueta={t.pasos.cambiarBloque(t.servicio)}
              tipo="secundario"
              deshabilitado={dudoso}
              alPresionar={cambiar(RUTAS_REGISTRAR_CITA.servicio)}
              testID="cambiar-servicio"
            />
          </>
        )
      ) : (
        <Ticket
          nombreServicio={servicio.nombre}
          fecha={mayuscula(partesFecha(fechaLocal(new Date(iniciaEn), zona)).completa)}
          horas={tReserva.rangoHora(
            horaLocal(iniciaEn, zona),
            horaLocal(
              new Date(
                Date.parse(iniciaEn) + servicio.duracionMinutos * MS_POR_MINUTO,
              ).toISOString(),
              zona,
            ),
          )}
          duracion={tDetalle.duracion(servicio.duracionMinutos)}
          precio={tDetalle.precio(servicio.precio)}
          nombreCliente={nombreCliente}
          telefono={telefono}
          notas={notasMostradas}
          bloqueado={dudoso}
          alCambiar={{
            servicio: cambiar(RUTAS_REGISTRAR_CITA.servicio),
            fechaHora: cambiar(RUTAS_REGISTRAR_CITA.fechaHora),
            cliente: cambiar(RUTAS_REGISTRAR_CITA.cliente),
          }}
        />
      )}
      {dudoso ? <Aviso mensaje={t.pasos.envioDudoso} testID="aviso-dudoso" /> : null}
      {error ? <Aviso mensaje={mensajeDeError(error, t.mensajes)} testID="aviso-resumen" /> : null}
      <HojaConfirmar
        visible={saliendo}
        titulo={t.pasos.salirDudoso.titulo}
        texto={t.pasos.salirDudoso.texto}
        etiquetaConfirmar={t.pasos.salirDudoso.salir}
        etiquetaCancelar={t.pasos.salirDudoso.seguir}
        destructiva
        alConfirmar={() => {
          setSaliendo(false);
          setAbandonar(true);
        }}
        alCerrar={() => setSaliendo(false)}
        testID="hoja-salir-dudoso"
      />
    </MarcoPantallaPaso>
  );
}

interface PropiedadesTicket {
  nombreServicio: string;
  fecha: string;
  horas: string;
  duracion: string;
  precio: string;
  nombreCliente: string;
  telefono: string;
  notas: string;
  // Con un envío dudoso no se cambia nada: el reintento debe mandar lo mismo.
  bloqueado: boolean;
  alCambiar: { servicio: () => void; fechaHora: () => void; cliente: () => void };
}

function Ticket({
  nombreServicio,
  fecha,
  horas,
  duracion,
  precio,
  nombreCliente,
  telefono,
  notas,
  bloqueado,
  alCambiar,
}: PropiedadesTicket) {
  const { colores } = useTema();
  return (
    <View
      style={[
        estilos.ticket,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
      testID="ticket-resumen"
    >
      <Bloque
        etiqueta={t.servicio}
        alCambiar={alCambiar.servicio}
        bloqueado={bloqueado}
        testID="servicio"
      >
        <FilaDato etiqueta={t.servicio} valor={nombreServicio} />
        <FilaDato etiqueta={tReserva.precio} valor={precio} destacado />
      </Bloque>
      <Perforado />
      <Bloque
        etiqueta={t.fecha}
        alCambiar={alCambiar.fechaHora}
        bloqueado={bloqueado}
        testID="fecha-hora"
      >
        <FilaDato etiqueta={tReserva.fecha} valor={fecha} />
        <FilaDato etiqueta={tReserva.hora} valor={horas} />
        <FilaDato etiqueta={tReserva.duracion} valor={duracion} />
      </Bloque>
      <Perforado />
      <Bloque
        etiqueta={t.cliente}
        alCambiar={alCambiar.cliente}
        bloqueado={bloqueado}
        testID="cliente"
      >
        <FilaDato etiqueta={t.cliente} valor={nombreCliente} />
        <FilaDato etiqueta={t.telefono} valor={telefono ? mostrarCelular(telefono) : telefono} />
        <View
          accessible
          accessibilityLabel={`${t.notas}: ${notas || t.pasos.sinNotas}`}
          style={estilos.notas}
          testID="resumen-notas"
        >
          <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
            {t.notas}
          </Text>
          <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
            {notas || t.pasos.sinNotas}
          </Text>
        </View>
      </Bloque>
    </View>
  );
}

function Bloque({
  etiqueta,
  alCambiar,
  bloqueado,
  testID,
  children,
}: {
  etiqueta: string;
  alCambiar: () => void;
  bloqueado: boolean;
  testID: string;
  children: React.ReactNode;
}) {
  return (
    <View style={estilos.bloque} testID={`bloque-${testID}`}>
      {children}
      <View style={estilos.cambiar}>
        <Boton
          etiqueta={t.pasos.cambiar}
          tipo="texto"
          etiquetaAccesible={t.pasos.cambiarBloque(etiqueta)}
          deshabilitado={bloqueado}
          alPresionar={alCambiar}
          testID={`cambiar-${testID}`}
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  ticket: { borderRadius: radios.radioTicket, borderWidth: 1, overflow: 'hidden' },
  bloque: { paddingHorizontal: espacios.espacio4, paddingVertical: espacios.espacioCompacto },
  cambiar: { alignItems: 'flex-end' },
  notas: { gap: espacios.espacio1, paddingVertical: espacios.espacio1 },
});
