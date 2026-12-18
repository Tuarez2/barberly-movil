// T10.73: lógica pura del escaneo guiado (D-103, IA-02, RN-27) con lecturas simuladas.
import {
  ajustarUmbral,
  CONFIG_ESCANEO,
  type Diagnostico,
  estadoInicial,
  evaluarEscaneo,
  type EstadoEscaneo,
  hayLuz,
  ladoDeGiro,
  leerUmbral,
  type LecturaEscaneo,
  lecturaDeRostro,
  rangoGiro,
  reiniciarPose,
  restaurarUmbrales,
  SIGNO_YAW_IZQUIERDA,
} from '@/asesor/escaneo/logica';

const BUENA: LecturaEscaneo = {
  rostros: 1,
  yaw: 0,
  centroX: 0.5,
  centroY: 0.5,
  tamano: 0.5,
  brillo: 120,
  luzRespaldo: null,
};

beforeEach(() => restaurarUmbrales());

function con(cambios: Partial<LecturaEscaneo>): LecturaEscaneo {
  return { ...BUENA, ...cambios };
}

// Recorre lecturas cada `paso` ms desde t=0 y devuelve el último diagnóstico y estado.
function correr(
  inicial: EstadoEscaneo,
  lectura: LecturaEscaneo | ((tiempo: number) => LecturaEscaneo),
  hasta: number,
  paso = 100,
): { estado: EstadoEscaneo; diagnostico: Diagnostico; disparoEn: number | null } {
  let estado = inicial;
  let diagnostico: Diagnostico = {
    indicacion: 'sinRostro',
    disparar: false,
    ofrecerManual: false,
    progreso: 0,
    ladoGiro: null,
  };
  let disparoEn: number | null = null;
  for (let tiempo = inicial.desde; tiempo <= inicial.desde + hasta; tiempo += paso) {
    const actual = typeof lectura === 'function' ? lectura(tiempo - inicial.desde) : lectura;
    const salida = evaluarEscaneo(estado, actual, tiempo);
    estado = salida.estado;
    diagnostico = salida.diagnostico;
    if (diagnostico.disparar && disparoEn === null) disparoEn = tiempo - inicial.desde;
  }
  return { estado, diagnostico, disparoEn };
}

