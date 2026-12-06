// Recomendaciones del asesor de la app (App 2.0, base 59:139; T5.12, T5.13; IA-04, IA-10,
// D-48 a D-50). Muestra hasta 3 estilos de ESTILOS_CORTE en carrusel horizontal con un solo
// Pruébatelo para el estilo visible y el botón fijo "Dónde hacerme un <estilo>".
import { useRouter } from 'expo-router';

import { useResultadoAsesorApp } from '@/api/asesor';
import { AMBITO_ASESOR_APP } from '@/asesor/foto-asesor';
import {
  descartarFotoPruebateloReserva,
  guardarFotoPruebateloReserva,
} from '@/asesor/foto-pruebatelo-reserva';
import {
  type ElementoRecomendacion,
  PantallaRecomendaciones,
  type SimulacionPruebatelo,
} from '@/asesor/pantalla-recomendaciones';
import { textos } from '@/textos';

const t = textos.asesor;
const MAXIMO_RECOMENDACIONES = 3;

export default function RecomendacionesApp() {
  const router = useRouter();
  const { data: resultado } = useResultadoAsesorApp();
  const recomendaciones = resultado?.recomendaciones.slice(0, MAXIMO_RECOMENDACIONES) ?? [];

  const elementos: ElementoRecomendacion[] = recomendaciones.map((recomendacion) => ({
    clave: recomendacion.estilo.codigo,
    nombre: recomendacion.estilo.nombre,
    motivo: recomendacion.motivo,
    descripcion: recomendacion.estilo.descripcion,
    estiloPruebatelo: recomendacion.estilo.codigo,
    testID: `recomendacion-estilo-${recomendacion.estilo.codigo}`,
  }));

  const volver = () => {
    descartarFotoPruebateloReserva();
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
