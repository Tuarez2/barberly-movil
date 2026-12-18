// T10.83: reparto del espacio de la etapa de cámara fija (D-103). Lógica pura.
import {
  ALTO_DISPARADOR,
  altoDeLineas,
  altoFilaEnlaces,
  altoMensajeGuia,
  altoZonaControles,
  medidasVista,
} from '@/asesor/escaneo/distribucion';
import { ASPECTO_VISTA } from '@/asesor/escaneo/vista';

describe('T10.83: medidasVista (la vista previa se encoge conservando su proporción)', () => {
  it('con espacio de sobra por el alto, se limita por el ancho', () => {
    const m = medidasVista({ ancho: 300, alto: 900 });
    expect(m.ancho).toBeCloseTo(300, 5);
    expect(m.alto).toBeCloseTo(300 / ASPECTO_VISTA, 5);
  });

  it('con poco alto, se encoge por el alto y sigue siendo 0,7', () => {
    const m = medidasVista({ ancho: 300, alto: 200 });
    expect(m.alto).toBe(200);
    expect(m.ancho / m.alto).toBeCloseTo(ASPECTO_VISTA, 5);
  });

  it('sin espacio (todavía sin medir) no da medidas', () => {
    expect(medidasVista({ ancho: 0, alto: 100 })).toEqual({ ancho: 0, alto: 0 });
  });
});

describe('T10.83: zona de controles de alto fijo', () => {
  it('el alto reservado crece con la fuente grande y nunca baja del mínimo táctil', () => {
    expect(altoDeLineas(16, 2, 1)).toBe(32);
    expect(altoDeLineas(16, 2, 1.3)).toBe(42);
    expect(altoFilaEnlaces(1)).toBeGreaterThanOrEqual(44);
    expect(altoMensajeGuia(1.3)).toBeGreaterThan(altoMensajeGuia(1));
    expect(altoZonaControles(1.3)).toBeGreaterThan(altoZonaControles(1));
  });

  it('cabe a 720×1280 con densidad 320 y font_scale 1,3, con el menú inferior visible', () => {
    // 720×1280 a 320 dpi = 360×640 dp. Reservas: barra de estado, cabecera con título y subtítulo a
    // 1,3, barra de navegación del sistema y menú inferior de la app.
    const ventana = { ancho: 360, alto: 640 };
    const barraEstado = 24;
    const cabecera = Math.ceil(28 * 1.3) + Math.ceil(16 * 1.3) + 12;
    const barraSistema = 48;
    const menuInferior = 64;
    const relleno = 8 * 2;
    const zona = altoZonaControles(1.3);
    const libre =
      ventana.alto - barraEstado - cabecera - barraSistema - menuInferior - zona - relleno;
    expect(zona).toBeLessThan(ventana.alto / 2);
    const vista = medidasVista({ ancho: ventana.ancho - 48, alto: libre });
    // La vista previa sigue siendo usable (no se queda en cero) y toda la pantalla cabe sin scroll.
    expect(vista.alto).toBeGreaterThanOrEqual(140);
    expect(vista.ancho).toBeGreaterThanOrEqual(98);
    expect(
      barraEstado + cabecera + vista.alto + relleno + zona + menuInferior + barraSistema,
    ).toBeLessThanOrEqual(ventana.alto);
    expect(ALTO_DISPARADOR).toBeGreaterThanOrEqual(44);
  });
});
