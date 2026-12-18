// Recomendaciones del asesor de la app (App 2.0, base 59:139; T5.12, T5.13; IA-04, IA-10,
// D-48 a D-50). Muestra hasta 3 estilos de ESTILOS_CORTE en carrusel horizontal con un solo
// Pruébatelo para el estilo visible y el botón fijo "Dónde hacerme un <estilo>".
import { useQueries } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { listarBarberiasPorEstilo, useResultadoAsesorApp } from '@/api/asesor';
import { useEnLinea } from '@/api/conexion';
import { AMBITO_ASESOR_APP } from '@/asesor/foto-asesor';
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
import { textos } from '@/textos';

const t = textos.asesor;
const MAXIMO_RECOMENDACIONES = 3;
const MAXIMO_FOTOS_ESTILO = 3;

export default function RecomendacionesApp() {
  const router = useRouter();
  const enLinea = useEnLinea();
  const { data: resultado } = useResultadoAsesorApp();
  const recomendaciones = resultado?.recomendaciones.slice(0, MAXIMO_RECOMENDACIONES) ?? [];

  // D-74 / T8.60: fotos reales de portafolio del estilo; si no hay, no se muestra galería.
  const consultasFotos = useQueries({
    queries: recomendaciones.map((recomendacion) => ({
      queryKey: ['asesor', 'fotos-estilo', recomendacion.estilo.codigo],
      queryFn: () => listarBarberiasPorEstilo(recomendacion.estilo.codigo, 1, MAXIMO_FOTOS_ESTILO),
      enabled: Boolean(resultado && enLinea),
      retry: false,
      staleTime: 60_000,
    })),
  });

  const elementos: ElementoRecomendacion[] = recomendaciones.map((recomendacion, indice) => {
    const vistos = new Set<string>();
    const fotos: FotoTrabajoRecomendacion[] = [];
    const lista = consultasFotos[indice]?.data?.datos;
    if (Array.isArray(lista)) {
      for (const opcion of lista) {
        if (!Array.isArray(opcion?.fotosPortafolio)) continue;
        for (const foto of opcion.fotosPortafolio) {
          if (vistos.has(foto.id)) continue;
          vistos.add(foto.id);
          fotos.push({ id: foto.id, url: foto.url });
          if (fotos.length >= MAXIMO_FOTOS_ESTILO) break;
        }
        if (fotos.length >= MAXIMO_FOTOS_ESTILO) break;
      }
    }
    return {
      clave: recomendacion.estilo.codigo,
      nombre: recomendacion.estilo.nombre,
      motivo: recomendacion.motivo,
      descripcion: recomendacion.estilo.descripcion,
      estiloPruebatelo: recomendacion.estilo.codigo,
      fotos,
      testID: `recomendacion-estilo-${recomendacion.estilo.codigo}`,
    };
  });

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(cliente)/(pestanas)/asesor');
  };

  const abrirDondeHacertelo = (
    elemento: ElementoRecomendacion,
    simulacion: SimulacionPruebatelo | null,
  ) => {
    if (!resultado) return;
    if (simulacion) {
      guardarFotoPruebateloReserva({
        consultaEstiloId: resultado.consultaId,
        ...simulacion,
      });
    } else {
      descartarFotoPruebateloReserva();
    }
    router.push({
      pathname: '/(cliente)/asesor/donde-hacertelo',
      params: {
        estilo: elemento.clave,
        consultaEstiloId: resultado.consultaId,
      },
    });
  };

  return (
    <PantallaRecomendaciones
      ambitoFoto={AMBITO_ASESOR_APP}
      consultaId={resultado?.consultaId ?? ''}
      pruebasRestantes={resultado?.pruebasRestantes ?? 0}
      renuevaEn={resultado?.renuevaEn ?? null}
      rasgos={resultado?.rasgos ?? null}
      elementos={elementos}
      pruebateloDisponible={resultado?.pruebateloDisponible ?? false}
      alVolver={volver}
      etiquetaAccionPrincipal={(elemento) => t.dondeHacermeEstilo(elemento.nombre)}
      alAccionPrincipal={abrirDondeHacertelo}
      testIDPantalla="asesor-app-recomendaciones"
      testIDSinResultado="recomendaciones-app-sin-resultado"
      testIDAccionPrincipal="boton-donde-hacertelo"
    />
  );
}
