import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import {
  ProveedorRegistrarCita,
  RUTAS_REGISTRAR_CITA,
  useRegistrarCitaEnPasos,
} from '@/agenda/registrar-cita/estado-registrar-cita';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { useSesion } from '@/sesion/proveedor-sesion';
import { movimiento, useTema } from '@/tema';
import { textos } from '@/textos';

export default function LayoutRegistrarCita() {
  const { activa } = useSesion();
  if (!activa?.barberoId) return <PantallaCarga mensaje={textos.cargaAgenda} />;

  return (
    <ProveedorRegistrarCita
      key={activa.id}
      barberiaId={activa.barberia.id}
      barberoId={activa.barberoId}
    >
      <FlujoRegistrarCita />
    </ProveedorRegistrarCita>
  );
}

function FlujoRegistrarCita() {
  const router = useRouter();
  const reducir = useReducedMotion();
  const { colores } = useTema();
  const { borrador, enviando, registrada, abandonar } = useRegistrarCitaEnPasos();
  const [salida, setSalida] = useState<{ repetir: () => void } | null>(null);
  const [descartada, setDescartada] = useState(false);
  // La fecha y hora de entrada son sugerencias, así que por sí solas no activan el descarte.
  const hayDatos = Boolean(
    borrador.servicioId || borrador.fecha || borrador.cliente.telefono || borrador.notas.trim(),
  );
  const tSalir = textos.registrarCita.pasos.salir;

  // A este nivel se protege la salida del Stack entero, incluidos Atrás de Android y el gesto.
  // El paso anterior, dentro del Stack, conserva el borrador.
  usePreventRemove(
    !registrada && !descartada && !abandonar && (hayDatos || enviando),
    ({ repeat }) => {
      if (!enviando) setSalida({ repetir: repeat });
    },
  );

  useEffect(() => {
    if (!registrada) return;
    router.dismissTo({ pathname: RUTAS_REGISTRAR_CITA.hoy, params: { ...registrada } });
  }, [registrada, router]);

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: reducir ? 'none' : 'slide_from_right',
          animationDuration: movimiento.duracionBase,
          contentStyle: { backgroundColor: colores.colorFondo },
        }}
      />
      <HojaConfirmar
        visible={salida !== null}
        titulo={tSalir.titulo}
        texto={tSalir.texto}
        etiquetaConfirmar={tSalir.descartar}
        etiquetaCancelar={tSalir.seguir}
        destructiva
        alConfirmar={() => {
          setDescartada(true);
          setSalida(null);
          salida?.repetir();
        }}
        alCerrar={() => setSalida(null)}
        testID="hoja-descartar-cita"
      />
    </>
  );
}
