import type { HorarioBarberia } from '@/api/contrato';

// El contrato numera los días desde el domingo. La presentación empieza el lunes.
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];

type Pausa = [inicio: string, fin: string];

interface GrupoHorario {
  dias: [number, ...number[]];
  horarios: HorarioBarberia[];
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

export function agruparHorarioSemanal(horarios: readonly HorarioBarberia[]): {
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
      grupos.push({ dias: [dia], horarios: horarioDia });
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
  return { grupos, pausaHabitual: habitual?.pausa };
}
