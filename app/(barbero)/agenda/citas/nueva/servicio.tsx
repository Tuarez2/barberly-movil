import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import {
  RUTAS_REGISTRAR_CITA,
  useCancelarRegistroCita,
  useRegistrarCitaEnPasos,
} from '@/agenda/registrar-cita/estado-registrar-cita';
import { useServiciosDelBarbero } from '@/agenda/registrar-cita/servicios';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { algunServicioConFoto } from '@/componentes/fila-servicio';
import { OpcionServicioReserva } from '@/reserva/opcion-servicio-reserva';
import { ListaOpciones, MarcoPantallaPaso, MensajeVacio } from '@/reserva/pantalla-paso';
import { radios } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';

const t = textos.registrarCita;

function unico(parametro: string | string[] | undefined) {
  return (Array.isArray(parametro) ? parametro[0] : parametro) || null;
}

export default function RegistrarCitaServicio() {
  const router = useRouter();
  const cancelarRegistro = useCancelarRegistroCita();
  const parametros = useLocalSearchParams<{ fecha?: string; hora?: string }>();
  const enLinea = useEnLinea();
  const { barberiaId, barberoId, borrador, setBorrador } = useRegistrarCitaEnPasos();
  const servicios = useServiciosDelBarbero(barberiaId, barberoId);
  const elegido = servicios.datos?.find((servicio) => servicio.id === borrador.servicioId);
  const conFotos = algunServicioConFoto(servicios.datos ?? []);

  const continuar = () => {
    if (!elegido || !enLinea) return;
    const fecha = unico(parametros.fecha);
    const hora = unico(parametros.hora);
    if (!borrador.fecha && !borrador.horarioDeEntrada && (fecha || hora)) {
      setBorrador((anterior) => ({ ...anterior, horarioDeEntrada: { fecha, hora } }));
    }
    router.push(RUTAS_REGISTRAR_CITA.fechaHora);
  };

  return (
    <MarcoPantallaPaso
      paso={1}
      titulo={[t.pasos.servicio]}
      alVolver={() => {
        if (router.canGoBack()) router.back();
        else router.replace(RUTAS_REGISTRAR_CITA.hoy);
      }}
      alCerrar={cancelarRegistro}
      etiquetaCerrar={t.pasos.cancelarRegistro}
      testID="registrar-cita-servicio"
      pie={
        <BarraInferior
          etiqueta={elegido?.nombre}
          valor={elegido ? textos.detalleBarberia.precio(elegido.precio) : undefined}
          nota={!enLinea ? <NotaSinConexion /> : undefined}
        >
          <Boton
            etiqueta={textos.reserva.continuar}
            deshabilitado={!enLinea || !elegido}
            alPresionar={continuar}
            testID="boton-continuar"
          />
        </BarraInferior>
      }
    >
      {servicios.datos ? (
        servicios.datos.length ? (
          <ListaOpciones>
            {servicios.datos.map((servicio) => (
              <OpcionServicioReserva
                key={servicio.id}
                servicio={servicio}
                conFoto={conFotos}
                seleccionada={servicio.id === elegido?.id}
                alPresionar={() =>
                  setBorrador((estado) => ({ ...estado, servicioId: servicio.id }))
                }
              />
            ))}
          </ListaOpciones>
        ) : (
          <MensajeVacio texto={t.pasos.sinServiciosPropios} testID="sin-servicios" />
        )
      ) : servicios.error ? (
        <EstadoError
          testID="error-registrar"
          testIDReintentar="boton-reintentar"
          mensaje={mensajeDeError(servicios.error)}
          cargando={servicios.cargando}
          alReintentar={() => void reintentarConRed(servicios.reintentar)}
        />
      ) : (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={t.cargandoServicios}
          testID="esqueleto-registrar"
        >
          <Esqueleto alto={76} radio={radios.radioOpcion} />
        </View>
      )}
    </MarcoPantallaPaso>
  );
}