describe('T10.73: captura automática (D-103)', () => {
  it('de frente: dispara solo tras mantener todo en su sitio el tiempo pedido', () => {
    const { diagnostico, disparoEn } = correr(estadoInicial('frente', 0), BUENA, 3000);
    expect(disparoEn).toBe(CONFIG_ESCANEO.estableMs);
    expect(diagnostico.indicacion).toBe('listo');
  });

  it('antes de cumplir el tiempo pide quedarse quieto y avanza el anillo', () => {
    const { diagnostico } = correr(estadoInicial('frente', 0), BUENA, 500);
    expect(diagnostico).toMatchObject({ indicacion: 'quieto', disparar: false });
    expect(diagnostico.progreso).toBeGreaterThan(0);
    expect(diagnostico.progreso).toBeLessThan(1);
  });

  it('no vuelve a disparar una vez tomada la foto, hasta reiniciar la pose', () => {
    const primera = correr(estadoInicial('frente', 0), BUENA, 1500);
    const otra = evaluarEscaneo(primera.estado, BUENA, 5000);
    expect(otra.diagnostico.disparar).toBe(false);
    const reiniciado = reiniciarPose(primera.estado, 'perfil', 6000);
    expect(reiniciado).toMatchObject({ pose: 'perfil', disparado: false, cumpleDesde: null });
  });

  it('poca luz: aunque el rostro esté perfecto muestra «sinLuz» y nunca dispara', () => {
    const { diagnostico, disparoEn } = correr(
      estadoInicial('frente', 0),
      con({ brillo: CONFIG_ESCANEO.brilloMinimo - 1 }),
      5000,
    );
    expect(diagnostico.indicacion).toBe('sinLuz');
    expect(disparoEn).toBeNull();
  });

  it('el brillo justo en el umbral cuenta como luz suficiente', () => {
    expect(hayLuz({ brillo: CONFIG_ESCANEO.brilloMinimo, luzRespaldo: null })).toBe(true);
  });

  it('sin brillo medido solo vale un respaldo de ISO y exposición que diga que hay luz', () => {
    expect(hayLuz({ brillo: null, luzRespaldo: 'suficiente' })).toBe(true);
    expect(hayLuz({ brillo: null, luzRespaldo: 'baja' })).toBe(false);
    expect(hayLuz({ brillo: null, luzRespaldo: null })).toBe(false);
    const { diagnostico, disparoEn } = correr(
      estadoInicial('frente', 0),
      con({ brillo: null, luzRespaldo: null }),
      3000,
    );
    expect(diagnostico.indicacion).toBe('sinLuz');
    expect(disparoEn).toBeNull();
  });

  it.each([
    [
      'sin rostro',
      con({ rostros: 0, yaw: null, centroX: null, centroY: null, tamano: null }),
      'sinRostro',
    ],
    ['varios rostros', con({ rostros: 2 }), 'variosRostros'],
    ['rostro a un lado', con({ centroX: 0.9 }), 'centrar'],
    ['rostro muy arriba', con({ centroY: 0.1 }), 'centrar'],
    ['muy lejos', con({ tamano: 0.1 }), 'acercar'],
    ['muy cerca', con({ tamano: 0.95 }), 'alejar'],
    ['rostro sin yaw', con({ yaw: null }), 'sinRostro'],
  ] as const)('%s: indica «%s» y no dispara', (_nombre, lectura, esperada) => {
    const { diagnostico, disparoEn } = correr(estadoInicial('frente', 0), lectura, 3000);
    expect(diagnostico.indicacion).toBe(esperada);
    expect(disparoEn).toBeNull();
  });

  it('de frente: acepta un giro menor de 10° hacia cualquier lado y rechaza 10° o más', () => {
    for (const yaw of [0, 7, -7, 9.9, -9.9]) {
      expect(correr(estadoInicial('frente', 0), con({ yaw }), 2000).disparoEn).not.toBeNull();
    }
    for (const yaw of [10, -10, 20, -35]) {
      const fuera = correr(estadoInicial('frente', 0), con({ yaw }), 2000);
      expect(fuera.diagnostico.indicacion).toBe('mirarFrente');
      expect(fuera.disparoEn).toBeNull();
    }
  });

  it('perfil: los valores iniciales son 20° sin tope y estabilidad de 0,6 s', () => {
    expect(rangoGiro('perfil')).toEqual({ minimo: 20, maximo: null });
    expect(rangoGiro('frente')).toEqual({ minimo: 0, maximo: 10 });
    expect(CONFIG_ESCANEO.estableMs).toBe(600);
    expect(CONFIG_ESCANEO.saltoMaximoYaw).toBe(4);
  });

  it('perfil: acepta 20° o más hacia cualquiera de los dos lados, sin tope (25°, 60°, 85°)', () => {
    for (const yaw of [20, 25, 30, 40, 60, 85, -20, -25, -60, -85]) {
      const listo = correr(estadoInicial('perfil', 0), con({ yaw }), 2000);
      expect(listo.disparoEn).toBe(CONFIG_ESCANEO.estableMs);
    }
  });

  it('perfil: sin giro suficiente pide girar a un lado y un poco más', () => {
    // Sin girar (menos de 8°): «a un lado»; ya girando pero sin llegar a 20°: «un poco más».
    for (const yaw of [0, 5, -7]) {
      const sinGirar = correr(estadoInicial('perfil', 0), con({ yaw }), 2000);
      expect(sinGirar.diagnostico.indicacion).toBe('girarLado');
      expect(sinGirar.disparoEn).toBeNull();
    }
    for (const yaw of [10, 19.9, -19.9]) {
      const poco = correr(estadoInicial('perfil', 0), con({ yaw }), 2000);
      expect(poco.diagnostico.indicacion).toBe('giraMas');
      expect(poco.disparoEn).toBeNull();
    }
  });

  it('perfil: un cliente que gira primero a un lado y luego al otro también dispara', () => {
    const lectura = (tiempo: number) => con({ yaw: tiempo < 500 ? 30 : -30 });
    const { disparoEn } = correr(estadoInicial('perfil', 0), lectura, 4000);
    // El salto de 60° reinicia la estabilidad (t=500); el conteo empieza en t=600 y se cumple 0,6 s después.
    expect(disparoEn).toBe(600 + CONFIG_ESCANEO.estableMs);
  });

  it('indica hacia qué lado gira (para la flecha) con la frontal y al revés con la trasera', () => {
    const frontal = correr(estadoInicial('perfil', 0), con({ yaw: 15 }), 200);
    const trasera = correr(estadoInicial('perfil', 0, true), con({ yaw: 15 }), 200);
    expect(frontal.diagnostico.ladoGiro).toBe(ladoDeGiro(15, false));
    expect(trasera.diagnostico.ladoGiro).toBe(ladoDeGiro(15, true));
    expect(frontal.diagnostico.ladoGiro).not.toBe(trasera.diagnostico.ladoGiro);
    // Con el signo calibrado en +1, un yaw positivo con la frontal es girar a la izquierda.
    expect(ladoDeGiro(15 * SIGNO_YAW_IZQUIERDA, false)).toBe('izquierda');
    expect(ladoDeGiro(-15 * SIGNO_YAW_IZQUIERDA, false)).toBe('derecha');
    // Casi sin giro todavía no se sabe el lado.
    expect(ladoDeGiro(2, false)).toBeNull();
    // El frente nunca marca lado.
    expect(
      correr(estadoInicial('frente', 0), con({ yaw: 15 }), 200).diagnostico.ladoGiro,
    ).toBeNull();
  });

  it('el signo del yaw es una constante que se calibra en el teléfono', () => {
    expect(Math.abs(SIGNO_YAW_IZQUIERDA)).toBe(1);
  });

  it('un movimiento brusco reinicia la estabilidad', () => {
    const lectura = (tiempo: number) => con({ yaw: tiempo === 300 ? 6 : 0 });
    const { disparoEn } = correr(estadoInicial('frente', 0), lectura, 3000);
    // El salto de 6° en t=300 reinicia el conteo: dispara más tarde que sin salto.
    expect(disparoEn).toBeGreaterThan(CONFIG_ESCANEO.estableMs);
  });

  it('perder las condiciones a mitad del conteo lo reinicia', () => {
    const lectura = (tiempo: number) => con(tiempo >= 500 && tiempo < 700 ? { brillo: 10 } : {});
    const { disparoEn } = correr(estadoInicial('frente', 0), lectura, 4000);
    expect(disparoEn).toBe(700 + CONFIG_ESCANEO.estableMs);
  });
});

