// E4B.N (T8.53): en lugar de ActivityIndicator se usan Esqueleto o pulsación suave.
interface EntradaDirectorio {
  name: string;
  isDirectory: () => boolean;
}

interface ModuloFs {
  readdirSync: (ruta: string, opciones: { withFileTypes: true }) => EntradaDirectorio[];
  readFileSync: (ruta: string, codificacion: 'utf8') => string;
}

interface ModuloPath {
  join: (...partes: string[]) => string;
  relative: (desde: string, hasta: string) => string;
}

declare const process: { cwd: () => string };

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('node:fs') as ModuloFs;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('node:path') as ModuloPath;

const RAIZ = process.cwd();
const CARPETAS = ['app', 'src'];

function listarArchivos(directorio: string): string[] {
  const salidas: string[] = [];
  for (const entrada of fs.readdirSync(directorio, { withFileTypes: true })) {
    const ruta = path.join(directorio, entrada.name);
    if (entrada.isDirectory()) {
      salidas.push(...listarArchivos(ruta));
    } else if (entrada.name.endsWith('.ts') || entrada.name.endsWith('.tsx')) {
      salidas.push(ruta);
    }
  }
  return salidas;
}

describe('E4B.N: sin ActivityIndicator en la app móvil', () => {
  it('ningún archivo en app/ ni src/ usa ActivityIndicator (se usan Esqueleto o pulsación suave)', () => {
    const encontrados: string[] = [];
    for (const carpeta of CARPETAS) {
      for (const archivo of listarArchivos(path.join(RAIZ, carpeta))) {
        const contenido = fs.readFileSync(archivo, 'utf8');
        if (/\bActivityIndicator\b/.test(contenido)) {
          encontrados.push(path.relative(RAIZ, archivo));
        }
      }
    }
    expect(encontrados).toEqual([]);
  });
});
