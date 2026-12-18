// T10.73: lógica pura del escaneo guiado (D-103, IA-02, RN-27) con lecturas simuladas.
import {
  CONFIG_ESCANEO,
  type Diagnostico,
  estadoInicial,
  evaluarEscaneo,
  type EstadoEscaneo,
  hayLuz,
  type LecturaEscaneo,
  lecturaDeRostro,
  reiniciarPose,
  SIGNO_YAW_IZQUIERDA,
  yawObjetivo,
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
    ['rostro a un lado', con({ centroX: 0.8 }), 'centrar'],
    ['rostro muy arriba', con({ centroY: 0.2 }), 'centrar'],
    ['muy lejos', con({ tamano: 0.1 }), 'acercar'],
    ['muy cerca', con({ tamano: 0.95 }), 'alejar'],
    ['rostro sin yaw', con({ yaw: null }), 'sinRostro'],
  ] as const)('%s: indica «%s» y no dispara', (_nombre, lectura, esperada) => {
    const { diagnostico, disparoEn } = correr(estadoInicial('frente', 0), lectura, 3000);
    expect(diagnostico.indicacion).toBe(esperada);
    expect(disparoEn).toBeNull();
  });

  it('de frente: tolera el yaw dentro del margen y pide mirar al frente fuera de él', () => {
    const dentro = correr(estadoInicial('frente', 0), con({ yaw: 7 }), 2000);
    expect(dentro.disparoEn).not.toBeNull();
    const fuera = correr(estadoInicial('frente', 0), con({ yaw: 20 }), 2000);
    expect(fuera.diagnostico.indicacion).toBe('mirarFrente');
    expect(fuera.disparoEn).toBeNull();
  });

  it('perfil a la izquierda: pide girar hasta unos 45° y dispara al llegar', () => {
    const objetivo = yawObjetivo('perfil', 'izquierda');
    expect(Math.abs(objetivo)).toBe(45);
    const sinGirar = correr(estadoInicial('perfil', 0, 'izquierda'), con({ yaw: 0 }), 2000);
    expect(sinGirar.diagnostico.indicacion).toBe('girarIzquierda');
    const poco = correr(
      estadoInicial('perfil', 0, 'izquierda'),
      con({ yaw: objetivo * 0.5 }),
      2000,
    );
    expect(poco.diagnostico.indicacion).toBe('girarIzquierda');
    const listo = correr(estadoInicial('perfil', 0, 'izquierda'), con({ yaw: objetivo }), 2000);
    expect(listo.disparoEn).toBe(CONFIG_ESCANEO.estableMs);
  });

  it('perfil: si se pasa de giro pide girar menos', () => {
    const objetivo = yawObjetivo('perfil', 'izquierda');
    const { diagnostico } = correr(
      estadoInicial('perfil', 0, 'izquierda'),
      con({ yaw: objetivo * 1.6 }),
      2000,
    );
    expect(diagnostico.indicacion).toBe('giraMenos');
  });

  it('perfil a la derecha: el objetivo tiene el signo contrario y la indicación es la del otro lado', () => {
    expect(yawObjetivo('perfil', 'derecha')).toBe(-yawObjetivo('perfil', 'izquierda'));
    const { diagnostico } = correr(estadoInicial('perfil', 0, 'derecha'), con({ yaw: 0 }), 1000);
    expect(diagnostico.indicacion).toBe('girarDerecha');
    const listo = correr(
      estadoInicial('perfil', 0, 'derecha'),
      con({ yaw: yawObjetivo('perfil', 'derecha') }),
      2000,
    );
    expect(listo.disparoEn).not.toBeNull();
  });

  it('el signo del yaw es una constante que se calibra en el teléfono', () => {
    expect(Math.abs(SIGNO_YAW_IZQUIERDA)).toBe(1);
  });

  it('un movimiento brusco reinicia la estabilidad', () => {
    const lectura = (tiempo: number) => con({ yaw: tiempo === 600 ? 6 : 0 });
    const { disparoEn } = correr(estadoInicial('frente', 0), lectura, 3000);
    // El salto de 6° en t=600 reinicia el conteo: dispara más tarde que sin salto.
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
    const { diagnostico } = correr(perfil, con({ yaw: 0 }), 5000);
    expect(diagnostico.ofrecerManual).toBe(false);
  });
});

describe('T10.73: lectura del detector', () => {
  it('pasa la caja en píxeles a fracciones del cuadro', () => {
    expect(
      lecturaDeRostro({ x: 300, y: 400, width: 200, height: 400 }, { ancho: 800, alto: 1000 }),
    ).toEqual({ centroX: 0.5, centroY: 0.6, tamano: 0.4 });
  });
});
