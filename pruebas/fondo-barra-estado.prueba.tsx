// E4D.AC (D-100, D-111, T10.127): franja sólida FondoBarraEstado en pantallas con desplazamiento.
import { render, screen } from '@testing-library/react-native';

import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { colores, ForzarModo, ProveedorTema } from '@/tema';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 32, right: 0, bottom: 16, left: 0 }),
}));

interface ModuloFs {
  readFileSync: (ruta: string, codificacion: 'utf8') => string;
}

interface ModuloPath {
  join: (...partes: string[]) => string;
}

declare const process: { cwd: () => string };

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('node:fs') as ModuloFs;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('node:path') as ModuloPath;

const RAIZ = process.cwd();

const PANTALLAS_CON_FONDO = [
  'src/reserva/pantalla-paso.tsx',
  'src/componentes/pantalla-formulario.tsx',
  'src/notificaciones/pantalla-notificaciones.tsx',
  'app/(cliente)/(pestanas)/explorar.tsx',
  'app/(cliente)/(pestanas)/citas.tsx',
  'app/(cliente)/(pestanas)/perfil.tsx',
  'app/(cliente)/barberias/index.tsx',
  'app/(cliente)/barberias/[id]/barberos/[perfilId]/index.tsx',
  'app/(cliente)/barberias/[id]/reserva/exito.tsx',
  'app/(cliente)/citas/[id]/reprogramar.tsx',
  'app/(cliente)/citas/[id]/resenar.tsx',
  'app/(cliente)/perfil/favoritas.tsx',
  'app/(cliente)/perfil/invitaciones.tsx',
  'app/(cliente)/perfil/lista-espera.tsx',
  'app/legal/[documento].tsx',
  'app/(barbero)/agenda/(pestanas)/semana.tsx',
  'app/(barbero)/agenda/bloquear.tsx',
  'app/(barbero)/agenda/citas-sin-cerrar.tsx',
  'app/(barbero)/agenda/citas/[id]/index.tsx',
  'app/(barbero)/agenda/citas/[id]/pago.tsx',
  'app/(barbero)/agenda/disponibilidad/index.tsx',
  'app/(barbero)/agenda/disponibilidad/[dia].tsx',
] as const;

const PANTALLAS_CON_PORTADA_EXCLUIDAS = [
  'app/(autenticacion)/bienvenida.tsx',
  'app/(cliente)/barberias/[id]/index.tsx',
] as const;

describe('E4D.AC (D-111, T10.127): FondoBarraEstado en pantallas con desplazamiento', () => {
  it('toma el alto del inset superior y el color de fondo del tema en claro y oscuro', async () => {
    const { rerender } = await render(
      <ProveedorTema>
        <ForzarModo modo="claro">
          <FondoBarraEstado />
        </ForzarModo>
      </ProveedorTema>,
    );

    const franjaClara = screen.getByTestId('fondo-barra-estado');
    expect(franjaClara.props.pointerEvents).toBe('none');
    expect(franjaClara.props.style).toEqual({
      backgroundColor: colores.claro.colorFondo,
      height: 32,
    });

    await rerender(
      <ProveedorTema>
        <ForzarModo modo="oscuro">
          <FondoBarraEstado />
        </ForzarModo>
      </ProveedorTema>,
    );

    const franjaOscura = screen.getByTestId('fondo-barra-estado');
    expect(franjaOscura.props.style).toEqual({
      backgroundColor: colores.oscuro.colorFondo,
      height: 32,
    });
  });

  it('todas las pantallas con desplazamiento auditadas montan FondoBarraEstado', () => {
    const faltantes = PANTALLAS_CON_FONDO.filter((relativa) => {
      const contenido = fs.readFileSync(path.join(RAIZ, relativa), 'utf8');
      return !contenido.includes('<FondoBarraEstado');
    });
    expect(faltantes).toEqual([]);
  });

  it('excluye las pantallas con portada detrás de la barra de estado', () => {
    const conFranjaIndebida = PANTALLAS_CON_PORTADA_EXCLUIDAS.filter((relativa) => {
      const contenido = fs.readFileSync(path.join(RAIZ, relativa), 'utf8');
      return contenido.includes('<FondoBarraEstado');
    });
    expect(conFranjaIndebida).toEqual([]);
  });
});
