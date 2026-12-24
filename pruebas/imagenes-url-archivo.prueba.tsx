// Guardia de imágenes de la app: falla si algún <Image source={{ uri: ... }}> usa urlPortada,
// urlFoto, urlFotoReferencia o una URI de archivo sin pasar por urlArchivo(...).
// Evita que vuelvan a fallar las rutas relativas /api/v1/almacen/... en React Native.
interface EntradaDirectorio {
  name: string;
  isDirectory: () => boolean;
}

const fs = jest.requireActual<{
  readdirSync: (ruta: string, opciones: { withFileTypes: true }) => EntradaDirectorio[];
  readFileSync: (ruta: string, codificacion: 'utf8') => string;
}>('node:fs');
const path = jest.requireActual<{
  extname: (ruta: string) => string;
  join: (...partes: string[]) => string;
  resolve: (...partes: string[]) => string;
}>('node:path');

// Componentes con <Image source={{ uri }}> que solo muestran fotos locales/en memoria del asesor de
// estilo (RN-27: archivos temporales de la caché, sin copia en disco) y nunca URLs del almacén de la API.
const EXCEPCIONES_LOCALES = new Set([
  'src/componentes/deslizador-antes-despues.tsx',
  'src/asesor/revision-fotos.tsx',
  'src/asesor/pantalla-analizando.tsx',
  'src/asesor/simulacion-pequena.tsx',
]);

function listarTsx(raiz: string, prefijo: string): string[] {
  const resultado: string[] = [];
  for (const entrada of fs.readdirSync(raiz, { withFileTypes: true })) {
    const relativo = `${prefijo}/${entrada.name}`;
    const completo = path.join(raiz, entrada.name);
    if (entrada.isDirectory()) {
      resultado.push(...listarTsx(completo, relativo));
      continue;
    }
    if (path.extname(entrada.name) === '.tsx') resultado.push(relativo);
  }
  return resultado.sort();
}

// Extrae las expresiones `source={...}` de cada etiqueta `<Image ...>` respetando llaves anidadas.
function extraerExpresionesSource(codigo: string): string[] {
  const expresiones: string[] = [];
  const inicioImg = /<Image\b/g;
  let coincidencia: RegExpExecArray | null;

  while ((coincidencia = inicioImg.exec(codigo)) !== null) {
    let i = coincidencia.index + coincidencia[0].length;
    let profundidadLlaves = 0;
    let enComilla: '"' | "'" | '`' | null = null;
    const inicioTag = i;

    while (i < codigo.length) {
      const c = codigo[i]!;
      if (enComilla) {
        if (c === '\\') {
          i += 2;
          continue;
        }
        if (c === enComilla) enComilla = null;
      } else if (c === '"' || c === "'" || c === '`') {
        enComilla = c;
      } else if (c === '{') {
        profundidadLlaves += 1;
      } else if (c === '}') {
        profundidadLlaves -= 1;
      } else if (c === '>' && profundidadLlaves === 0) {
        break;
      }
      i += 1;
    }

    const atributos = codigo.slice(inicioTag, i);
    const inicioSource = /\bsource\s*=\s*\{/.exec(atributos);
    if (!inicioSource) continue;

    let j = inicioSource.index + inicioSource[0].length;
    let nivel = 1;
    let comilla: '"' | "'" | '`' | null = null;
    const inicioExpr = j;
    while (j < atributos.length && nivel > 0) {
      const c = atributos[j]!;
      if (comilla) {
        if (c === '\\') {
          j += 2;
          continue;
        }
        if (c === comilla) comilla = null;
      } else if (c === '"' || c === "'" || c === '`') {
        comilla = c;
      } else if (c === '{') {
        nivel += 1;
      } else if (c === '}') {
        nivel -= 1;
        if (nivel === 0) break;
      }
      j += 1;
    }
    expresiones.push(atributos.slice(inicioExpr, j).trim());
  }

  return expresiones;
}

function hallazgosSinUrlArchivo(ruta: string, codigo: string): string[] {
  if (EXCEPCIONES_LOCALES.has(ruta)) return [];
  const hallazgos: string[] = [];
  for (const expr of extraerExpresionesSource(codigo)) {
    // Solo revisa fuentes con objeto `{ uri ... }` (omite assets locales con require o mapas).
    if (!/\{\s*uri\b/.test(expr)) continue;
    if (!/\burlArchivo\s*\(/.test(expr)) {
      hallazgos.push(`${ruta}: <Image source={${expr}}> no pasa por urlArchivo(...)`);
    }
  }
  return hallazgos;
}

describe('Guardia de urlArchivo en imágenes de la app', () => {
  it('todos los <Image source={{ uri }}> de app/ y src/ pasan por urlArchivo(...)', () => {
    const archivos = [
      ...listarTsx(path.resolve('app'), 'app'),
      ...listarTsx(path.resolve('src'), 'src'),
    ];
    expect(archivos.length).toBeGreaterThan(0);

    let archivosConUri = 0;
    const hallazgos: string[] = [];
    for (const ruta of archivos) {
      const codigo = fs.readFileSync(path.resolve(ruta), 'utf8');
      if (!EXCEPCIONES_LOCALES.has(ruta) && /<Image\b[\s\S]*?\{\s*uri\b/.test(codigo)) {
        archivosConUri += 1;
      }
      hallazgos.push(...hallazgosSinUrlArchivo(ruta, codigo));
    }

    expect(archivosConUri).toBeGreaterThanOrEqual(12);
    expect(hallazgos).toEqual([]);
  });

  it('detecta imágenes que usan urlPortada, urlFoto o urlFotoReferencia sin urlArchivo', () => {
    expect(
      hallazgosSinUrlArchivo('a.tsx', '<Image source={{ uri: barberia.urlPortada }} />'),
    ).toHaveLength(1);
    expect(
      hallazgosSinUrlArchivo('b.tsx', '<Image source={{ uri: barbero.urlFoto }} />'),
    ).toHaveLength(1);
    expect(
      hallazgosSinUrlArchivo('c.tsx', '<Image source={{ uri: ficha.urlFotoReferencia }} />'),
    ).toHaveLength(1);
    expect(hallazgosSinUrlArchivo('d.tsx', '<Image source={{ uri }} />')).toHaveLength(1);
    expect(
      hallazgosSinUrlArchivo(
        'ok.tsx',
        '<Image source={{ uri: urlArchivo(barberia.urlPortada) }} />',
      ),
    ).toEqual([]);
    expect(
      hallazgosSinUrlArchivo('local.tsx', "<Image source={require('@/assets/logo.png')} />"),
    ).toEqual([]);
  });
});
