// D-139: las formas en que se pega o escribe un celular en los cuatro campos de la app.
import { fireEvent, screen } from '@testing-library/react-native';

const VARIANTES = [
  '0991234567',
  '991234567',
  '593991234567',
  '+593991234567',
  '5930991234567',
  '+5930991234567',
  '00593991234567',
  '099-123-4567',
  '(+593) 99 123 4567',
];

export async function comprobarCampoCelular(testID: string) {
  const valor = () => screen.getByTestId(testID).props.value as string;
  const escribir = (texto: string) => fireEvent.changeText(screen.getByTestId(testID), texto);

  // Sin maxLength nativo: cortaria lo pegado antes de limpiarlo.
  expect(screen.getByTestId(testID).props.maxLength).toBeUndefined();
  for (const variante of VARIANTES) {
    await escribir(variante);
    expect(valor()).toBe('0991234567');
    // Borrar un digito despues de completarlo no lo vuelve a armar.
    await escribir('099123456');
    expect(valor()).toBe('099123456');

    await escribir('');
    for (const caracter of variante) await escribir(valor() + caracter);
    expect(valor()).toBe('0991234567');
  }
}
