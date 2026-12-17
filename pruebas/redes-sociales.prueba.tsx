import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { EnlacesRedesSociales } from '@/componentes/enlaces-redes-sociales';
import { Icono } from '@/componentes/icono';
import { colores, ForzarModo } from '@/tema';

jest.mock('@/componentes/icono', () => ({
  Icono: jest.fn(jest.requireActual('@/componentes/icono').Icono),
}));

it('muestra solo las redes configuradas y abre su URL (T10.55)', async () => {
  const instagram = 'https://instagram.com/barbero.ejemplo';
  const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  try {
    await render(
      <EnlacesRedesSociales redes={[{ instagram }, { facebook: 'https://ejemplo.test/falso' }]} />,
    );
    expect(screen.queryByRole('link', { name: /Facebook/ })).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: 'Redes sociales · Instagram' }));
    expect(abrir).toHaveBeenCalledWith(instagram);
  } finally {
    abrir.mockRestore();
  }
});

it.each(['claro', 'oscuro'] as const)(
  'T10.57: el detalle muestra las tres marcas disponibles con contraste en modo %s',
  async (modo) => {
    jest.mocked(Icono).mockClear();
    const abrir = jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValue(new Error('Enlace no disponible'));
    try {
      await render(
        <ForzarModo modo={modo}>
          <EnlacesRedesSociales
            variante="detalle-barberia"
            redes={[
              {
                instagram: 'https://instagram.com/barberia',
                facebook: 'https://facebook.com/barberia',
                tiktok: 'https://tiktok.com/@barberia',
                youtube: 'https://youtube.com/@barberia',
              },
            ]}
          />
        </ForzarModo>,
      );
      expect(screen.getAllByRole('link')).toHaveLength(3);
      expect(screen.queryByRole('link', { name: /YouTube/ })).toBeNull();
      expect(
        jest
          .mocked(Icono)
          .mock.calls.filter(([props]) => props.nombre === 'facebook' || props.nombre === 'tiktok')
          .map(([props]) => props.relleno),
      ).toEqual([colores[modo].colorTinta, colores[modo].colorTinta]);
      await fireEvent.press(screen.getByRole('link', { name: /TikTok/ }));
      expect(abrir).toHaveBeenCalledWith('https://tiktok.com/@barberia');
      expect(await screen.findByRole('alert')).toBeTruthy();
    } finally {
      abrir.mockRestore();
    }
  },
);
