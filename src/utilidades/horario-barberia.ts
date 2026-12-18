import type { HorarioBarberia } from '@/api/contrato';

// El contrato numera los días desde el domingo. La presentación empieza el lunes.
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];

type Pausa = [inicio: string, fin: string];

interface GrupoHorario {
  dias: [number, ...number[]];
  horarios: HorarioBarberia[];
}

export function pausaHorario(horario: HorarioBarberia): Pausa | undefined {
  return horario.inicioPausa && horario.finPausa
    ? [horario.inicioPausa, horario.finPausa]
    : undefined;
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
  pausaComun: Pausa | undefined;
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

  const pausa = horarios[0] ? pausaHorario(horarios[0]) : undefined;
  const pausaComun =
    pausa &&
    horarios.every((horario) => horario.inicioPausa === pausa[0] && horario.finPausa === pausa[1])
      ? pausa
      : undefined;
  return { grupos, pausaComun };
}
