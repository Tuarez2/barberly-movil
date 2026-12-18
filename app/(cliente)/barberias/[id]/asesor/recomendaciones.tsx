// Recomendaciones del asesor desde una barbería (App 2.0, nodo 59:139; T5.5, T5.7, T5.12, T5.13;
// IA-04, IA-05, IA-10, RES-13, D-50). Envía la primera etiqueta de `etiquetasEstilo` del servicio
// a POST /asesor-estilo/pruebatelo; si el servicio no tiene etiquetas, oculta el botón Pruébatelo.
import { useQueries, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { useResultadoAsesor } from '@/api/asesor';
import {
  claveBarberia,
  claveBarberos,
  listarBarberosBarberia,
  obtenerBarberia,
} from '@/api/barberias';
import { useEnLinea } from '@/api/conexion';
import {
  descartarFotoPruebateloReserva,
  guardarFotoPruebateloReserva,
} from '@/asesor/foto-pruebatelo-reserva';
import {
  type ElementoRecomendacion,
  type FotoTrabajoRecomendacion,
  PantallaRecomendaciones,
  type SimulacionPruebatelo,
} from '@/asesor/pantalla-recomendaciones';
import { rutaPaso } from '@/reserva/estado-reserva';
import { textos } from '@/textos';

const t = textos.asesor;
const tDetalle = textos.detalleBarberia;
const MAXIMO_RECOMENDACIONES = 3;
const MAXIMO_FOTOS_ESTILO = 3;

export default function Recomendaciones() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const id = String(parametros.id);
  const router = useRouter();
  const enLinea = useEnLinea();
  const { data: resultado } = useResultadoAsesor(id);
  const barberia = useQuery({
    queryKey: claveBarberia(id),
    queryFn: () => obtenerBarberia(id),
    enabled: Boolean(resultado && enLinea),
    retry: false,
  });
  const recomendaciones = resultado?.recomendaciones.slice(0, MAXIMO_RECOMENDACIONES) ?? [];

  // D-74 / T8.60: fotos reales de portafolio de esta barbería filtradas por estilo; sin fotos no hay galería.
  const estilosUnicos = Array.from(
    new Set(
      recomendaciones
        .map((recomendacion) => recomendacion.servicio.etiquetasEstilo[0])
        .filter((estilo): estilo is NonNullable<typeof estilo> => Boolean(estilo)),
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
    const estilo = recomendacion.servicio.etiquetasEstilo[0] ?? null;
    const vistos = new Set<string>();
    const fotos: FotoTrabajoRecomendacion[] = [];
    const listaBarberos = estilo ? barberosPorEstilo.get(estilo) : undefined;
    if (Array.isArray(listaBarberos)) {
      for (const barbero of listaBarberos) {
        if (!Array.isArray(barbero?.miniaturasPortafolio)) continue;
        for (const foto of barbero.miniaturasPortafolio) {
          if (estilo && foto.estilo !== estilo) continue;
          if (vistos.has(foto.id)) continue;
          vistos.add(foto.id);
          fotos.push({ id: foto.id, url: foto.url });
          if (fotos.length >= MAXIMO_FOTOS_ESTILO) break;
        }
        if (fotos.length >= MAXIMO_FOTOS_ESTILO) break;
      }
    }
    return {
      clave: recomendacion.servicio.id,
      nombre: recomendacion.servicio.nombre,
      motivo: recomendacion.motivo,
      descripcion: recomendacion.servicio.descripcion,
      estiloPruebatelo: estilo,
      precioDuracion: tDetalle.precioDuracion(
        tDetalle.precio(recomendacion.servicio.precio),
        tDetalle.duracion(recomendacion.servicio.duracionMinutos),
      ),
      barberosTexto: recomendacion.barberos.length
        ? t.conBarberos(recomendacion.barberos.map((barbero) => barbero.nombreVisible))
        : null,
      fotos,
      testID: `recomendacion-${recomendacion.servicio.id}`,
    };
  });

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
      consultaId={resultado?.consultaId ?? ''}
      pruebasRestantes={resultado?.pruebasRestantes ?? 0}
      renuevaEn={resultado?.renuevaEn ?? null}
      rasgos={resultado?.rasgos ?? null}
      elementos={elementos}
      pruebateloDisponible={resultado?.pruebateloDisponible ?? false}
      alVolver={volver}
      etiquetaAccionPrincipal={(elemento) =>
        barberia.data?.nombre
          ? t.reservarEstiloEnBarberia(elemento.nombre, barberia.data.nombre)
          : t.reservarEstilo(elemento.nombre)
      }
      alAccionPrincipal={reservar}
      testIDPantalla="asesor-recomendaciones"
      testIDSinResultado="recomendaciones-sin-resultado"
      testIDAccionPrincipal="boton-reservar-corte"
    />
  );
}
