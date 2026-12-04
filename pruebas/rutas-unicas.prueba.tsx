// E4B.A (T8.1): verifica que ninguna pantalla de `app/` comparta URL pública con otra.
// En Expo Router los grupos `(...)` no aparecen en la URL; si dos pantallas generan la misma URL,
// una oculta a la otra (por ejemplo `(cliente)/citas/[id]` vs `(barbero)/citas/[id]`).
interface EntradaDirectorio {
  name: string;
  isDirectory: () => boolean;
}

const fs = jest.requireActual<{
  readdirSync: (ruta: string, opciones: { withFileTypes: true }) => EntradaDirectorio[];
}>('node:fs');
const path = jest.requireActual<{
  basename: (ruta: string, ext?: string) => string;
  extname: (ruta: string) => string;
  join: (...partes: string[]) => string;
  resolve: (...partes: string[]) => string;
}>('node:path');

const RAIZ_APP = path.resolve('app');
const EXTENSIONES = new Set(['.tsx', '.ts', '.jsx', '.js']);

function listarPantallas(directorio: string, prefijo = ''): string[] {
  const resultado: string[] = [];
  for (const entrada of fs.readdirSync(directorio, { withFileTypes: true })) {
    const relativo = prefijo ? `${prefijo}/${entrada.name}` : entrada.name;
    if (entrada.isDirectory()) {
      resultado.push(...listarPantallas(path.join(directorio, entrada.name), relativo));
      continue;
    }
    const ext = path.extname(entrada.name);
    if (!EXTENSIONES.has(ext)) continue;
    const base = path.basename(entrada.name, ext);
    if (base === '_layout' || base.startsWith('+')) continue;
    resultado.push(relativo);
  }
  return resultado.sort();
}

// Convierte una ruta de archivo relativa a `app/` en su URL pública de Expo Router.
function urlPublica(archivo: string): string {
  const sinExt = archivo.replace(/\.[^.]+$/, '');
  const segmentos = sinExt
    .split('/')
    .filter((segmento) => !(segmento.startsWith('(') && segmento.endsWith(')')));
  if (segmentos.at(-1) === 'index') segmentos.pop();
  return `/${segmentos.join('/')}`;
}

describe('E4B.A (T8.1): unicidad de URLs en app/', () => {
  it('ninguna pareja de pantallas en app/ genera la misma URL pública', () => {
    const pantallas = listarPantallas(RAIZ_APP);
    expect(pantallas.length).toBeGreaterThan(0);

    const porUrl = new Map<string, string[]>();
    for (const archivo of pantallas) {
      const url = urlPublica(archivo);
      const lista = porUrl.get(url) ?? [];
      lista.push(archivo);
      porUrl.set(url, lista);
    }

    const duplicadas = [...porUrl.entries()]
      .filter(([, archivos]) => archivos.length > 1)
      .map(([url, archivos]) => `${url}: ${archivos.join(', ')}`);

    expect(duplicadas).toEqual([]);
  });

  it('todas las pantallas del barbero viven bajo /agenda/', () => {
    const pantallasBarbero = listarPantallas(path.join(RAIZ_APP, '(barbero)'));
    expect(pantallasBarbero.length).toBeGreaterThan(0);

    const fueraDeAgenda = pantallasBarbero.filter(
      (archivo) => !urlPublica(`(barbero)/${archivo}`).startsWith('/agenda/'),
    );
    expect(fueraDeAgenda).toEqual([]);
  });

  it('E4B.D: cliente y barbero exponen rutas distintas para su bandeja de notificaciones', () => {
    const pantallas = listarPantallas(RAIZ_APP);
    expect(pantallas).toContain('(cliente)/notificaciones.tsx');
    expect(pantallas).toContain('(barbero)/agenda/notificaciones.tsx');
    expect(urlPublica('(cliente)/notificaciones.tsx')).toBe('/notificaciones');
    expect(urlPublica('(barbero)/agenda/notificaciones.tsx')).toBe('/agenda/notificaciones');
  });

  it('E4B.E: cliente y barbero exponen rutas distintas para cambiar clave, notificaciones, ayuda y eliminar cuenta', () => {
    const pantallas = listarPantallas(RAIZ_APP);
    for (const subruta of ['cambiar-clave', 'notificaciones', 'ayuda', 'eliminar-cuenta']) {
      const cliente = `(cliente)/perfil/${subruta}.tsx`;
      const barbero = `(barbero)/agenda/perfil/${subruta}.tsx`;
      expect(pantallas).toContain(cliente);
      expect(pantallas).toContain(barbero);
      expect(urlPublica(cliente)).toBe(`/perfil/${subruta}`);
      expect(urlPublica(barbero)).toBe(`/agenda/perfil/${subruta}`);
    }
  });

  it('E4B.F: el detalle de cita y la pantalla de reseñar conviven bajo /citas/[id] sin colisión', () => {
    const pantallas = listarPantallas(RAIZ_APP);
    expect(pantallas).toContain('(cliente)/citas/[id]/index.tsx');
    expect(pantallas).toContain('(cliente)/citas/[id]/resenar.tsx');
    expect(urlPublica('(cliente)/citas/[id]/index.tsx')).toBe('/citas/[id]');
    expect(urlPublica('(cliente)/citas/[id]/resenar.tsx')).toBe('/citas/[id]/resenar');
  });
});
