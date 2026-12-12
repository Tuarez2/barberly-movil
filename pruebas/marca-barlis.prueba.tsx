// D-79 (E4B.O, T8.37): el nombre comercial es Barlis en todo lo que ve el usuario de la app.
import appConfig from '../app.json';
import { textos } from '@/textos';
import { textosLegal } from '@/textos/legal';

describe('D-79: nombre comercial Barlis en la app', () => {
  it('app.json muestra Barlis como nombre y en los avisos de permisos', () => {
    expect(appConfig.expo.name).toBe('Barlis');
    const plugins = JSON.stringify(appConfig.expo.plugins);
    expect(plugins).toContain('Barlis usa la cámara');
    expect(plugins).not.toContain('Barberly');
  });

  it('ningún texto visible de la app ni de sus términos dice Barberly', () => {
    const visibles = JSON.stringify(textos) + JSON.stringify(textosLegal);
    expect(visibles).not.toMatch(/barberly/i);
    expect(textos.marca).toBe('Barlis');
  });
});
