// Modelo de la agenda en lista (D-108, T10.109): convierte las citas, los bloqueos y los huecos libres
// de un día en filas en orden de hora. No pinta nada: así el orden, la línea de «ahora» y las marcas
// se prueban sin renderizar.
import type { Bloqueo, CitaAgenda, JornadaAgenda, MarcaCliente } from '@/api/contrato';

import {
  type CitaDestacada,
  depurarHuecosLibres,
  minutosDeHora,
  minutosEnDia,
  type Tramo,
  tramoBloqueo,
} from './agenda';

const BLOQUE_MINUTOS = 15;
// De mayor a menor prioridad: una cita muestra una sola marca del cliente.
const PRIORIDAD_MARCAS: readonly MarcaCliente[] = [
  'AUSENCIAS',
  'PRIMERA_VISITA',
  'VOLVIO',
  'FRECUENTE',
];

// Elige la marca que se muestra: Ausencias, Nuevo, Volvió y Frecuente, en ese orden. La API ya manda
// una sola marca por cita (con su propia prioridad en api/src/compartido/clientes-barberia.ts); esto
// es la defensa de la app por si algún día llegan varias.
export function elegirMarca(
  marcas: readonly (MarcaCliente | null | undefined)[],
): MarcaCliente | null {
  return PRIORIDAD_MARCAS.find((marca) => marcas.includes(marca)) ?? null;
}

interface FilaBase {
  clave: string;
  inicio: number;
  fin: number;
  // Terminó antes de ahora (solo hoy).
  pasada: boolean;
}

export type Fila =
  | (FilaBase & { tipo: 'abre' })
  | (FilaBase & { tipo: 'cierra' })
  | (FilaBase & { tipo: 'ahora' })
  | (FilaBase & {
      tipo: 'cita';
      cita: CitaAgenda;
      destacada: CitaDestacada | null;
      marca: MarcaCliente | null;
      // Hoy: CONFIRMADA que ya terminó y sigue sin cerrar. Va fuera de «Antes», sobre la línea de ahora.
      sinCerrar: boolean;
    })
  | (FilaBase & { tipo: 'bloqueo'; bloqueo: Bloqueo })
  // `empezado`: el tramo ya corre (hoy, desde el próximo bloque de 15 minutos): «Libre hasta las…».
  | (FilaBase & { tipo: 'libre'; empezado: boolean });

export interface EntradaFilas {
  fecha: string;
  zona: string;
  citas: readonly CitaAgenda[];
  bloqueos: readonly Bloqueo[];
  // Los huecos libres desde ahora: de aquí salen tanto la fila como su acción.
  libres: readonly Tramo[];
  jornada: JornadaAgenda | null;
  // Solo en el día de hoy.
  ahora: Date | null;
  destacada: CitaDestacada | null;
  // Saca de su sitio las CONFIRMADAS ya terminadas y las pone sobre la línea de ahora, con «Sin
  // cerrar». Se apaga en el cierre del día, donde ya van en «Por cerrar».
  sinCerrarAparte?: boolean;
}

// Desempate a la misma hora: los marcos de la jornada van antes que lo que empieza en ese minuto.
const ORDEN_TIPO: Record<Fila['tipo'], number> = {
  abre: 0,
  cierra: 0,
  bloqueo: 1,
  cita: 2,
  libre: 3,
  ahora: 4,
};

