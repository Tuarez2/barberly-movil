// Recomendaciones del asesor desde una barbería (App 2.0, nodo 59:139; T5.5, T5.7, T5.12, T5.13;
// IA-04, IA-05, IA-10, RES-13, D-50, D-128, D-131). Cada opción es el corte que dice la API, con el
// servicio que lo lleva debajo. Sin cortes marcados en la barbería, la opción es el servicio y se
// simula su primera etiqueta recomendable; sin ninguna no se ofrece la simulación.
import { useQueries } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { useFreno } from '@/utilidades/freno';
import { useResultadoAsesor } from '@/api/asesor';
import { claveBarberos, listarBarberosBarberia } from '@/api/barberias';
import { useEnLinea } from '@/api/conexion';
import { type CodigoEstiloCorte, ESTILOS_CORTE, type RecomendacionEstilo } from '@/api/contrato';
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
const RECOMENDABLES = new Set<CodigoEstiloCorte>(
  ESTILOS_CORTE.filter((estilo) => estilo.recomendable).map((estilo) => estilo.codigo),
);

// El corte que se muestra y se simula. Una consulta guardada en memoria antes de D-131 no trae
// `estilo`: se trata como la de una barbería sin cortes.
function corteDe(recomendacion: RecomendacionEstilo): CodigoEstiloCorte | null {
  return (
    recomendacion.estilo?.codigo ??
    recomendacion.servicio.etiquetasEstilo.find((codigo) => RECOMENDABLES.has(codigo)) ??
    null
  );
}

export default function Recomendaciones() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const id = String(parametros.id);
  const router = useRouter();
  const frenar = useFreno();
  const enLinea = useEnLinea();
  const { data: resultado } = useResultadoAsesor(id);
  const recomendaciones = resultado?.recomendaciones.slice(0, MAXIMO_RECOMENDACIONES) ?? [];

  // D-74, D-128: foto real del portafolio de esta barbería por estilo; sin fotos, sin imagen.
  const estilosUnicos = Array.from(
    new Set(
      recomendaciones.map(corteDe).filter((estilo): estilo is CodigoEstiloCorte => estilo !== null),
    ),
  );
  const consultasFotos = useQueries({
    queries: estilosUnicos.map((estilo) => ({
      queryKey: claveBarberos(id, estilo),
      queryFn: () => listarBarberosBarberia(id, estilo),
      enabled: Boolean(resultado && enLinea),
      retry: false,
      staleTime: 60_000,
    })),
  });
  const barberosPorEstilo = new Map(
    estilosUnicos.map((estilo, indice) => [estilo, consultasFotos[indice]?.data]),
  );

  const elementos: ElementoRecomendacion[] = recomendaciones.map((recomendacion) => {
    const estilo = corteDe(recomendacion);
    const corte = recomendacion.estilo ?? null;
    const clave = corte?.codigo ?? recomendacion.servicio.id;
    const precioDuracion = tDetalle.precioDuracion(
      tDetalle.precio(recomendacion.servicio.precio),
      tDetalle.duracion(recomendacion.servicio.duracionMinutos),
    );
    const listaBarberos = estilo ? barberosPorEstilo.get(estilo) : undefined;
    const fotoReferencia = Array.isArray(listaBarberos)
      ? listaBarberos
          .flatMap((barbero) => barbero?.miniaturasPortafolio ?? [])
          .find((foto) => foto.estilo === estilo)
      : undefined;
    return {
      clave,
      servicioId: recomendacion.servicio.id,
      nombre: corte?.nombre ?? recomendacion.servicio.nombre,
      motivo: recomendacion.motivo,
      estiloPruebatelo: estilo,
      indicacion: recomendacion.indicacionBarbero ?? null,
      semanas: recomendacion.semanasMantenimiento ?? null,
      minutos: recomendacion.minutosPeinado ?? null,
      precioDuracion: corte
        ? t.servicioDelCorte(recomendacion.servicio.nombre, precioDuracion)
        : precioDuracion,
      barberosTexto: recomendacion.barberos.length
        ? t.conBarberos(recomendacion.barberos.map((barbero) => barbero.nombreVisible))
        : null,
      fotoReferencia: fotoReferencia ? { id: fotoReferencia.id, url: fotoReferencia.url } : null,
      testID: `recomendacion-${clave}`,
    };
  });

  const volver = () => {
    if (router.canGoBack()) frenar(() => router.back());
    else
      frenar(() =>
        router.replace({ pathname: '/(cliente)/barberias/[id]/asesor', params: { id } }),
      );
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
    frenar(() =>
      router.push(
        rutaPaso('barbero', {
          barberiaId: id,
          servicioId: elemento.servicioId ?? elemento.clave,
          barberoId: null,
          consultaEstiloId: resultado.consultaId,
          estilo: elemento.estiloPruebatelo ?? undefined,
          sinPasoServicio: true,
        }),
      ),
    );
  };

  return (
    <PantallaRecomendaciones
      ambitoFoto={id}
      consultaId={resultado?.consultaId ?? ''}
      pruebasRestantes={resultado?.pruebasRestantes ?? 0}
      renuevaEn={resultado?.renuevaEn ?? null}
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