describe('T10.73: plan B manual a los 20 s (D-103)', () => {
  it('no ofrece el modo manual antes de 20 s ni lo ofrece al disparar', () => {
    const { diagnostico } = correr(
      estadoInicial('frente', 0),
      con({ rostros: 0, yaw: null, centroX: null, centroY: null, tamano: null }),
      CONFIG_ESCANEO.esperaManualMs - 100,
    );
    expect(diagnostico.ofrecerManual).toBe(false);
    const disparada = correr(estadoInicial('frente', 0), BUENA, 2000);
    expect(disparada.diagnostico.ofrecerManual).toBe(false);
  });

  it('a los 20 s sin captura ofrece «Tomar las fotos manualmente», también sin luz', () => {
    const { diagnostico } = correr(
      estadoInicial('frente', 0),
      con({ brillo: 0 }),
      CONFIG_ESCANEO.esperaManualMs,
    );
    expect(diagnostico).toMatchObject({ indicacion: 'sinLuz', ofrecerManual: true });
  });

  it('cada pose cuenta sus propios 20 s', () => {
    const primera = correr(estadoInicial('frente', 0), BUENA, 1500);
    const perfil = reiniciarPose(primera.estado, 'perfil', 30_000);
    expect(perfil.trasera).toBe(false);
    const { diagnostico } = correr(perfil, con({ yaw: 0 }), 5000);
    expect(diagnostico.ofrecerManual).toBe(false);
  });
});

describe('T10.73: lectura del detector', () => {
  it('pasa la caja en píxeles a fracciones del cuadro', () => {
    expect(
      lecturaDeRostro(
        { x: 300, y: 400, width: 200, height: 400 },
        { ancho: 800, alto: 1000, orientacion: 'up', espejo: false },
      ),
    ).toEqual({
      centroX: expect.closeTo(0.5, 5),
      centroY: expect.closeTo(0.6, 5),
      tamano: expect.closeTo(0.4, 5),
    });
  });
});

