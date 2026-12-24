// D-140: la capa visual de `Presionable` no crece sola. Con `flexGrow` en la base, «Cancelar cita»,
// «Cancelar» y «Guardar» llenaban el alto libre y dejaban la lista en 0. Jest no calcula medidas, así
// que aquí se vigila quién declara `flex`, `flexGrow` o un alto en lo que se ve.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Presionable } from '@/componentes/presion';

import { capaVisual } from './utilidades';

interface EntradaDirectorio {
  name: string;
  isDirectory: () => boolean;
}

interface ModuloFs {
  readdirSync: (ruta: string, opciones: { withFileTypes: true }) => EntradaDirectorio[];
  readFileSync: (ruta: string, codificacion: 'utf8') => string;
}

declare const process: { cwd: () => string };

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('node:fs') as ModuloFs;

// Etiquetas cuyo `estilo` acaba en la capa visual.
const ETIQUETAS = /<(Presionable|FilaPresionable|Tarjeta)\b/g;
const CRECE = /(?<![A-Za-z])(flex|flexGrow|flexBasis|height)\s*:/g;

// Aprobados. `flex` y `flexGrow` llenan una zona que una fila estira; los altos son medidas fijas.
const APROBADOS = [
  'src/componentes/campana-notificaciones.tsx: boton (height)',
  'src/componentes/chip-hora.tsx: chip (flex)',
  'src/componentes/dia-calendario.tsx: dia (height)',
  'src/perfil/cuadricula-accesos.tsx: tarjetaVertical (flexGrow)',
];

function archivos(carpeta: string): string[] {
  return fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = `${carpeta}/${entrada.name}`;
    if (entrada.isDirectory()) return archivos(ruta);
    return ruta.endsWith('.tsx') ? [ruta] : [];
  });
}

// El bloque entre llaves que empieza en `desde`.
function bloque(texto: string, desde: number): string {
  let abiertas = 0;
  for (let i = desde; i < texto.length; i += 1) {
    if (texto[i] === '{') abiertas += 1;
    if (texto[i] === '}') {
      abiertas -= 1;
      if (abiertas === 0) return texto.slice(desde, i + 1);
    }
  }
  return texto.slice(desde);
}

// El valor de la propiedad `estilo` de cada etiqueta que la pasa.
function estilosVisuales(texto: string): string[] {
  return [...texto.matchAll(ETIQUETAS)].flatMap((etiqueta) => {
    let abiertas = 0;
    for (let i = etiqueta.index + etiqueta[0].length; i < texto.length; i += 1) {
      if (texto[i] === '{') abiertas += 1;
      else if (texto[i] === '}') abiertas -= 1;
      else if (abiertas === 0 && texto[i] === '>') break;
      else if (abiertas === 0 && /^\sestilo=\{/.test(texto.slice(i, i + 9))) {
        return [bloque(texto, texto.indexOf('{', i))];
      }
    }
    return [];
  });
}

function declarados(ruta: string): string[] {
  const texto = fs.readFileSync(ruta, 'utf8');
  return estilosVisuales(texto).flatMap((valor) => {
    const enLinea = [...valor.matchAll(CRECE)].map((uso) => `${ruta}: en línea (${uso[1]})`);
    const nombrados = [...valor.matchAll(/estilos\.(\w+)/g)].flatMap(([, nombre]) => {
      const inicio = texto.search(new RegExp(`\\n  ${nombre}: \\{`));
      if (inicio < 0) return [];
      return [...bloque(texto, texto.indexOf('{', inicio)).matchAll(CRECE)].map(
        (uso) => `${ruta}: ${nombre} (${uso[1]})`,
      );
    });
    return [...enLinea, ...nombrados];
  });
}

describe('D-140: la capa visual no crece sola', () => {
  it('la base no lleva flex, flexGrow ni alto', async () => {
    await render(<Presionable testID="zona" />);

    const estilo = StyleSheet.flatten(capaVisual(screen.getByTestId('zona')).props.style) ?? {};

    expect(Object.keys(estilo)).toEqual([]);
  });

  it('solo la lista aprobada declara flex, flexGrow o alto en lo que se ve', () => {
    const usos = ['app', 'src'].flatMap((carpeta) =>
      archivos(`${process.cwd()}/${carpeta}`).flatMap((ruta) =>
        declarados(ruta).map((uso) => uso.replace(`${process.cwd()}/`, '')),
      ),
    );

    expect([...new Set(usos)].sort()).toEqual(APROBADOS);
  });
});
