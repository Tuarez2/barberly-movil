// Recomendaciones del asesor de la app (App 2.0, base 59:139; T5.12, T5.13; IA-04, IA-10,
// D-48 a D-50, D-128). Muestra hasta 3 estilos de ESTILOS_CORTE en lista, con uno abierto, y el
// botón fijo "Dónde hacerme un <estilo>".
import { useQueries } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { useFreno } from '@/utilidades/freno';
import { listarBarberiasPorEstilo, useResultadoAsesorApp } from '@/api/asesor';
import { useEnLinea } from '@/api/conexion';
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
// Una sola foto de referencia por estilo (D-128): basta la primera barbería que la tenga.
const BARBERIAS_PARA_FOTO = 3;

export default function RecomendacionesApp() {
  const router = useRouter();
  const frenar = useFreno();
  const enLinea = useEnLinea();
  const { data: resultado } = useResultadoAsesorApp();
  const recomendaciones = resultado?.recomendaciones.slice(0, MAXIMO_RECOMENDACIONES) ?? [];

  // D-74, D-128: foto real de portafolio del estilo; si no hay, la opción va sin imagen.
  const consultasFotos = useQueries({
    queries: recomendaciones.map((recomendacion) => ({
      queryKey: ['asesor', 'fotos-estilo', recomendacion.estilo.codigo],
      queryFn: () => listarBarberiasPorEstilo(recomendacion.estilo.codigo, 1, BARBERIAS_PARA_FOTO),
      enabled: Boolean(resultado && enLinea),
      retry: false,
      staleTime: 60_000,
    })),
  });

  const elementos: ElementoRecomendacion[] = recomendaciones.map((recomendacion, indice) => {
    const lista = consultasFotos[indice]?.data?.datos;
    const fotoReferencia = Array.isArray(lista)
      ? lista.flatMap((opcion) => opcion?.fotosPortafolio ?? [])[0]
      : undefined;
    return {
      clave: recomendacion.estilo.codigo,
      nombre: recomendacion.estilo.nombre,
      motivo: recomendacion.motivo,
      estiloPruebatelo: recomendacion.estilo.codigo,
      indicacion: recomendacion.indicacionBarbero ?? null,
      semanas: recomendacion.semanasMantenimiento ?? null,
      minutos: recomendacion.minutosPeinado ?? null,
      fotoReferencia: fotoReferencia ? { id: fotoReferencia.id, url: fotoReferencia.url } : null,
      testID: `recomendacion-estilo-${recomendacion.estilo.codigo}`,
    };
  });

  const volver = () => {
    if (router.canGoBack()) frenar(() => router.back());
    else frenar(() => router.replace('/(cliente)/(pestanas)/asesor'));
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
    frenar(() =>
      router.push({
        pathname: '/(cliente)/asesor/donde-hacertelo',
        params: {
          estilo: elemento.clave,
          consultaEstiloId: resultado.consultaId,
        },
      }),
    );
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