export function construirFilas({
  fecha,
  zona,
  citas,
  bloqueos,
  libres,
  jornada,
  ahora,
  destacada,
  sinCerrarAparte = true,
}: EntradaFilas): Fila[] {
  const minutoAhora = ahora ? minutosEnDia(ahora.toISOString(), fecha, zona) : null;
  const terminada = (fin: number) => minutoAhora !== null && fin <= minutoAhora;

  // Defensa: una cita cancelada no ocupa tiempo ni se pinta (Hoy ya las quita con citasVisibles).
  const filasCitas = citas
    .filter((cita) => cita.estado !== 'CANCELADA')
    .map((cita): Fila => {
      const inicio = minutosEnDia(cita.iniciaEn, fecha, zona);
      const fin = minutosEnDia(cita.terminaEn, fecha, zona);
      return {
        tipo: 'cita',
        clave: `cita-${cita.id}`,
        inicio,
        fin,
        pasada: terminada(fin),
        cita,
        destacada: destacada?.id === cita.id ? destacada : null,
        marca: elegirMarca([cita.marcaCliente]),
        sinCerrar: sinCerrarAparte && cita.estado === 'CONFIRMADA' && terminada(fin),
      };
    });
  const filasBloqueos = bloqueos.map((bloqueo): Fila => {
    const { inicio, fin } = tramoBloqueo(bloqueo, fecha, zona);
    return {
      tipo: 'bloqueo',
      clave: `bloqueo-${bloqueo.id}`,
      inicio,
      fin,
      pasada: terminada(fin),
      bloqueo,
    };
  });
  const siguienteBloque =
    minutoAhora === null ? null : Math.ceil(minutoAhora / BLOQUE_MINUTOS) * BLOQUE_MINUTOS;
  const filasLibres = depurarHuecosLibres(libres, [...filasCitas, ...filasBloqueos])
    // Un hueco que ya terminó no es un hueco: los pasados no se muestran.
    .filter((tramo) => minutoAhora === null || tramo.fin > minutoAhora)
    .map((tramo): Fila => ({
      tipo: 'libre',
      clave: `libre-${tramo.inicio}`,
      inicio: tramo.inicio,
      fin: tramo.fin,
      pasada: false,
      // Los huecos de hoy llegan recortados al próximo bloque: el que arranca ahí ya está corriendo.
      empezado: siguienteBloque !== null && tramo.inicio <= siguienteBloque,
    }));

  const apertura = jornada ? minutosDeHora(jornada.inicio) : null;
  const cierre = jornada ? minutosDeHora(jornada.fin) : null;
  // Hoy solo aparece el que aplica a este momento; otras fechas llevan los dos como marco. Se ordenan
  // por hora junto con el resto: una cita antes de abrir queda arriba de «Abre» y una posterior al
  // cierre, debajo de «Cierre».
  const marcos: Fila[] = [];
  if (apertura !== null && (minutoAhora === null || minutoAhora < apertura)) {
    marcos.push({ tipo: 'abre', clave: 'abre', inicio: apertura, fin: apertura, pasada: false });
  }
  if (cierre !== null && (minutoAhora === null || minutoAhora >= cierre)) {
    marcos.push({
      tipo: 'cierra',
      clave: 'cierre',
      inicio: cierre,
      fin: cierre,
      pasada: terminada(cierre),
    });
  }
  const filas: Fila[] = [...marcos, ...filasCitas, ...filasBloqueos, ...filasLibres].sort(
    (a, b) => a.inicio - b.inicio || a.fin - b.fin || ORDEN_TIPO[a.tipo] - ORDEN_TIPO[b.tipo],
  );

  if (minutoAhora !== null) {
    const fila: Fila = {
      tipo: 'ahora',
      clave: 'ahora',
      inicio: minutoAhora,
      fin: minutoAhora,
      pasada: false,
    };
    // Antes de la cita en curso o, si no hay, antes de la primera fila que aún no terminó.
    const enCurso = destacada?.enCurso
      ? filas.findIndex((otra) => otra.tipo === 'cita' && otra.cita.id === destacada.id)
      : -1;
    const primeraFutura = filas.findIndex((otra) => !otra.pasada);
    const posicion = enCurso >= 0 ? enCurso : primeraFutura >= 0 ? primeraFutura : filas.length;
    filas.splice(posicion, 0, fila);

    // Las sin cerrar salen de su hora y quedan juntas, en orden, justo encima de la línea de ahora.
    const sinCerrar = filas.filter((otra) => otra.tipo === 'cita' && otra.sinCerrar);
    if (sinCerrar.length > 0) {
      const resto = filas.filter((otra) => !sinCerrar.includes(otra));
      resto.splice(resto.indexOf(fila), 0, ...sinCerrar);
      return resto;
    }
  }
  return filas;
}
