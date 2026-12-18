// T10.82: conversión de las coordenadas del detector a la vista previa, anillo y anuncio (D-103).
// Lógica pura: sin cámara.
import { recuadroCompleto, RECUADRO_EN_REPOSO, objetivoRecuadro } from '@/asesor/escaneo/recuadro';
import { ANUNCIO_MINIMO_MS, SIN_ANUNCIOS, siguienteAnuncio } from '@/asesor/escaneo/anuncio';
import {
  ASPECTO_VISTA,
  cajaAVista,
  type CalibracionVista,
  centroDeCaja,
  type OrientacionCuadro,
} from '@/asesor/escaneo/vista';

const VERTICAL: CalibracionVista = { cajaEn: 'vertical', invertirEspejo: false };
const BUFFER: CalibracionVista = { cajaEn: 'buffer', invertirEspejo: false };

// Cuadro vertical de 3:4 (más ancho que la vista de 0,7: el recorte `cover` quita los lados).
const cuadro = (orientacion: OrientacionCuadro = 'up', espejo = false) => ({
  ancho: 480,
  alto: 640,
  orientacion,
  espejo,
});

describe('T10.82: cajaAVista (caja del detector → vista previa)', () => {
  it('un rostro centrado en el cuadro queda en el centro de la vista (0,5)', () => {
    const caja = cajaAVista({ x: 140, y: 160, width: 200, height: 320 }, cuadro(), 0.7, VERTICAL);
    expect(caja).not.toBeNull();
    const centro = centroDeCaja(caja!);
    expect(centro.centroX).toBeCloseTo(0.5, 5);
    expect(centro.centroY).toBeCloseTo(0.5, 5);
  });

  it('el recorte cover quita los lados: el ancho crece, el alto no', () => {
    const caja = cajaAVista({ x: 140, y: 160, width: 200, height: 320 }, cuadro(), 0.7, VERTICAL)!;
    expect(caja.alto).toBeCloseTo(0.5, 5);
    expect(caja.ancho).toBeCloseTo((200 / 480) * (0.75 / 0.7), 5);
  });

  it('con un cuadro más estrecho que la vista se recortan arriba y abajo', () => {
    const caja = cajaAVista(
      { x: 100, y: 250, width: 200, height: 300 },
      { ancho: 400, alto: 800, orientacion: 'up', espejo: false },
      0.7,
      VERTICAL,
    )!;
    // aspecto del cuadro 0,5 < 0,7: factor 1,4 en el eje vertical.
    expect(caja.alto).toBeCloseTo((300 / 800) * 1.4, 5);
    expect(centroDeCaja(caja).centroY).toBeCloseTo(0.5, 5);
  });

  it('el espejo voltea la caja en horizontal', () => {
    const caja = { x: 40, y: 160, width: 120, height: 200 };
    const normal = cajaAVista(caja, cuadro('up', false), 0.7, VERTICAL)!;
    const espejo = cajaAVista(caja, cuadro('up', true), 0.7, VERTICAL)!;
    expect(centroDeCaja(espejo).centroX).toBeCloseTo(1 - centroDeCaja(normal).centroX, 5);
    expect(centroDeCaja(espejo).centroY).toBeCloseTo(centroDeCaja(normal).centroY, 5);
  });

  it('invertir el espejo en la calibración equivale al espejo contrario', () => {
    const caja = { x: 40, y: 160, width: 120, height: 200 };
    const a = cajaAVista(caja, cuadro('up', true), 0.7, VERTICAL)!;
    const b = cajaAVista(caja, cuadro('up', false), 0.7, { ...VERTICAL, invertirEspejo: true })!;
    expect(b).toEqual(a);
  });

  // Caja en el buffer horizontal de 640×480 (orientación del sensor).
  describe('con la caja en el buffer del sensor', () => {
    const buffer = (orientacion: OrientacionCuadro, espejo = false) => ({
      ancho: 640,
      alto: 480,
      orientacion,
      espejo,
    });
    // Rostro pequeño en la esquina superior derecha del buffer.
    const esquinaSuperiorDerecha = { x: 540, y: 20, width: 80, height: 80 };

    it("orientación 'right': se contragira −90° (la derecha del buffer pasa a ser arriba)", () => {
      const centro = centroDeCaja(
        cajaAVista(esquinaSuperiorDerecha, buffer('right'), ASPECTO_VISTA, BUFFER)!,
      );
      expect(centro.centroX).toBeLessThan(0.2);
      expect(centro.centroY).toBeLessThan(0.2);
    });

    it("orientación 'left': se contragira +90° (la derecha del buffer pasa a ser abajo)", () => {
      const centro = centroDeCaja(
        cajaAVista(esquinaSuperiorDerecha, buffer('left'), ASPECTO_VISTA, BUFFER)!,
      );
      expect(centro.centroX).toBeGreaterThan(0.8);
      expect(centro.centroY).toBeGreaterThan(0.8);
    });

    it("orientación 'down': se gira 180°", () => {
      const sinGirar = centroDeCaja(
        cajaAVista(esquinaSuperiorDerecha, buffer('up'), 640 / 480, BUFFER)!,
      );
      const girada = centroDeCaja(
        cajaAVista(esquinaSuperiorDerecha, buffer('down'), 640 / 480, BUFFER)!,
      );
      expect(girada.centroX).toBeCloseTo(1 - sinGirar.centroX, 5);
      expect(girada.centroY).toBeCloseTo(1 - sinGirar.centroY, 5);
    });

    it.each<OrientacionCuadro>(['right', 'left'])(
      "un rostro centrado en el buffer queda centrado con '%s', con y sin espejo",
      (orientacion) => {
        const centrada = { x: 280, y: 160, width: 80, height: 160 };
        for (const espejo of [false, true]) {
          const centro = centroDeCaja(
            cajaAVista(centrada, { ancho: 640, alto: 480, orientacion, espejo }, 0.7, BUFFER)!,
          );
          expect(centro.centroX).toBeCloseTo(0.5, 5);
          expect(centro.centroY).toBeCloseTo(0.5, 5);
        }
      },
    );

    it('el espejo voltea en horizontal también tras girar', () => {
      const normal = centroDeCaja(
        cajaAVista(esquinaSuperiorDerecha, buffer('right', false), ASPECTO_VISTA, BUFFER)!,
      );
      const espejo = centroDeCaja(
        cajaAVista(esquinaSuperiorDerecha, buffer('right', true), ASPECTO_VISTA, BUFFER)!,
      );
      expect(espejo.centroX).toBeCloseTo(1 - normal.centroX, 5);
      expect(espejo.centroY).toBeCloseTo(normal.centroY, 5);
    });
  });

  it('un cuadro sin tamaño no da caja', () => {
    expect(
      cajaAVista({ x: 0, y: 0, width: 1, height: 1 }, { ...cuadro(), ancho: 0 }, 0.7, VERTICAL),
    ).toBeNull();
  });
});

