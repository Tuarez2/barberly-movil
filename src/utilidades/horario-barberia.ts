import type { HorarioBarberia } from '@/api/contrato';

// El contrato numera los días desde el domingo. La presentación empieza el lunes.
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];

type Pausa = [inicio: string, fin: string];

interface GrupoHorario {
  dias: [number, ...number[]];
  horarios: HorarioBarberia[];
  // D-124: el día de hoy va en su propia fila y ningún grupo lo cruza.
  esHoy: boolean;
}

function pausaHorario(horario: HorarioBarberia): Pausa | undefined {
  return horario.inicioPausa && horario.finPausa
    ? [horario.inicioPausa, horario.finPausa]
    : undefined;
}

function coincidePausa(horario: HorarioBarberia, pausa: Pausa): boolean {
  return horario.inicioPausa === pausa[0] && horario.finPausa === pausa[1];
}

// null representa la excepción «sin pausa» y undefined omite la nota de la fila.
export function pausaVisible(
  horario: HorarioBarberia,
  pausaHabitual: Pausa | undefined,
): Pausa | null | undefined {
  const pausa = pausaHorario(horario);
  if (!pausaHabitual) return pausa;
  return coincidePausa(horario, pausaHabitual) ? undefined : (pausa ?? null);
}

function horariosIguales(anterior: HorarioBarberia[], actual: HorarioBarberia[]): boolean {
  return (
    anterior.length === actual.length &&
    anterior.every((horario, indice) => {
      const otro = actual[indice];
      return (
        otro !== undefined &&
        horario.horaApertura === otro.horaApertura &&
        horario.horaCierre === otro.horaCierre &&
        horario.inicioPausa === otro.inicioPausa &&
        horario.finPausa === otro.finPausa
      );
    })
  );
}

// Con `diaHoy` (0 = domingo, en la zona de la barbería) el grupo que lo contiene se parte en el
// tramo anterior, el propio día y el tramo posterior, en su lugar de la semana.
function separarHoy(grupos: GrupoHorario[], diaHoy: number | undefined): GrupoHorario[] {
  if (diaHoy === undefined) return grupos;
  return grupos.flatMap((grupo): GrupoHorario[] => {
    const posicion = grupo.dias.indexOf(diaHoy);
    if (posicion === -1) return [grupo];
    const antes = grupo.dias.slice(0, posicion);
    const despues = grupo.dias.slice(posicion + 1);
    const partes: GrupoHorario[] = [];
    const [primeroAntes, ...restoAntes] = antes;
    if (primeroAntes !== undefined) {
      partes.push({ dias: [primeroAntes, ...restoAntes], horarios: grupo.horarios, esHoy: false });
    }
    partes.push({ dias: [diaHoy], horarios: grupo.horarios, esHoy: true });
    const [primeroDespues, ...restoDespues] = despues;
    if (primeroDespues !== undefined) {
      partes.push({
        dias: [primeroDespues, ...restoDespues],
        horarios: grupo.horarios,
        esHoy: false,
      });
    }
    return partes;
  });
}

export function agruparHorarioSemanal(
  horarios: readonly HorarioBarberia[],
  diaHoy?: number,
): {
  grupos: GrupoHorario[];
  pausaHabitual: Pausa | undefined;
} {
  const ordenados = [...horarios].sort((a, b) => a.horaApertura.localeCompare(b.horaApertura));
  const grupos: GrupoHorario[] = [];
  for (const dia of ORDEN_DIAS) {
    const horarioDia = ordenados.filter((horario) => horario.diaSemana === dia);
    const anterior = grupos.at(-1);
    if (anterior && horariosIguales(anterior.horarios, horarioDia)) {
      anterior.dias.push(dia);
    } else {
      grupos.push({ dias: [dia], horarios: horarioDia, esHoy: false });
    }
  }

  const frecuencias = new Map<string, { pausa: Pausa; dias: number }>();
  let diasAbiertos = 0;
  for (const { dias, horarios: horasDelGrupo } of grupos) {
    const primero = horasDelGrupo[0];
    if (!primero) continue;
    diasAbiertos += dias.length;
    const pausa = pausaHorario(primero);
    if (!pausa || !horasDelGrupo.every((horario) => coincidePausa(horario, pausa))) continue;

    const clave = pausa.join('-');
    const frecuencia = frecuencias.get(clave) ?? { pausa, dias: 0 };
    frecuencia.dias += dias.length;
    frecuencias.set(clave, frecuencia);
  }

  const habitual = [...frecuencias.values()].find(({ dias }) => dias > diasAbiertos / 2);
  return { grupos: separarHoy(grupos, diaHoy), pausaHabitual: habitual?.pausa };
}
