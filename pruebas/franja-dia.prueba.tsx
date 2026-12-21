// Pruebas de FranjaDia y su lógica pura (D-113, T10.136).
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import {
  ANCHO_MINIMO_TRAMO_PCT,
  bloqueoQueCubreDia,
  calcularEjeSemana,
  calcularTramosDiaAgenda,
  EJE_SEMANA_DEFECTO,
  jornadaHabitualDia,
  marcasHoraEje,
  posicionarTramos,
} from '@/agenda/franja-dia';
import type { Bloqueo, CitaAgenda, DiaAgenda, HorarioAtencion } from '@/api/contrato';
import { FranjaDia } from '@/componentes/franja-dia';
import { colores, conAlfa, ForzarModo } from '@/tema';

const ZONA = 'America/Guayaquil';
const HOY = '2026-12-23';

function iso(fecha: string, hora: string): string {
  return new Date(`${fecha}T${hora}:00-05:00`).toISOString();
}

function crearCita(
  id: string,
  fecha: string,
  inicio: string,
  fin: string,
  estado: CitaAgenda['estado'] = 'CONFIRMADA',
): CitaAgenda {
  return {
    id,
    estado,
    iniciaEn: iso(fecha, inicio),
    terminaEn: iso(fecha, fin),
    pendienteDeCierre: false,
    cliente: { nombre: 'Mateo Silva', telefono: null },
    servicio: { id: 'srv-1', nombre: 'Corte' },
    barbero: { id: 'bar-1', nombreVisible: 'Carlos' },
  };
}

function crearBloqueo(
  id: string,
  iniciaEn: string,
  terminaEn: string,
  barberoId: string | null = 'bar-1',
  motivo: string | null = 'Almuerzo',
): Bloqueo {
  return { id, barberoId, iniciaEn, terminaEn, motivo, estado: 'APROBADO' };
}

function crearDia(fecha: string, cambios: Partial<DiaAgenda> = {}): DiaAgenda {
  return {
    fecha,
    totalCitas: 0,
    completadas: 0,
    ingresos: '0.00',
    citas: [],
    bloqueos: [],
    huecos: [],
    jornada: { inicio: '09:00', fin: '20:00' },
    ...cambios,
  };
}