describe('T10.82: recuadro de esquinas que sigue el rostro', () => {
  const lectura = {
    rostros: 1,
    rostrosEn: 1000,
    vistaX: 0.3,
    vistaY: 0.3,
    vistaAncho: 0.3,
    vistaAlto: 0.4,
  };

  it('rodea el rostro con margen y se centra en él', () => {
    const objetivo = objetivoRecuadro(lectura, 1100);
    expect(objetivo.cx).toBeCloseTo(0.45, 5);
    expect(objetivo.cy).toBeCloseTo(0.5, 5);
    expect(objetivo.ancho).toBeGreaterThan(0.3);
    expect(objetivo.alto).toBeGreaterThan(0.4);
  });

  it('sin rostro, con varios o con la lectura caducada descansa en el centro', () => {
    expect(objetivoRecuadro({ ...lectura, rostros: 0 }, 1100)).toEqual(RECUADRO_EN_REPOSO);
    expect(objetivoRecuadro({ ...lectura, rostros: 2 }, 1100)).toEqual(RECUADRO_EN_REPOSO);
    expect(objetivoRecuadro(lectura, 9000)).toEqual(RECUADRO_EN_REPOSO);
  });

  it('no se sale de la vista aunque el rostro esté en una esquina', () => {
    const objetivo = objetivoRecuadro({ ...lectura, vistaX: 0.9, vistaY: 0.9 }, 1100);
    expect(objetivo.cx + objetivo.ancho / 2).toBeLessThanOrEqual(1);
    expect(objetivo.cy + objetivo.alto / 2).toBeLessThanOrEqual(1);
  });

  it('es verde solo cuando se cumple todo (quieto o listo)', () => {
    expect(recuadroCompleto('quieto')).toBe(true);
    expect(recuadroCompleto('listo')).toBe(true);
    for (const falta of ['acercar', 'centrar', 'girarLado', 'giraMas', 'sinLuz'] as const) {
      expect(recuadroCompleto(falta)).toBe(false);
    }
  });
});

