// E4D.BI (D-142, T10.307): la espera a pantalla completa habla de la agenda solo al barbero.
import { render, screen } from '@testing-library/react-native';

import { PantallaCarga } from '@/componentes/pantalla-carga';
import { textos } from '@/textos';

describe('D-142: texto de la pantalla de carga', () => {
  it('por defecto (cliente y asesor) dice «Un momento…»', async () => {
    await render(<PantallaCarga />);

    expect(screen.getByText('Un momento…')).toBeTruthy();
    expect(screen.queryByText('Preparando tu agenda')).toBeNull();
    expect(screen.getByLabelText('Un momento…')).toBeTruthy();
  });

  it('en el barbero sigue «Preparando tu agenda»', async () => {
    await render(<PantallaCarga mensaje={textos.cargaAgenda} />);

    expect(screen.getByText('Preparando tu agenda')).toBeTruthy();
  });
});
