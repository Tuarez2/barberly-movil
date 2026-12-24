// T10.73: lógica pura del escaneo guiado (D-103, IA-02, RN-27) con lecturas simuladas.
import {
  ajustarUmbral,
  CONFIG_ESCANEO,
  type Diagnostico,
  estadoInicial,
  evaluarEscaneo,
  type EstadoEscaneo,
  hayLuz,
  inclinacionNormalizada,
  invertirSiluetaSelfie,
  ladoDeGiro,
  leerUmbral,
  type LecturaEscaneo,
  lecturaDeRostro,
  rangoGiro,
  reiniciarPose,
  restaurarUmbrales,
  SIGNO_YAW_IZQUIERDA,
} from '@/asesor/escaneo/logica';
import { CONTORNO_PERFIL } from '@/asesor/silueta-pose';
import {
  CAJA_SILUETA,
  fallaDeEncuadre,
  franjaCentroX,
  margenLateralFoto,
  OVALO_FRENTE,
  rostroIdeal,
} from '@/asesor/escaneo/geometria';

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
    ofrecerRevisar: false,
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

  it('los valores iniciales: de lado 35° sin tope con la trasera y 25° a 60° en selfie', () => {
    expect(rangoGiro('perfil', true)).toEqual({ minimo: 35, maximo: null });
    expect(rangoGiro('perfil')).toEqual({ minimo: 25, maximo: 60 });
    expect(rangoGiro('frente')).toEqual({ minimo: 0, maximo: 10 });
    expect(CONFIG_ESCANEO.estableMs).toBe(600);
    expect(CONFIG_ESCANEO.saltoMaximoYaw).toBe(4);
  });

  it('de lado: acepta 35° o más hacia cualquiera de los dos lados, sin tope (50°, 70°, 85°)', () => {
    for (const yaw of [35, 50, 70, 85, -35, -50, -85]) {
      const listo = correr(estadoInicial('perfil', 0, true), con({ yaw }), 2000);
      expect(listo.disparoEn).not.toBeNull();
    }
  });

  it('de lado: 34° no basta y 35° sí, hacia los dos lados', () => {
    for (const yaw of [34, -34]) {
      const corto = correr(estadoInicial('perfil', 0, true), con({ yaw }), 2000);
      expect(corto.diagnostico.indicacion).toBe('giraMas');
      expect(corto.disparoEn).toBeNull();
    }
    for (const yaw of [35, -35]) {
      expect(correr(estadoInicial('perfil', 0, true), con({ yaw }), 2000).disparoEn).not.toBeNull();
    }
  });

  it('de lado: sin giro suficiente pide girar a un lado y después un poco más', () => {
    // Sin girar (menos de 8°): «a un lado»; ya girando pero sin llegar a 35°: «un poco más».
    for (const yaw of [0, 5, -7]) {
      const sinGirar = correr(estadoInicial('perfil', 0, true), con({ yaw }), 2000);
      expect(sinGirar.diagnostico.indicacion).toBe('girarLado');
      expect(sinGirar.disparoEn).toBeNull();
    }
    for (const yaw of [10, 20, -30]) {
      const poco = correr(estadoInicial('perfil', 0, true), con({ yaw }), 2000);
      expect(poco.diagnostico.indicacion).toBe('giraMas');
      expect(poco.disparoEn).toBeNull();
    }
  });

  it('perfil: un cliente que gira primero a un lado y luego al otro también dispara', () => {
    const lectura = (tiempo: number) => con({ yaw: tiempo < 500 ? 45 : -45 });
    const { disparoEn } = correr(estadoInicial('perfil', 0, true), lectura, 4000);
    // El salto de 90° reinicia la estabilidad (t=500); el conteo empieza en t=600 y se cumple 0,6 s después.
    expect(disparoEn).toBe(600 + CONFIG_ESCANEO.estableMs);
  });

  it('indica hacia qué lado gira (para la silueta) con la frontal y al revés con la trasera', () => {
    const frontal = correr(estadoInicial('perfil', 0), con({ yaw: 15 }), 200);
    const trasera = correr(estadoInicial('perfil', 0, true), con({ yaw: 15 }), 200);
    // La silueta sigue el lado en las dos cámaras (D-136).
    expect(frontal.diagnostico.ladoGiro).toBe(ladoDeGiro(15, false));
    expect(trasera.diagnostico.ladoGiro).toBe(ladoDeGiro(15, true));
    expect(ladoDeGiro(15, false)).not.toBe(ladoDeGiro(15, true));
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

describe('D-127: «Revisar mis fotos» a los 10 s', () => {
  it('el plazo es de 10 s', () => {
    expect(CONFIG_ESCANEO.esperaRevisarMs).toBe(10_000);
  });

  it('no lo ofrece antes de 10 s ni al disparar', () => {
    const { diagnostico } = correr(
      estadoInicial('perfil', 0),
      con({ rostros: 0, yaw: null, centroX: null, centroY: null, tamano: null }),
      CONFIG_ESCANEO.esperaRevisarMs - 100,
    );
    expect(diagnostico.ofrecerRevisar).toBe(false);
    const disparada = correr(estadoInicial('frente', 0), BUENA, 2000);
    expect(disparada.diagnostico.ofrecerRevisar).toBe(false);
  });

  it('a los 10 s sin captura lo ofrece, también sin luz', () => {
    const { diagnostico } = correr(
      estadoInicial('perfil', 0),
      con({ brillo: 0 }),
      CONFIG_ESCANEO.esperaRevisarMs,
    );
    expect(diagnostico).toMatchObject({ indicacion: 'sinLuz', ofrecerRevisar: true });
  });

  it('cada pose cuenta sus propios 10 s', () => {
    const primera = correr(estadoInicial('frente', 0), BUENA, 1500);
    const perfil = reiniciarPose(primera.estado, 'perfil', 30_000);
    expect(perfil.trasera).toBe(false);
    const { diagnostico } = correr(perfil, con({ yaw: 0 }), 5000);
    expect(diagnostico.ofrecerRevisar).toBe(false);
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
    ajustarUmbral('perfilGiroMinimo', -25);
    expect(rangoGiro('perfil', true).minimo).toBe(10);
    expect(
      correr(estadoInicial('perfil', 0, true), con({ yaw: 12 }), 2000).disparoEn,
    ).not.toBeNull();
    ajustarUmbral('estableMs', 5);
    expect(CONFIG_ESCANEO.estableMs).toBe(1100);
    restaurarUmbrales();
    expect(leerUmbral('frenteGiroMaximo')).toBe(10);
    expect(rangoGiro('perfil', true).minimo).toBe(35);
    expect(CONFIG_ESCANEO.estableMs).toBe(600);
  });

  it('los umbrales de selfie se ajustan aparte y no tocan los de la trasera ni los de frente', () => {
    ajustarUmbral('selfieGiroMinimo', -5);
    ajustarUmbral('selfieGiroMaximo', -10);
    ajustarUmbral('selfieNuca', 1);
    ajustarUmbral('selfieAlto', -1);
    ajustarUmbral('selfieEstableMs', 2);
    expect(leerUmbral('selfieGiroMinimo')).toBe(20);
    expect(leerUmbral('selfieGiroMaximo')).toBe(50);
    expect(leerUmbral('selfieNuca')).toBe(0.06);
    expect(leerUmbral('selfieAlto')).toBe(0.15);
    expect(leerUmbral('selfieEstableMs')).toBe(600);
    expect(rangoGiro('perfil')).toEqual({ minimo: 20, maximo: 50 });
    expect(rangoGiro('perfil', true)).toEqual({ minimo: 35, maximo: null });
    expect(CONFIG_ESCANEO).toMatchObject({
      perfil: { giroMinimo: 35 },
      zonaCentral: 0.3,
      zonaCentralLado: 0.4,
      espacioNuca: 0.08,
      estableMs: 600,
    });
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

// Encaje en la guía (D-127). El rostro ideal mide 0,68 / 1,35 ≈ 0,50 del alto y está en y ≈ 0,56.
const IDEAL = rostroIdeal(0.35);
const DE_FRENTE: LecturaEscaneo = { ...BUENA, centroY: IDEAL.cy, tamano: IDEAL.alto };
// Un recuadro cuadrado en la imagen ocupa a lo ancho de la vista (0,7) su alto entre 0,7.
const cuadrado = (alto: number) => alto / 0.7;

// `perfil` es la foto de lado en selfie; `trasera`, la de lado con la cámara trasera.
function indicacion(lectura: LecturaEscaneo, pose: 'frente' | 'perfil' | 'trasera' = 'frente') {
  const inicial = pose === 'trasera' ? estadoInicial('perfil', 0, true) : estadoInicial(pose, 0);
  return correr(inicial, lectura, 1000).diagnostico.indicacion;
}

describe('D-127: la cara que encaja en el óvalo se acepta', () => {
  it('los valores iniciales del encaje', () => {
    expect(CONFIG_ESCANEO).toMatchObject({
      zonaCentral: 0.3,
      zonaCentralLado: 0.4,
      tamanoMinimo: 0.35,
      tamanoMaximo: 0.6,
      margenCabello: 0.35,
      toleranciaCostado: 0.1,
      espacioNuca: 0.08,
      inclinacionMaxima: 12,
      selfieGiroMinimo: 25,
      selfieGiroMaximo: 60,
      selfieNuca: 0.04,
      selfieAlto: 0.2,
      selfieEstableMs: 400,
    });
  });

  it('el rostro ideal, con su cabello, llena el óvalo', () => {
    const arriba = IDEAL.cy - IDEAL.alto / 2 - 0.35 * IDEAL.alto;
    expect(arriba).toBeCloseTo(OVALO_FRENTE.cy - OVALO_FRENTE.alto / 2, 5);
    expect(IDEAL.cy + IDEAL.alto / 2).toBeCloseTo(OVALO_FRENTE.cy + OVALO_FRENTE.alto / 2, 5);
  });

  it.each(
    [0.85, 1, 1.15].flatMap((escala) =>
      [-0.06, 0, 0.06].flatMap((dx) => [-0.06, 0, 0.06].map((dy) => [escala, dx, dy] as const)),
    ),
  )('encaja: escala %s, corrida %s a lo ancho y %s a lo alto', (escala, dx, dy) => {
    const tamano = IDEAL.alto * escala;
    const lectura = con({
      centroX: 0.5 + dx,
      centroY: IDEAL.cy + dy,
      tamano,
      anchoCara: cuadrado(tamano),
    });
    expect(correr(estadoInicial('frente', 0), lectura, 2000).disparoEn).not.toBeNull();
  });

  it.each([
    ['corrida a la derecha', { centroX: 0.7 }, 'centrar'],
    ['apenas fuera por la derecha', { centroX: 0.66 }, 'centrar'],
    ['corrida a la izquierda', { centroX: 0.3 }, 'centrar'],
    ['muy abajo', { centroY: 0.75 }, 'centrar'],
    ['muy arriba', { centroY: 0.35 }, 'centrar'],
    ['pequeña', { tamano: 0.3 }, 'acercar'],
    ['grande', { tamano: 0.7 }, 'alejar'],
  ] as const)('visiblemente fuera del óvalo (%s) no se acepta', (_nombre, cambios, esperada) => {
    const lectura = { ...DE_FRENTE, ...cambios };
    expect(indicacion(lectura)).toBe(esperada);
    expect(correr(estadoInicial('frente', 0), lectura, 3000).disparoEn).toBeNull();
  });

  it('cabello cortado: centrada pero sin sitio arriba, pide alejarse por el cabello', () => {
    expect(indicacion(con({ centroY: 0.42, tamano: 0.5 }))).toBe('cabello');
    expect(indicacion(con({ centroY: 0.44, tamano: 0.5 }))).not.toBe('cabello');
  });

  it('el mentón debe caber: si en el sitio ideal cabría, es la posición; si no, la distancia', () => {
    const reglas = CONFIG_ESCANEO;
    expect(
      fallaDeEncuadre({ cx: 0.5, cy: 0.705, alto: 0.6, ancho: null }, 'frente', null, reglas),
    ).toBe('centrar');
    expect(
      fallaDeEncuadre({ cx: 0.5, cy: 0.55, alto: 1.1, ancho: null }, 'frente', null, {
        ...reglas,
        margenCabello: 0,
      }),
    ).toBe('alejar');
  });

  it('de costado: una cara más ancha que la foto pide alejarse; una corrida, centrar', () => {
    const rostro = { cx: 0.5, cy: IDEAL.cy, alto: IDEAL.alto };
    expect(fallaDeEncuadre({ ...rostro, ancho: 1.1 }, 'frente', null, CONFIG_ESCANEO)).toBe(
      'alejar',
    );
    expect(
      fallaDeEncuadre({ ...rostro, cx: 0.63, ancho: 0.72 }, 'frente', null, CONFIG_ESCANEO),
    ).toBe('centrar');
  });

  it('el margen lateral de la foto: 10 % como mínimo y más si la foto es mucho más estrecha', () => {
    expect(margenLateralFoto()).toBeCloseTo(0.1, 5);
    expect(margenLateralFoto(0.5, 0.7)).toBeCloseTo((1 - 0.5 / 0.7) / 2, 5);
    expect(margenLateralFoto(0.75, 0.7)).toBeCloseTo(0.1, 5);
    expect(margenLateralFoto(0, 0.7)).toBeCloseTo(0.1, 5);
  });

  it('la zona, el tamaño y el margen del cabello se ajustan en el panel de desarrollo', () => {
    ajustarUmbral('zonaCentral', -2);
    expect(leerUmbral('zonaCentral')).toBe(0.2);
    expect(indicacion({ ...DE_FRENTE, centroX: 0.62 })).toBe('centrar');
    ajustarUmbral('tamanoMinimo', 2);
    expect(leerUmbral('tamanoMinimo')).toBe(0.45);
    expect(indicacion({ ...DE_FRENTE, tamano: 0.4 })).toBe('acercar');
    ajustarUmbral('zonaCentralLado', 1);
    expect(leerUmbral('zonaCentralLado')).toBe(0.45);
    ajustarUmbral('margenCabello', 1);
    expect(leerUmbral('margenCabello')).toBe(0.4);
    restaurarUmbrales();
    expect(leerUmbral('zonaCentral')).toBe(0.3);
  });
});

describe('D-127: la silueta dibujada cabe donde dicen las reglas', () => {
  // Los puntos del trazo (incluidos los de control, que lo envuelven) hasta el cuello.
  const puntos = [...CONTORNO_PERFIL.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map(
    ([, x, y]) => ({ x: Number(x) / 70, y: Number(y) / 100 }),
  );

  it('la cabeza de lado queda dentro de su caja y de la franja que sale en la foto', () => {
    const izquierda = Math.min(...puntos.map((p) => p.x));
    const derecha = Math.max(...puntos.map((p) => p.x));
    expect(izquierda).toBeGreaterThanOrEqual(CAJA_SILUETA.cx - CAJA_SILUETA.ancho / 2 - 0.01);
    expect(derecha).toBeLessThanOrEqual(CAJA_SILUETA.cx + CAJA_SILUETA.ancho / 2 + 0.03);
    // También reflejada.
    for (const x of [izquierda, derecha, 1 - izquierda, 1 - derecha]) {
      expect(x).toBeGreaterThan(margenLateralFoto());
      expect(x).toBeLessThan(1 - margenLateralFoto());
    }
  });
});

describe('D-127: de lado, el centro de la cara queda hacia la nariz', () => {
  // Nariz a la izquierda (desvío negativo) o a la derecha; tres lecturas fijan el lado.
  const mirando = (lado: 'izquierda' | 'derecha', cambios: Partial<LecturaEscaneo> = {}) =>
    con({
      yaw: 50,
      narizDesvio: lado === 'izquierda' ? -0.2 : 0.2,
      centroY: IDEAL.cy,
      tamano: IDEAL.alto,
      ...cambios,
    });

  it('mirando a la izquierda se espera en 0,42; a la derecha, en 0,58', () => {
    expect(franjaCentroX('perfil', 'izquierda', 0)).toEqual({ minimo: 0.42, maximo: 0.42 });
    const derecha = franjaCentroX('perfil', 'derecha', 0);
    expect(derecha.minimo).toBeCloseTo(0.58, 5);
    expect(indicacion(mirando('izquierda', { centroX: 0.24 }), 'trasera')).not.toBe('centrar');
    expect(indicacion(mirando('izquierda', { centroX: 0.66 }), 'trasera')).toBe('centrar');
    expect(indicacion(mirando('derecha', { centroX: 0.76 }), 'trasera')).not.toBe('centrar');
    expect(indicacion(mirando('derecha', { centroX: 0.34 }), 'trasera')).toBe('centrar');
  });

  it('una cara centrada a 35° se acepta; pegada al borde de atrás, sin sitio para la nuca, no', () => {
    for (const lado of ['izquierda', 'derecha'] as const) {
      const centrada = mirando(lado, { yaw: 35, centroX: 0.5, anchoCara: cuadrado(IDEAL.alto) });
      expect(correr(estadoInicial('perfil', 0, true), centrada, 2000).disparoEn).not.toBeNull();
      const pegada = mirando(lado, {
        centroX: lado === 'izquierda' ? 0.62 : 0.38,
        anchoCara: cuadrado(IDEAL.alto),
      });
      expect(indicacion(pegada, 'trasera')).toBe('centrar');
    }
  });

  it('sin saber aún el lado no pide centrar: primero pide girar', () => {
    for (const centroX of [0.25, 0.75]) {
      expect(indicacion(con({ yaw: 0, centroX }), 'trasera')).toBe('girarLado');
    }
  });

  it('la silueta no se voltea hasta tres lecturas seguidas hacia el otro lado', () => {
    let estado = correr(estadoInicial('perfil', 0, true), mirando('izquierda'), 300).estado;
    expect(estado.ladoGuia).toBe('izquierda');
    const otra = mirando('derecha');
    for (const [tiempo, esperado] of [
      [400, 'izquierda'],
      [500, 'izquierda'],
      [600, 'derecha'],
    ] as const) {
      const salida = evaluarEscaneo(estado, otra, tiempo);
      estado = salida.estado;
      expect(salida.diagnostico.ladoGiro).toBe(esperado);
    }
    // Una vacilación suelta no cuenta.
    const vacila = evaluarEscaneo(estado, mirando('izquierda'), 700);
    const vuelve = evaluarEscaneo(vacila.estado, mirando('derecha'), 800);
    expect(vuelve.estado).toMatchObject({ ladoGuia: 'derecha', lecturasCandidato: 0 });
  });
});

describe('D-127: la cabeza derecha, solo de frente', () => {
  it('más de 12° de inclinación, hacia cualquier lado, pide enderezarla', () => {
    for (const inclinacion of [13, -13, 40, 340]) {
      expect(indicacion({ ...DE_FRENTE, inclinacion })).toBe('enderezar');
    }
    for (const inclinacion of [0, 12, -12, 355]) {
      expect(indicacion({ ...DE_FRENTE, inclinacion })).not.toBe('enderezar');
    }
    expect(inclinacionNormalizada(350)).toBe(-10);
  });

  it('de lado la inclinación no se mira', () => {
    const lectura = con({ yaw: 50, inclinacion: 30 });
    expect(correr(estadoInicial('perfil', 0), lectura, 2000).disparoEn).not.toBeNull();
  });
});

describe('D-127: un solo mensaje a la vez', () => {
  it('por prioridad: luz, rostro, tamaño, centrado, cabello, giro e inclinación', () => {
    const todoMal = { centroX: 0.95, yaw: 30, inclinacion: 30 };
    expect(indicacion(con({ ...todoMal, brillo: 10, tamano: 0.1 }))).toBe('sinLuz');
    expect(indicacion(con({ ...todoMal, rostros: 2, tamano: 0.1 }))).toBe('variosRostros');
    expect(indicacion(con({ ...todoMal, tamano: 0.1 }))).toBe('acercar');
    expect(indicacion(con(todoMal))).toBe('centrar');
    expect(indicacion(con({ centroY: 0.42, yaw: 30 }))).toBe('cabello');
    expect(indicacion(con({ yaw: 30, inclinacion: 30 }))).toBe('mirarFrente');
    expect(indicacion(con({ inclinacion: 30 }))).toBe('enderezar');
  });

  it('el lado del giro se conoce con más de 8°', () => {
    expect(ladoDeGiro(6 * SIGNO_YAW_IZQUIERDA, false)).toBeNull();
    expect(ladoDeGiro(9 * SIGNO_YAW_IZQUIERDA, false)).toBe('izquierda');
    expect(ladoDeGiro(-9 * SIGNO_YAW_IZQUIERDA, false)).toBe('derecha');
    expect(ladoDeGiro(9 * SIGNO_YAW_IZQUIERDA, true)).toBe('derecha');
  });
});

describe('T10.83: perfil sin tope superior y lado de la nariz (D-103)', () => {
  it('«Gira un poco menos» solo sale si la cara se pierde justo tras un giro grande', () => {
    const SIN_CARA = con({ rostros: 0, yaw: null, centroX: null, centroY: null, tamano: null });
    let estado = estadoInicial('perfil', 0, true);
    // Con la trasera, con la cara a 70° no pide girar menos: sigue contando.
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
      estadoInicial('perfil', 0, true),
      con({ yaw: 45, narizDesvio: 0.18 }),
      300,
    );
    expect(diagnostico.ladoGiro).toBe('derecha');
  });
});

describe('D-136: en selfie la foto de lado es de medio lado, con la silueta', () => {
  const selfie = () => estadoInicial('perfil', 0);
  const trasera = () => estadoInicial('perfil', 0, true);
  const medioLado = (cambios: Partial<LecturaEscaneo> = {}) =>
    con({ ...DE_FRENTE, yaw: 25, anchoCara: cuadrado(IDEAL.alto), ...cambios });
  const dispara = (lectura: LecturaEscaneo, inicial = selfie()) =>
    correr(inicial, lectura, 2000).disparoEn !== null;
  // La nariz fija el lado: negativa mira a la izquierda de la pantalla.
  const NARIZ = { izquierda: -0.2, derecha: 0.2 } as const;
  const LADOS = ['izquierda', 'derecha'] as const;
  // Un centro dado mirando a la izquierda, reflejado al mirar a la derecha.
  const centro = (lado: 'izquierda' | 'derecha', x: number) => (lado === 'izquierda' ? x : 1 - x);

  it('24° no basta, 25° y 60° sí y 61° es de más, hacia los dos lados', () => {
    for (const signo of [1, -1]) {
      expect(indicacion(medioLado({ yaw: 24 * signo }), 'perfil')).toBe('giraMas');
      expect(dispara(medioLado({ yaw: 24 * signo }))).toBe(false);
      for (const yaw of [25, 45, 60]) expect(dispara(medioLado({ yaw: yaw * signo }))).toBe(true);
      for (const yaw of [61, 85]) {
        expect(indicacion(medioLado({ yaw: yaw * signo }), 'perfil')).toBe('giraMenos');
        expect(dispara(medioLado({ yaw: yaw * signo }))).toBe(false);
      }
    }
  });

  it('el giro de más se avisa antes que el encuadre, pero después de la luz y del rostro', () => {
    for (const cambios of [{ centroX: 0.05 }, { centroY: 0.2 }, { tamano: 0.3 }]) {
      expect(indicacion(medioLado({ yaw: 70, ...cambios }), 'perfil')).toBe('giraMenos');
    }
    expect(indicacion(medioLado({ yaw: 70, brillo: 10 }), 'perfil')).toBe('sinLuz');
    expect(indicacion(medioLado({ yaw: 70, rostros: 2 }), 'perfil')).toBe('variosRostros');
  });

  it('con la trasera siguen haciendo falta 35° y no hay máximo', () => {
    for (const signo of [1, -1]) {
      expect(dispara(medioLado({ yaw: 34 * signo }), trasera())).toBe(false);
      for (const yaw of [35, 61, 85]) {
        expect(dispara(medioLado({ yaw: yaw * signo }), trasera())).toBe(true);
      }
    }
  });

  it('sin girar pide girar un poco', () => {
    expect(indicacion(medioLado({ yaw: 0 }), 'perfil')).toBe('girarLado');
    expect(indicacion(medioLado({ yaw: 12 }), 'perfil')).toBe('giraMas');
  });

  it.each([25, 45, 60])(
    'una cara ideal a %s°, corrida hacia la nariz como en la silueta, dispara',
    (yaw) => {
      const corrido = 0.5 - 0.08 * Math.sin((yaw * Math.PI) / 180);
      for (const lado of LADOS) {
        const lectura = medioLado({
          yaw,
          narizDesvio: NARIZ[lado],
          centroX: centro(lado, corrido),
        });
        expect(dispara(lectura)).toBe(true);
      }
    },
  );

  // Con la cara a 0,60 la trasera solo admite de 0,443 a 0,477; la selfie, hasta 0,517.
  it.each(LADOS)('mirando a la %s deja menos sitio a la nuca que la trasera', (lado) => {
    const grande = (x: number) =>
      medioLado({
        yaw: 40,
        narizDesvio: NARIZ[lado],
        tamano: 0.6,
        anchoCara: cuadrado(0.6),
        centroX: centro(lado, x),
      });
    for (const x of [0.445, 0.515]) expect(dispara(grande(x))).toBe(true);
    for (const x of [0.44, 0.52]) expect(indicacion(grande(x), 'perfil')).toBe('centrar');
    expect(dispara(grande(0.475), trasera())).toBe(true);
    expect(indicacion(grande(0.48), 'trasera')).toBe('centrar');
  });

  it('a lo alto vale ±0,20 del ideal; la trasera sigue en ±0,15', () => {
    const chica = { yaw: 40, tamano: 0.4, anchoCara: cuadrado(0.4) };
    for (const dy of [-0.19, 0.19]) {
      expect(dispara(medioLado({ ...chica, centroY: IDEAL.cy + dy }))).toBe(true);
      expect(indicacion(medioLado({ ...chica, centroY: IDEAL.cy + dy }), 'trasera')).toBe(
        'centrar',
      );
    }
    for (const dy of [-0.21, 0.21]) {
      expect(indicacion(medioLado({ ...chica, centroY: IDEAL.cy + dy }), 'perfil')).toBe('centrar');
    }
    expect(dispara(medioLado({ ...chica, centroY: IDEAL.cy + 0.14 }), trasera())).toBe(true);
  });

  it('siguen las reglas de cabello, mentón, costados de la foto, tamaño y luz', () => {
    expect(indicacion(medioLado({ centroY: 0.42 }), 'perfil')).toBe('cabello');
    expect(indicacion(medioLado({ anchoCara: 1.1 }), 'perfil')).toBe('alejar');
    expect(indicacion(medioLado({ tamano: 0.3 }), 'perfil')).toBe('acercar');
    expect(indicacion(medioLado({ tamano: 0.7 }), 'perfil')).toBe('alejar');
    expect(indicacion(medioLado({ brillo: 10 }), 'perfil')).toBe('sinLuz');
    // Mentón fuera de la vista, con el centro todavía dentro de la zona.
    const sinMenton = { centroY: 0.73, tamano: 0.55, anchoCara: null };
    expect(indicacion(medioLado(sinMenton), 'perfil')).toBe('centrar');
    // La cara no puede salirse de la franja de la foto por el lado de la nariz.
    expect(indicacion(medioLado({ narizDesvio: -0.2, centroX: 0.37 }), 'perfil')).toBe('centrar');
  });

  it('la estabilidad es de 400 ms solo en selfie de lado', () => {
    expect(correr(selfie(), medioLado(), 2000).disparoEn).toBe(400);
    expect(correr(trasera(), medioLado({ yaw: 40 }), 2000).disparoEn).toBe(600);
    expect(correr(estadoInicial('frente', 0), DE_FRENTE, 2000).disparoEn).toBe(600);
    expect(correr(selfie(), medioLado(), 200).diagnostico.progreso).toBeCloseTo(0.5, 5);
  });

  it('la silueta mira hacia la nariz, con o sin ella en la lectura', () => {
    for (const lado of LADOS) {
      const conNariz = correr(selfie(), medioLado({ yaw: 30, narizDesvio: NARIZ[lado] }), 300);
      expect(conNariz.diagnostico.ladoGiro).toBe(lado);
    }
    const sinNariz = correr(selfie(), medioLado({ yaw: 30 * SIGNO_YAW_IZQUIERDA }), 300);
    expect(sinNariz.diagnostico.ladoGiro).toBe('izquierda');
  });

  it('invertir la silueta de la selfie no toca la trasera', () => {
    invertirSiluetaSelfie(true);
    try {
      expect(ladoDeGiro(30, false, -0.2)).toBe('derecha');
      expect(ladoDeGiro(30 * SIGNO_YAW_IZQUIERDA, false, null)).toBe('derecha');
      expect(ladoDeGiro(30, true, -0.2)).toBe('izquierda');
    } finally {
      invertirSiluetaSelfie(false);
    }
    expect(ladoDeGiro(30, false, -0.2)).toBe('izquierda');
  });

  it('si la cara se pierde tras girar 25° o más, pide girar un poco menos', () => {
    const sinCara = con({ rostros: 0, yaw: null, centroX: null, centroY: null, tamano: null });
    const girando = evaluarEscaneo(selfie(), medioLado({ yaw: 30 }), 100);
    expect(evaluarEscaneo(girando.estado, sinCara, 200).diagnostico.indicacion).toBe('giraMenos');
  });
});