describe('T10.82: anuncio al lector de pantalla', () => {
  it('anuncia el primer mensaje y no repite el mismo', () => {
    const primero = siguienteAnuncio(SIN_ANUNCIOS, 'Acércate', 0);
    expect(primero.anunciar).toBe('Acércate');
    expect(siguienteAnuncio(primero.estado, 'Acércate', 10_000).anunciar).toBeNull();
  });

  it('como máximo un mensaje cada 1,5 s: el cambio se anuncia cuando pasa el tiempo', () => {
    const primero = siguienteAnuncio(SIN_ANUNCIOS, 'Acércate', 0);
    const pronto = siguienteAnuncio(primero.estado, 'Muévete al centro', ANUNCIO_MINIMO_MS - 1);
    expect(pronto.anunciar).toBeNull();
    const despues = siguienteAnuncio(pronto.estado, 'Muévete al centro', ANUNCIO_MINIMO_MS);
    expect(despues.anunciar).toBe('Muévete al centro');
  });

  it('si el mensaje vuelve al anunciado mientras espera, no se repite', () => {
    const primero = siguienteAnuncio(SIN_ANUNCIOS, 'Acércate', 0);
    const otro = siguienteAnuncio(primero.estado, 'Aléjate', 500);
    expect(otro.anunciar).toBeNull();
    expect(siguienteAnuncio(otro.estado, 'Acércate', 3000).anunciar).toBeNull();
  });
});

describe('T10.83: desvío de la nariz respecto al centro de la cara', () => {
  const { leerLecturas, limpiarLecturas, publicarRostros } = require('@/asesor/escaneo/lecturas');
  const rostro = (narizX?: number, espejo = false) => ({
    yawAngle: 20,
    pitchAngle: 0,
    rollAngle: 0,
    bounds: { x: 140, y: 160, width: 200, height: 320 },
    frameWidth: 480,
    frameHeight: 640,
    orientacion: 'up' as const,
    espejo,
    ...(narizX === undefined ? {} : { narizX, narizY: 320 }),
  });
  beforeEach(() => limpiarLecturas());

  it('es negativo si la nariz queda a la izquierda del centro de la cara en la vista', () => {
    publicarRostros([rostro(200)], 1000);
    expect(leerLecturas().narizDesvio).toBeLessThan(-0.1);
    publicarRostros([rostro(280)], 1100);
    expect(leerLecturas().narizDesvio).toBeGreaterThan(0.1);
  });

  it('con el espejo del cuadro se voltea (la vista es la que manda)', () => {
    publicarRostros([rostro(200, false)], 1000);
    const normal = leerLecturas().narizDesvio;
    publicarRostros([rostro(200, true)], 1100);
    expect(leerLecturas().narizDesvio).toBeCloseTo(-normal, 5);
  });

  it('sin nariz del detector es null', () => {
    publicarRostros([rostro()], 1000);
    expect(leerLecturas().narizDesvio).toBeNull();
  });
});