describe('T10.136: función pura de FranjaDia', () => {
  it('deriva noDisponible de jornada menos citas y huecos (pausa y bloqueo parcial sin datos extra)', () => {
    // Jornada 09:00-20:00, cita 10:00-11:00, pausa 13:00-14:00, bloqueo parcial 16:00-17:00.
    const dia = crearDia('2026-12-24', {
      totalCitas: 1,
      citas: [crearCita('c1', '2026-12-24', '10:00', '11:00')],
      huecos: [
        { iniciaEn: iso('2026-12-24', '09:00'), terminaEn: iso('2026-12-24', '10:00') },
        { iniciaEn: iso('2026-12-24', '11:00'), terminaEn: iso('2026-12-24', '13:00') },
        { iniciaEn: iso('2026-12-24', '14:00'), terminaEn: iso('2026-12-24', '16:00') },
        { iniciaEn: iso('2026-12-24', '17:00'), terminaEn: iso('2026-12-24', '20:00') },
      ],
    });

    const tramos = calcularTramosDiaAgenda({ dia, hoy: HOY, ahoraMinutos: 14 * 60, zona: ZONA });

    expect(tramos).toEqual([
      { inicio: 13 * 60, fin: 14 * 60, tipo: 'noDisponible' },
      { inicio: 16 * 60, fin: 17 * 60, tipo: 'noDisponible' },
      { inicio: 10 * 60, fin: 11 * 60, tipo: 'cita' },
    ]);
  });

  it('maneja citas seguidas, cita fuera de la jornada, huecos nulos y día sin jornada', () => {
    // Citas seguidas 10:00-10:45 y 10:45-11:30, más una cita fuera de la jornada (20:30-21:00).
    const conSeguidasYFuera = crearDia(HOY, {
      totalCitas: 3,
      citas: [
        crearCita('c1', HOY, '10:00', '10:45', 'COMPLETADA'),
        crearCita('c2', HOY, '10:45', '11:30', 'CONFIRMADA'),
        crearCita('c3', HOY, '20:30', '21:00', 'CONFIRMADA'),
        crearCita('c4', HOY, '12:00', '12:30', 'CANCELADA'),
      ],
      huecos: [
        { iniciaEn: iso(HOY, '09:00'), terminaEn: iso(HOY, '10:00') },
        { iniciaEn: iso(HOY, '11:30'), terminaEn: iso(HOY, '20:00') },
      ],
    });

    // Ahora = 11:00: la cita 10:00-10:45 ya terminó (citaPasada); 10:45-11:30 sigue activa (cita).
    expect(
      calcularTramosDiaAgenda({
        dia: conSeguidasYFuera,
        hoy: HOY,
        ahoraMinutos: 11 * 60,
        zona: ZONA,
      }),
    ).toEqual([
      { inicio: 10 * 60, fin: 10 * 60 + 45, tipo: 'citaPasada' },
      { inicio: 10 * 60 + 45, fin: 11 * 60 + 30, tipo: 'cita' },
      { inicio: 20 * 60 + 30, fin: 21 * 60, tipo: 'cita' },
    ]);

    // Con huecos null: usa los bloqueos recortados a la jornada sin romper.
    const sinHuecos = crearDia('2026-12-24', {
      totalCitas: 1,
      citas: [crearCita('c5', '2026-12-24', '10:00', '11:00')],
      bloqueos: [crearBloqueo('b1', iso('2026-12-24', '13:00'), iso('2026-12-24', '14:00'))],
      huecos: null,
    });
    expect(
      calcularTramosDiaAgenda({ dia: sinHuecos, hoy: HOY, ahoraMinutos: 11 * 60, zona: ZONA }),
    ).toEqual([
      { inicio: 13 * 60, fin: 14 * 60, tipo: 'noDisponible' },
      { inicio: 10 * 60, fin: 11 * 60, tipo: 'cita' },
    ]);

    // Día sin jornada: vacío si no hay citas; con citas muestra solo las citas.
    const libre = crearDia('2026-12-27', { jornada: null, huecos: [] });
    expect(
      calcularTramosDiaAgenda({ dia: libre, hoy: HOY, ahoraMinutos: 11 * 60, zona: ZONA }),
    ).toEqual([]);

    const citaSinJornada = crearDia('2026-12-27', {
      jornada: null,
      huecos: [],
      totalCitas: 1,
      citas: [crearCita('c6', '2026-12-27', '15:00', '16:00')],
    });
    expect(
      calcularTramosDiaAgenda({
        dia: citaSinJornada,
        hoy: HOY,
        ahoraMinutos: 11 * 60,
        zona: ZONA,
      }),
    ).toEqual([{ inicio: 15 * 60, fin: 16 * 60, tipo: 'cita' }]);
  });

  it('calcula el eje semanal (09:00-20:00 sin datos) y amplía con citas fuera de jornada', () => {
    expect(calcularEjeSemana([crearDia('2026-12-27', { jornada: null })], ZONA)).toEqual(
      EJE_SEMANA_DEFECTO,
    );
    const eje = calcularEjeSemana(
      [
        crearDia('2026-12-23', { jornada: { inicio: '09:00', fin: '20:00' } }),
        crearDia('2026-12-24', {
          jornada: { inicio: '10:00', fin: '19:00' },
          totalCitas: 1,
          citas: [crearCita('c1', '2026-12-24', '08:00', '08:30')],
        }),
      ],
      ZONA,
    );
    expect(eje).toEqual({ inicio: 8 * 60, fin: 20 * 60 });
    expect(marcasHoraEje(EJE_SEMANA_DEFECTO)).toEqual([9 * 60, 12 * 60, 15 * 60, 18 * 60]);
  });

  it('garantiza ancho mínimo visible incluso cuando un tramo corto está pegado al final del eje', () => {
    const eje = { inicio: 9 * 60, fin: 20 * 60 }; // 660 min
    const posicionados = posicionarTramos(
      [
        // 5 min en el medio (~0.76 % real → sube a ANCHO_MINIMO_TRAMO_PCT)
        { inicio: 12 * 60, fin: 12 * 60 + 5, tipo: 'cita' },
        // 5 min pegados al final exacto del eje (19:55 a 20:00)
        { inicio: 19 * 60 + 55, fin: 20 * 60, tipo: 'bloqueoNuevo' },
      ],
      eje,
    );

    expect(posicionados).toHaveLength(2);
    expect(posicionados[0]!.anchoPct).toBe(ANCHO_MINIMO_TRAMO_PCT);
    expect(posicionados[1]!.anchoPct).toBe(ANCHO_MINIMO_TRAMO_PCT);
    expect(posicionados[1]!.izquierdaPct).toBe(100 - ANCHO_MINIMO_TRAMO_PCT);
    expect(posicionados[1]!.izquierdaPct + posicionados[1]!.anchoPct).toBeLessThanOrEqual(100);
  });

  it('bloqueoQueCubreDia detecta jornada exacta, inicio 08:30, dos bloqueos juntos, 24 h en día libre, parcial en día libre y horarios sin cargar', () => {
    // Horario general (08:00-21:00) y barbero (09:00-20:00) para jueves (4) y viernes (5); domingo (0) no trabaja.
    const horarios: HorarioAtencion[] = [
      {
        barberoId: null,
        diaSemana: 4,
        horaApertura: '08:00',
        horaCierre: '21:00',
        inicioPausa: null,
        finPausa: null,
      },
      {
        barberoId: 'bar-1',
        diaSemana: 4,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: '13:00',
        finPausa: '14:00',
      },
      {
        barberoId: null,
        diaSemana: 5,
        horaApertura: '09:00',
        horaCierre: '20:00',
        inicioPausa: null,
        finPausa: null,
      },
      {
        barberoId: 'bar-1',
        diaSemana: 5,
        horaApertura: '08:00',
        horaCierre: '21:00',
        inicioPausa: null,
        finPausa: null,
      },
    ];

    // Cruce del general con el barbero: jueves 09:00-20:00, viernes 09:00-20:00, domingo null.
    const jornadaJueves = jornadaHabitualDia('2026-12-24', horarios, 'bar-1');
    const jornadaViernes = jornadaHabitualDia('2026-12-25', horarios, 'bar-1');
    const jornadaDomingo = jornadaHabitualDia('2026-12-27', horarios, 'bar-1');
    expect(jornadaJueves).toEqual({ inicio: 9 * 60, fin: 20 * 60 });
    expect(jornadaViernes).toEqual({ inicio: 9 * 60, fin: 20 * 60 });
    expect(jornadaDomingo).toBeNull();

    // 1. Jornada exacta (09:00 a 20:00) en día laborable.
    const bloqueoExacto = crearBloqueo(
      'b-exacto',
      iso('2026-12-24', '09:00'),
      iso('2026-12-24', '20:00'),
      'bar-1',
      'Curso',
    );
    expect(
      bloqueoQueCubreDia(
        crearDia('2026-12-24', { jornada: null, bloqueos: [bloqueoExacto] }),
        ZONA,
        jornadaJueves,
      ),
    ).toEqual(bloqueoExacto);

    // 2. Primer día de vacaciones que empieza a las 08:30 (cubre desde antes de abrir hasta el final).
    const vacDesde0830 = crearBloqueo(
      'b-0830',
      iso('2026-12-24', '08:30'),
      iso('2026-12-28', '00:00'),
      'bar-1',
      'Vacaciones',
    );
    expect(
      bloqueoQueCubreDia(
        crearDia('2026-12-24', { jornada: null, bloqueos: [vacDesde0830] }),
        ZONA,
        jornadaJueves,
      ),
    ).toEqual(vacDesde0830);

    // 3. Dos bloqueos que juntos cubren toda la jornada (09:00-14:00 y 14:00-20:00).
    const manana = crearBloqueo(
      'b-manana',
      iso('2026-12-24', '09:00'),
      iso('2026-12-24', '14:00'),
      'bar-1',
      'Médico',
    );
    const tarde = crearBloqueo(
      'b-tarde',
      iso('2026-12-24', '14:00'),
      iso('2026-12-24', '20:00'),
      'bar-1',
      'Trámite',
    );
    expect(
      bloqueoQueCubreDia(
        crearDia('2026-12-24', { jornada: null, bloqueos: [manana, tarde] }),
        ZONA,
        jornadaJueves,
      ),
    ).toEqual(manana);

    // 4. Bloqueo de 24 h en un día que el barbero NO trabaja (domingo): se sigue mostrando bloqueado.
    const cierreDomingo = crearBloqueo(
      'b-24h-dom',
      iso('2026-12-27', '00:00'),
      iso('2026-12-28', '00:00'),
      null,
      'Feriado',
    );
    expect(
      bloqueoQueCubreDia(
        crearDia('2026-12-27', { jornada: null, bloqueos: [cierreDomingo] }),
        ZONA,
        jornadaDomingo,
      ),
    ).toEqual(cierreDomingo);

    // 5. Bloqueo parcial de 1 hora en un día que no trabaja: sigue siendo "No trabajas".
    const parcialEnLibre = crearDia('2026-12-27', {
      jornada: null,
      bloqueos: [crearBloqueo('b-parcial', iso('2026-12-27', '10:00'), iso('2026-12-27', '11:00'))],
    });
    expect(bloqueoQueCubreDia(parcialEnLibre, ZONA, jornadaDomingo)).toBeNull();

    // 6. Horarios sin cargar (undefined): usa regla de 24 h (día intermedio de vacaciones sí, 09:00-20:00 no).
    expect(jornadaHabitualDia('2026-12-24', undefined, 'bar-1')).toBeNull();
    expect(
      bloqueoQueCubreDia(
        crearDia('2026-12-24', { jornada: null, bloqueos: [bloqueoExacto] }),
        ZONA,
        null,
      ),
    ).toBeNull();
    const diaIntermedio = crearDia('2026-12-25', { jornada: null, bloqueos: [vacDesde0830] });
    expect(bloqueoQueCubreDia(diaIntermedio, ZONA, null)).toEqual(vacDesde0830);

    // Prioriza el cierre de toda la barbería (barberoId null) si coincide con uno propio.
    const cierreLocal = crearBloqueo(
      'b-local',
      iso('2026-12-25', '00:00'),
      iso('2026-12-26', '00:00'),
      null,
      'Navidad',
    );
    const conAmbos = crearDia('2026-12-25', {
      jornada: null,
      bloqueos: [vacDesde0830, cierreLocal],
    });
    expect(bloqueoQueCubreDia(conAmbos, ZONA, jornadaViernes)).toEqual(cierreLocal);
  });
});

