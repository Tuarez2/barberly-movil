import { fireEvent, render, screen } from '@testing-library/react-native';
import { processColor } from 'react-native';

import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { Chip } from '@/componentes/chip';
import { EsqueletoFilaBarberia, FilaBarberia } from '@/componentes/fila-barberia';
import { COLORES_GOOGLE, IconoGoogle } from '@/componentes/icono-google';

let mockReducir = false;
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReducir,
}));

describe('D-26: componentes base', () => {
  it('Boton llama a alPresionar', async () => {
    const alPresionar = jest.fn();
    await render(<Boton etiqueta="Confirmar cita" alPresionar={alPresionar} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar cita' }));

    expect(alPresionar).toHaveBeenCalledTimes(1);
  });

  it('Boton cargando no se puede presionar y anuncia que esta ocupado', async () => {
    const alPresionar = jest.fn();
    await render(<Boton etiqueta="Entrar" cargando alPresionar={alPresionar} />);

    const boton = screen.getByRole('button', { name: 'Entrar' });
    await fireEvent.press(boton);

    expect(alPresionar).not.toHaveBeenCalled();
    expect(boton.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
  });

  it('Boton con unaLinea trunca en una sola línea al final sin achicar la fuente', async () => {
    await render(<Boton etiqueta="Cambiar hora" unaLinea alPresionar={jest.fn()} />);

    const texto = screen.getByText('Cambiar hora');
    expect(texto.props.numberOfLines).toBe(1);
    expect(texto.props.ellipsizeMode).toBe('tail');
    expect(texto.props.adjustsFontSizeToFit).toBeUndefined();
  });

  it('T2: Boton muestra iconoIzquierdo y el logo de Google usa los cuatro colores oficiales', async () => {
    const vista = await render(
      <Boton
        etiqueta="Continuar con Google"
        tipo="secundario"
        iconoIzquierdo={<IconoGoogle />}
        alPresionar={jest.fn()}
      />,
    );

    expect(screen.getByTestId('icono-google', { includeHiddenElements: true })).toBeTruthy();
    const rellenos: unknown[] = [];
    const recorrer = (nodo: unknown) => {
      if (!nodo || typeof nodo !== 'object') return;
      if (Array.isArray(nodo)) {
        nodo.forEach(recorrer);
        return;
      }
      const elemento = nodo as {
        type?: unknown;
        props?: { fill?: { payload?: unknown } | string };
        children?: unknown;
      };
      if (elemento.type === 'RNSVGPath' && elemento.props?.fill) {
        const fill = elemento.props.fill;
        rellenos.push(typeof fill === 'string' ? fill : fill.payload);
      }
      if (elemento.children) recorrer(elemento.children);
    };
    recorrer(vista.toJSON());
    expect(rellenos).toEqual(Object.values(COLORES_GOOGLE).map((color) => processColor(color)));
  });

  it('CampoTexto muestra el error del campo', async () => {
    await render(<CampoTexto etiqueta="Correo" error="Escribe un correo válido" />);

    expect(screen.getByText('Escribe un correo válido')).toBeTruthy();
  });

  it('CampoTexto de clave permite mostrarla y ocultarla', async () => {
    await render(<CampoTexto etiqueta="Contraseña" esClave />);

    expect(screen.getByLabelText('Contraseña').props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(screen.getByLabelText('Contraseña').props.secureTextEntry).toBe(false);
  });

  it('Aviso de error se anuncia como alerta', async () => {
    await render(<Aviso mensaje="Correo o contraseña incorrectos." />);

    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('Chip anuncia si está seleccionado y llama a alPresionar', async () => {
    const alPresionar = jest.fn();
    await render(<Chip etiqueta="Abierta ahora" seleccionado alPresionar={alPresionar} />);

    const chip = screen.getByRole('button', { name: 'Abierta ahora' });
    await fireEvent.press(chip);

    expect(alPresionar).toHaveBeenCalledTimes(1);
    expect(chip.props.accessibilityState).toMatchObject({ selected: true });
  });

  it('D-26: con "reducir movimiento" la tarjeta y el esqueleto se muestran sin animar', async () => {
    mockReducir = true;
    const alPresionar = jest.fn();
    await render(
      <>
        <EsqueletoFilaBarberia />
        <FilaBarberia
          barberia={{
            id: 'b1',
            nombre: 'Clásica Norte',
            direccion: 'Av. Amazonas 100',
            urlPortada: null,
            abierta: true,
            visibleParaClientes: true,
            fechaRegresoEn: null,
            calificacionPromedio: '0.00',
            totalResenas: 0,
            esFavorita: false,
            distanciaKm: null,
            proximoHorarioHoy: null,
            abreEn: null,
            precioDesde: '8.00',
            zonaHoraria: 'America/Guayaquil',
          }}
          alPresionar={alPresionar}
        />
      </>,
    );

    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Clásica Norte, Abierta, Nueva, desde $8, Av. Amazonas 100',
      }),
    );

    expect(alPresionar).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('portada-vacia')).toBeTruthy();
    mockReducir = false;
  });
});
