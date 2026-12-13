// Recomendaciones del asesor desde una barbería (App 2.0, nodo 59:139; T5.5, T5.7, T5.12, T5.13;
// IA-04, IA-05, IA-10, RES-13, D-50). Envía la primera etiqueta de `etiquetasEstilo` del servicio
// a POST /asesor-estilo/pruebatelo; si el servicio no tiene etiquetas, oculta el botón Pruébatelo.
import { useLocalSearchParams, useRouter } from 'expo-router';

import { useResultadoAsesor } from '@/api/asesor';
import {
  descartarFotoPruebateloReserva,
  guardarFotoPruebateloReserva,
} from '@/asesor/foto-pruebatelo-reserva';
import {
  type ElementoRecomendacion,
  PantallaRecomendaciones,
  type SimulacionPruebatelo,
} from '@/asesor/pantalla-recomendaciones';
import { rutaPaso } from '@/reserva/estado-reserva';
import { textos } from '@/textos';

const t = textos.asesor;
const tDetalle = textos.detalleBarberia;
const MAXIMO_RECOMENDACIONES = 3;

export default function Recomendaciones() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const id = String(parametros.id);
  const router = useRouter();
  const { data: resultado } = useResultadoAsesor(id);
  const recomendaciones = resultado?.recomendaciones.slice(0, MAXIMO_RECOMENDACIONES) ?? [];

  const elementos: ElementoRecomendacion[] = recomendaciones.map((recomendacion) => ({
    clave: recomendacion.servicio.id,
    nombre: recomendacion.servicio.nombre,
    motivo: recomendacion.motivo,
    descripcion: recomendacion.servicio.descripcion,
    estiloPruebatelo: recomendacion.servicio.etiquetasEstilo[0] ?? null,
    precioDuracion: tDetalle.precioDuracion(
      tDetalle.precio(recomendacion.servicio.precio),
      tDetalle.duracion(recomendacion.servicio.duracionMinutos),
    ),
    barberosTexto: recomendacion.barberos.length
      ? t.conBarberos(recomendacion.barberos.map((barbero) => barbero.nombreVisible))
      : null,
    testID: `recomendacion-${recomendacion.servicio.id}`,
  }));

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/(cliente)/barberias/[id]/asesor', params: { id } });
  };

  const reservar = (elemento: ElementoRecomendacion, simulacion: SimulacionPruebatelo | null) => {
    if (!resultado) return;
    if (simulacion) {
      guardarFotoPruebateloReserva({
        consultaEstiloId: resultado.consultaId,
        ...simulacion,
      });
    } else {
      descartarFotoPruebateloReserva();
    }
    router.push(
      rutaPaso('barbero', {
        barberiaId: id,
        servicioId: elemento.clave,
        barberoId: null,
        consultaEstiloId: resultado.consultaId,
        estilo: elemento.estiloPruebatelo ?? undefined,
        sinPasoServicio: true,
      }),
    );
  };

  return (
    <PantallaRecomendaciones
      ambitoFoto={id}
      rasgos={resultado?.rasgos ?? null}
      elementos={elementos}
      pruebateloDisponible={resultado?.pruebateloDisponible ?? false}
      alVolver={volver}
      etiquetaAccionPrincipal={(elemento) => t.reservarEstilo(elemento.nombre)}
      alAccionPrincipal={reservar}
      testIDPantalla="asesor-recomendaciones"
      testIDSinResultado="recomendaciones-sin-resultado"
      testIDAccionPrincipal="boton-reservar-corte"
    />
  );
}