describe('T10.136: componente FranjaDia', () => {
  const tramos = [
    { inicio: 10 * 60, fin: 11 * 60, tipo: 'cita' as const },
    { inicio: 11 * 60, fin: 12 * 60, tipo: 'citaPasada' as const },
    { inicio: 13 * 60, fin: 14 * 60, tipo: 'noDisponible' as const },
    { inicio: 15 * 60, fin: 16 * 60, tipo: 'bloqueoNuevo' as const },
    { inicio: 16 * 60, fin: 18 * 60, tipo: 'horario' as const },
  ];

  it('es decorativa (oculta al lector de pantalla) y usa los tokens exactos en claro y oscuro', async () => {
    await render(
      <ForzarModo modo="claro">
        <FranjaDia
          tramos={tramos}
          inicio={9 * 60}
          fin={20 * 60}
          alto={10}
          ahora={14 * 60}
          testID="franja"
        />
      </ForzarModo>,
    );

    // Al ser decorativa, no aparece en consultas accesibles normales; solo con includeHiddenElements.
    expect(screen.queryByTestId('franja')).toBeNull();
    const raiz = screen.getByTestId('franja', { includeHiddenElements: true });
    expect(raiz.props.accessible).toBe(false);
    expect(raiz.props.accessibilityElementsHidden).toBe(true);
    expect(raiz.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(StyleSheet.flatten(raiz.props.style).height).toBe(10);

    expect(
      StyleSheet.flatten(
        screen.getByTestId('franja-tramo-cita-0', { includeHiddenElements: true }).props.style,
      ).backgroundColor,
    ).toBe(colores.claro.colorAcentoTexto);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('franja-tramo-citaPasada-1', { includeHiddenElements: true }).props
          .style,
      ).backgroundColor,
    ).toBe(conAlfa(colores.claro.colorTextoSecundario, 0.53));
    expect(
      StyleSheet.flatten(
        screen.getByTestId('franja-tramo-noDisponible-2', { includeHiddenElements: true }).props
          .style,
      ).backgroundColor,
    ).toBe(conAlfa(colores.claro.colorTextoSecundario, 0.33));
    expect(
      StyleSheet.flatten(
        screen.getByTestId('franja-tramo-bloqueoNuevo-3', { includeHiddenElements: true }).props
          .style,
      ).backgroundColor,
    ).toBe(colores.claro.colorPrimario);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('franja-tramo-horario-4', { includeHiddenElements: true }).props.style,
      ).backgroundColor,
    ).toBe(colores.claro.colorTinta);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('franja-ahora', { includeHiddenElements: true }).props.style,
      ).backgroundColor,
    ).toBe(colores.claro.colorPrimario);

    await render(
      <ForzarModo modo="oscuro">
        <FranjaDia tramos={tramos} inicio={9 * 60} fin={20 * 60} alto={16} testID="franja-osc" />
      </ForzarModo>,
    );

    expect(
      StyleSheet.flatten(
        screen.getByTestId('franja-osc', { includeHiddenElements: true }).props.style,
      ).height,
    ).toBe(16);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('franja-osc-tramo-noDisponible-2', { includeHiddenElements: true }).props
          .style,
      ).backgroundColor,
    ).toBe(conAlfa(colores.oscuro.colorTextoSecundario, 0.4));
    expect(
      StyleSheet.flatten(
        screen.getByTestId('franja-osc-tramo-citaPasada-1', { includeHiddenElements: true }).props
          .style,
      ).backgroundColor,
    ).toBe(conAlfa(colores.oscuro.colorTextoSecundario, 0.7));
    expect(screen.queryByTestId('franja-osc-ahora', { includeHiddenElements: true })).toBeNull();
  });
});
