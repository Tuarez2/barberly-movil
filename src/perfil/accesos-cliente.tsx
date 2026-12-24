// Favoritas y Lista de espera del Perfil del cliente, con sus datos (D-138). Usa las consultas de
// esas pantallas. Si fallan, o sin red y sin datos, queda el texto de siempre, sin error.
import { useRouter } from 'expo-router';

import { useFreno } from '@/utilidades/freno';
import { useBarberias } from '@/api/barberias';
import { useMiListaEspera } from '@/api/lista-espera';
import { barberiasUnicas } from '@/explorar/tarjeta';
import { CuadriculaAccesos } from '@/perfil/cuadricula-accesos';
import { textos } from '@/textos';
import { partesFecha } from '@/utilidades/fechas';

const t = textos.perfil.accesos;
const FILTRO_FAVORITAS = { favoritas: true } as const;
const MAX_PORTADAS = 3;
const MAX_DIAS = 2;

// Solo la primera carga lleva esqueleto: sin red la consulta queda en pausa, y al reintentar una que
// falló se deja el texto que ya se veía.
function cargando(consulta: {
  isPending: boolean;
  fetchStatus: string;
  errorUpdateCount: number;
}): boolean {
  return consulta.isPending && consulta.fetchStatus !== 'paused' && consulta.errorUpdateCount === 0;
}

function diaCorto(fecha: string): string {
  const partes = partesFecha(fecha);
  return `${partes.diaSemana.toLocaleLowerCase('es')} ${partes.dia}`;
}

export function AccesosCliente() {
  const router = useRouter();
  const frenar = useFreno();
  const favoritas = useBarberias(FILTRO_FAVORITAS);
  const espera = useMiListaEspera();

  const totalFavoritas = favoritas.data?.pages[0]?.meta.total;
  const portadas = barberiasUnicas(favoritas.data?.pages)
    .flatMap((barberia) => (barberia.urlPortada ? [barberia.urlPortada] : []))
    .slice(0, MAX_PORTADAS);
  const dias = espera.data ? [...new Set(espera.data.map((i) => i.fecha))].sort() : undefined;

  return (
    <CuadriculaAccesos
      parejos
      testID="cuadricula-accesos-perfil"
      accesos={[
        {
          clave: 'favoritas',
          icono: 'corazon',
          titulo: t.favoritasTitulo,
          subtitulo:
            totalFavoritas === undefined
              ? t.favoritasSubtitulo
              : totalFavoritas === 0
                ? t.favoritasVacio
                : t.favoritasTotal(totalFavoritas),
          portadas,
          cargando: cargando(favoritas),
          alPresionar: () => frenar(() => router.push('/(cliente)/perfil/favoritas')),
          testID: 'boton-abrir-favoritas',
        },
        {
          clave: 'lista-espera',
          icono: 'reloj',
          titulo: t.listaEsperaTitulo,
          subtitulo:
            dias === undefined
              ? t.listaEsperaSubtitulo
              : dias.length === 0
                ? t.esperaVacio
                : t.esperaDias(dias.length),
          detalle: dias?.length
            ? t.esperaDetalle(
                dias.slice(0, MAX_DIAS).map(diaCorto),
                Math.max(0, dias.length - MAX_DIAS),
              )
            : undefined,
          cargando: cargando(espera),
          alPresionar: () => frenar(() => router.push('/(cliente)/perfil/lista-espera')),
          testID: 'boton-abrir-lista-espera',
        },
      ]}
    />
  );
}
