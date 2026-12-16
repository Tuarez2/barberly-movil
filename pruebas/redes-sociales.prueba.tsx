import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { EnlacesRedesSociales } from '@/componentes/enlaces-redes-sociales';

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