describe('T10.79: umbrales ajustables en desarrollo', () => {
  it('ajustarUmbral cambia el umbral que usa la lógica y restaurar vuelve a los iniciales', () => {
    ajustarUmbral('frenteGiroMaximo', -5);
    expect(leerUmbral('frenteGiroMaximo')).toBe(5);
    expect(correr(estadoInicial('frente', 0), con({ yaw: 7 }), 2000).disparoEn).toBeNull();
    ajustarUmbral('perfilGiroMinimo', -10);
    expect(rangoGiro('perfil').minimo).toBe(10);
    expect(correr(estadoInicial('perfil', 0), con({ yaw: 12 }), 2000).disparoEn).not.toBeNull();
    ajustarUmbral('estableMs', 5);
    expect(CONFIG_ESCANEO.estableMs).toBe(1100);
    restaurarUmbrales();
    expect(leerUmbral('frenteGiroMaximo')).toBe(10);
    expect(rangoGiro('perfil').minimo).toBe(20);
    expect(CONFIG_ESCANEO.estableMs).toBe(600);
  });

  it('un umbral nunca baja de 0', () => {
    ajustarUmbral('saltoMaximoYaw', -100);
    expect(leerUmbral('saltoMaximoYaw')).toBe(0);
  });

  it('en producción no cambia nada', () => {
    const anterior = (globalThis as { __DEV__?: boolean }).__DEV__;
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    try {
      ajustarUmbral('frenteGiroMaximo', 5);
      expect(leerUmbral('frenteGiroMaximo')).toBe(10);
    } finally {
      (globalThis as { __DEV__?: boolean }).__DEV__ = anterior;
    }
  });
});

describe('T10.82: zona central, tamaño y mensajes concretos (D-103)', () => {
  it('un rostro bien encuadrado pero no concéntrico con la guía no pide centrar y dispara', () => {
    // Antes (±0,12 alrededor del centro exacto) esto pedía «Centra tu rostro en el óvalo».
    const { diagnostico, disparoEn } = correr(
      estadoInicial('frente', 0),
      con({ centroX: 0.65, centroY: 0.35 }),
      3000,
    );
    expect(diagnostico.indicacion).not.toBe('centrar');
    expect(disparoEn).not.toBeNull();
  });

  it('el centro vale hasta el borde de la zona central (65 %) y no más allá', () => {
    expect(CONFIG_ESCANEO.zonaCentral).toBe(0.65);
    const dentro = correr(estadoInicial('frente', 0), con({ centroX: 0.82 }), 1000);
    expect(dentro.diagnostico.indicacion).not.toBe('centrar');
    for (const lectura of [
      con({ centroX: 0.84 }),
      con({ centroX: 0.16 }),
      con({ centroY: 0.84 }),
    ]) {
      expect(correr(estadoInicial('frente', 0), lectura, 1000).diagnostico.indicacion).toBe(
        'centrar',
      );
    }
  });

  it('el tamaño vale entre 0,25 y 0,80 del alto de la vista', () => {
    expect(CONFIG_ESCANEO.tamanoMinimo).toBe(0.25);
    expect(CONFIG_ESCANEO.tamanoMaximo).toBe(0.8);
    const indicacion = (tamano: number) =>
      correr(estadoInicial('frente', 0), con({ tamano }), 1000).diagnostico.indicacion;
    expect(indicacion(0.24)).toBe('acercar');
    expect(indicacion(0.26)).not.toBe('acercar');
    expect(indicacion(0.79)).not.toBe('alejar');
    expect(indicacion(0.82)).toBe('alejar');
  });

  it('la zona central y el tamaño se ajustan en el panel de desarrollo', () => {
    ajustarUmbral('zonaCentral', -3);
    expect(leerUmbral('zonaCentral')).toBe(0.5);
    expect(
      correr(estadoInicial('frente', 0), con({ centroX: 0.8 }), 1000).diagnostico.indicacion,
    ).toBe('centrar');
    ajustarUmbral('tamanoMinimo', 2);
    expect(leerUmbral('tamanoMinimo')).toBe(0.35);
    expect(
      correr(estadoInicial('frente', 0), con({ tamano: 0.3 }), 1000).diagnostico.indicacion,
    ).toBe('acercar');
    restaurarUmbrales();
    expect(leerUmbral('zonaCentral')).toBe(0.65);
  });

  it('un solo mensaje a la vez, por prioridad: luz, rostro, tamaño, centrado y giro', () => {
    const indicacion = (lectura: LecturaEscaneo) =>
      correr(estadoInicial('frente', 0), lectura, 1000).diagnostico.indicacion;
    expect(indicacion(con({ brillo: 10, tamano: 0.1, centroX: 0.95 }))).toBe('sinLuz');
    expect(indicacion(con({ tamano: 0.1, centroX: 0.95, yaw: 30 }))).toBe('acercar');
    expect(indicacion(con({ centroX: 0.95, yaw: 30 }))).toBe('centrar');
    expect(indicacion(con({ yaw: 30 }))).toBe('mirarFrente');
  });

  it('de perfil, con el giro empezado pero corto, dice «Gira un poco más»', () => {
    const indicacion = (yaw: number) =>
      correr(estadoInicial('perfil', 0), con({ yaw }), 1000).diagnostico.indicacion;
    expect(indicacion(3)).toBe('girarLado');
    expect(indicacion(12)).toBe('giraMas');
    expect(indicacion(-12)).toBe('giraMas');
    expect(indicacion(25)).not.toBe('giraMas');
  });

  it('el lado del giro se conoce con más de 8° y la silueta/flecha se orienta a ese lado', () => {
    expect(ladoDeGiro(6 * SIGNO_YAW_IZQUIERDA, false)).toBeNull();
    expect(ladoDeGiro(9 * SIGNO_YAW_IZQUIERDA, false)).toBe('izquierda');
    expect(ladoDeGiro(-9 * SIGNO_YAW_IZQUIERDA, false)).toBe('derecha');
    expect(ladoDeGiro(9 * SIGNO_YAW_IZQUIERDA, true)).toBe('derecha');
  });
});

