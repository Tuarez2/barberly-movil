// D-137: la selección va en tinta en los dos modos y los contrastes de lo que cambió de color se
// mantienen (4,5 en texto y 3 en íconos y puntos con significado).
import { coloresDeSeleccion } from '@/tema';
import { colores, type ColoresTema } from '@/tema/colores';

type Rgb = [number, number, number];

const rgb = (hex: string) =>
  [1, 3, 5].map((inicio) => parseInt(hex.slice(inicio, inicio + 2), 16)) as Rgb;

const mezclar = (encima: string, debajo: string, alfa: number) => {
  const [a, b] = [rgb(encima), rgb(debajo)];
  return `#${a
    .map((canal, i) =>
      Math.round(canal * alfa + b[i]! * (1 - alfa))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};

const luminancia = (hex: string) => {
  const [r, g, b] = rgb(hex).map((canal) => {
    const valor = canal / 255;
    return valor <= 0.03928 ? valor / 12.92 : ((valor + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contraste = (a: string, b: string) => {
  const [clara, oscura] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (clara + 0.05) / (oscura + 0.05);
};

// La banda intermedia de CalendarioRango sobre su tarjeta.
const banda = (p: ColoresTema, modo: 'claro' | 'oscuro') =>
  mezclar(p.colorTinta, p.colorSuperficie, modo === 'oscuro' ? 0.14 : 0.08);

describe.each(['claro', 'oscuro'] as const)('D-137 en modo %s', (modo) => {
  const p: ColoresTema = colores[modo];

  it('lo elegido va en tinta con el texto en el color del fondo', () => {
    expect(coloresDeSeleccion(p)).toEqual({
      fondo: p.colorTinta,
      borde: p.colorTinta,
      texto: p.colorFondo,
    });
  });

  it.each([
    ['cuenta regresiva y «falta», sobre tarjeta', p.colorAcentoTexto, p.colorSuperficie],
    ['cuenta regresiva en Explorar, sobre fondo', p.colorAcentoTexto, p.colorFondo],
    ['texto de lo elegido', p.colorFondo, p.colorTinta],
    ['inicial neutra', p.colorTinta, p.colorFondo],
    ['día dentro del rango', p.colorTinta, banda(p, modo)],
    ['día sin jornada dentro del rango', p.colorTextoSecundario, banda(p, modo)],
  ])('texto: %s llega a 4,5', (_caso, texto, fondo) => {
    expect(contraste(texto, fondo)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['cuidados de «Mejor opción»', p.colorAcentoTexto, p.colorSuperficie],
    ['neutros sobre tarjeta', p.colorTextoSecundario, p.colorSuperficie],
    ['neutros sobre fondo', p.colorTextoSecundario, p.colorFondo],
    ['punto de «quedan pocos»', p.colorAviso, p.colorSuperficie],
    ['punto de cita dentro del rango', p.colorAcentoTexto, banda(p, modo)],
  ])('ícono o punto: %s llega a 3', (_caso, color, fondo) => {
    expect(contraste(color, fondo)).toBeGreaterThanOrEqual(3);
  });
});
