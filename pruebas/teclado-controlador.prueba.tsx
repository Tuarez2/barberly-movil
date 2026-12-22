// E4D.AC (D-111, T10.126): manejo transversal del teclado con react-native-keyboard-controller.
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { HojaInferior } from '@/componentes/hoja-inferior';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { MarcoPantallaPaso } from '@/reserva/pantalla-paso';
import { ProveedorTema } from '@/tema';

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), canGoBack: () => true, replace: jest.fn() }),
  useNavigation: () => ({ getParent: () => null }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 28, right: 0, bottom: 20, left: 0 }),
}));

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
const IMPORT_KAV_RN =
  /import\s*\{[^}]*\bKeyboardAvoidingView\b[^}]*\}\s*from\s*['"]react-native['"]/;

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

describe('E4D.AC (D-111): teclado unificado con react-native-keyboard-controller', () => {
  it('ningún archivo en app/ ni src/ importa KeyboardAvoidingView de react-native', () => {
    const encontrados: string[] = [];
    for (const carpeta of CARPETAS) {
      for (const archivo of listarArchivos(path.join(RAIZ, carpeta))) {
        const contenido = fs.readFileSync(archivo, 'utf8');
        if (IMPORT_KAV_RN.test(contenido)) {
          encontrados.push(path.relative(RAIZ, archivo));
        }
      }
    }
    expect(encontrados).toEqual([]);
  });

  it('el layout raíz monta KeyboardProvider de react-native-keyboard-controller', () => {
    const layout = fs.readFileSync(path.join(RAIZ, 'app/_layout.tsx'), 'utf8');
    expect(layout).toMatch(
      /import\s*\{[^}]*\bKeyboardProvider\b[^}]*\}\s*from\s*['"]react-native-keyboard-controller['"]/,
    );
    expect(layout).toContain('<KeyboardProvider>');
  });

  it('PantallaFormulario incluye FondoBarraEstado y muestra su contenido', async () => {
    await render(
      <ProveedorTema>
        <PantallaFormulario titulo={['Crear ', { texto: 'cuenta' }]} subtitulo="Completa tus datos">
          <Text>Campo de prueba</Text>
        </PantallaFormulario>
      </ProveedorTema>,
    );

    expect(screen.getByTestId('fondo-barra-estado')).toBeTruthy();
    expect(screen.getByText('Crear cuenta')).toBeTruthy();
    expect(screen.getByText('Campo de prueba')).toBeTruthy();
  });

  it('MarcoPantallaPaso mantiene el pie fijo por defecto y usa KeyboardStickyView con pieSobreTeclado', async () => {
    const { rerender } = await render(
      <ProveedorTema>
        <MarcoPantallaPaso
          paso={3}
          titulo={['Datos del ', { texto: 'cliente' }]}
          alVolver={jest.fn()}
          pie={<Text testID="pie-paso">Continuar</Text>}
          testID="paso-prueba"
        >
          <Text>Formulario</Text>
        </MarcoPantallaPaso>
      </ProveedorTema>,
    );

    expect(screen.getByTestId('pie-paso')).toBeTruthy();
    expect(screen.queryByTestId('pie-sobre-teclado')).toBeNull();

    await rerender(
      <ProveedorTema>
        <MarcoPantallaPaso
          paso={3}
          titulo={['Datos del ', { texto: 'cliente' }]}
          alVolver={jest.fn()}
          pie={<Text testID="pie-paso">Continuar</Text>}
          pieSobreTeclado
          testID="paso-prueba"
        >
          <Text>Formulario</Text>
        </MarcoPantallaPaso>
      </ProveedorTema>,
    );

    const sticky = screen.getByTestId('pie-sobre-teclado');
    expect(sticky.props.offset).toEqual({ closed: 0, opened: 20 });
  });

  it('HojaInferior envuelve su contenido en ScrollView solo cuando desplazable es true', async () => {
    const { rerender } = await render(
      <ProveedorTema>
        <HojaInferior visible alCerrar={jest.fn()} etiquetaCerrar="Cerrar" testID="hoja-prueba">
          <Text>Contenido hoja</Text>
        </HojaInferior>
      </ProveedorTema>,
    );

    expect(screen.getByText('Contenido hoja')).toBeTruthy();
    expect(screen.queryByTestId('hoja-prueba-desplazable')).toBeNull();

    await rerender(
      <ProveedorTema>
        <HojaInferior
          visible
          desplazable
          alCerrar={jest.fn()}
          etiquetaCerrar="Cerrar"
          testID="hoja-prueba"
        >
          <Text>Contenido hoja</Text>
        </HojaInferior>
      </ProveedorTema>,
    );

    const scroll = screen.getByTestId('hoja-prueba-desplazable');
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  });
});