describe('T10.83: perfil sin tope superior y lado de la nariz (D-103)', () => {
  it('«Gira un poco menos» solo sale si la cara se pierde justo tras un giro grande', () => {
    const SIN_CARA = con({ rostros: 0, yaw: null, centroX: null, centroY: null, tamano: null });
    let estado = estadoInicial('perfil', 0);
    // Con la cara a 70° no pide girar menos: sigue contando.
    const girando = evaluarEscaneo(estado, con({ yaw: 70 }), 100);
    expect(girando.diagnostico.indicacion).not.toBe('giraMenos');
    estado = girando.estado;
    // Pierde la cara al instante: giró demasiado.
    const perdida = evaluarEscaneo(estado, SIN_CARA, 200);
    expect(perdida.diagnostico.indicacion).toBe('giraMenos');
    // Pasado un rato sin cara, ya no se atribuye al giro.
    expect(evaluarEscaneo(perdida.estado, SIN_CARA, 5000).diagnostico.indicacion).toBe('sinRostro');
  });

  it('sin haber girado, perder la cara es «sin rostro», no «gira menos»', () => {
    const SIN_CARA = con({ rostros: 0, yaw: null, centroX: null, centroY: null, tamano: null });
    const primero = evaluarEscaneo(estadoInicial('perfil', 0), con({ yaw: 3 }), 100);
    expect(evaluarEscaneo(primero.estado, SIN_CARA, 200).diagnostico.indicacion).toBe('sinRostro');
    const frente = evaluarEscaneo(estadoInicial('frente', 0), con({ yaw: 60 }), 100);
    expect(evaluarEscaneo(frente.estado, SIN_CARA, 200).diagnostico.indicacion).toBe('sinRostro');
  });

  it('el lado sigue a la nariz, en frontal y trasera, aunque el signo del yaw diga otra cosa', () => {
    // Nariz a la izquierda de la pantalla (desvío negativo).
    expect(ladoDeGiro(30, false, -0.2)).toBe('izquierda');
    expect(ladoDeGiro(-30, false, -0.2)).toBe('izquierda');
    expect(ladoDeGiro(30, true, -0.2)).toBe('izquierda');
    expect(ladoDeGiro(-30, true, -0.2)).toBe('izquierda');
    // Nariz a la derecha.
    expect(ladoDeGiro(30, false, 0.2)).toBe('derecha');
    expect(ladoDeGiro(30, true, 0.2)).toBe('derecha');
    // Sin nariz, o con la nariz casi centrada, decide el yaw (signo contrario con la trasera).
    expect(ladoDeGiro(30 * SIGNO_YAW_IZQUIERDA, false, null)).toBe('izquierda');
    expect(ladoDeGiro(30 * SIGNO_YAW_IZQUIERDA, true, null)).toBe('derecha');
    expect(ladoDeGiro(30 * SIGNO_YAW_IZQUIERDA, false, 0.01)).toBe('izquierda');
    // Con poco giro todavía no hay lado.
    expect(ladoDeGiro(4, false, -0.3)).toBeNull();
  });

  it('el diagnóstico lleva el lado de la nariz', () => {
    const { diagnostico } = correr(
      estadoInicial('perfil', 0),
      con({ yaw: 25, narizDesvio: 0.18 }),
      300,
    );
    expect(diagnostico.ladoGiro).toBe('derecha');
  });
});
