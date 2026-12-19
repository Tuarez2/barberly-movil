import type { CitaAgenda } from '@/api/contrato';
import { textos } from '@/textos';
import { horaLocal } from '@/utilidades/fechas';

import { proximaCita } from './agenda';

// D-104: la frase bajo el saludo de Hoy. `citas` son las visibles del día (sin canceladas) y las
// horas salen en la zona de la barbería.
export function fraseContextoHoy(citas: CitaAgenda[], ahora: Date, zona: string): string {
  const t = textos.agenda.contexto;
  if (citas.length === 0) return t.diaLibre;
  const destacada = proximaCita(citas, ahora);
  const cita = citas.find((elemento) => elemento.id === destacada?.id);
  if (!destacada || !cita) return t.jornadaTerminada;
  if (!destacada.enCurso) return t.proxima(horaLocal(cita.iniciaEn, zona));
  const nombre = cita.cliente.nombre?.trim().split(/\s+/)[0];
  return nombre ? t.atendiendo(nombre) : t.atendiendoSinNombre;
}
