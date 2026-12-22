// T10.151 (D-56, D-114): cada contacto se valida de forma independiente.
import { canalesSoporte } from '@/utilidades/soporte';

const correoOriginal = process.env.EXPO_PUBLIC_SOPORTE_CORREO;
const whatsappOriginal = process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP;

beforeEach(() => {
  delete process.env.EXPO_PUBLIC_SOPORTE_CORREO;
  delete process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP;
});

afterAll(() => {
  if (correoOriginal !== undefined) process.env.EXPO_PUBLIC_SOPORTE_CORREO = correoOriginal;
  else delete process.env.EXPO_PUBLIC_SOPORTE_CORREO;
  if (whatsappOriginal !== undefined) process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = whatsappOriginal;
  else delete process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP;
});

it.each(['0991234567', '+593 99 123 4567', '593991234567'])(
  'normaliza %s como número ecuatoriano',
  (valor) => {
    process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = valor;
    expect(canalesSoporte().whatsapp).toEqual({
      destino: 'https://wa.me/593991234567',
      contacto: '593991234567',
    });
  },
);

it.each([
  ['https://wa.me/593991234567?text=Hola', '593991234567'],
  ['https://api.whatsapp.com/send?phone=%2B593991234567&text=Hola', '593991234567'],
  ['https://whatsapp.com/contact', 'https://whatsapp.com/contact'],
])('acepta %s y conserva un contacto seleccionable', (destino, contacto) => {
  process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = `  ${destino}  `;
  expect(canalesSoporte().whatsapp).toEqual({ destino, contacto });
});

it.each([
  '',
  '   ',
  'sin número',
  'http://wa.me/593991234567',
  'https://example.com/593991234567',
  'https://wa.me.sitio.com/593991234567',
  'https://wa.me@sitio.com',
  'https://usuario@wa.me/593991234567',
  'https://usuario:clave@wa.me/593991234567',
  'https://wa.me:443/593991234567',
  'https://wa.me:81/593991234567',
])('descarta el WhatsApp inválido %j e incluye un correo válido', (valor) => {
  process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = valor;
  process.env.EXPO_PUBLIC_SOPORTE_CORREO = '  soporte@example.com  ';
  expect(canalesSoporte()).toEqual({
    whatsapp: null,
    correo: {
      destino: 'mailto:soporte%40example.com?subject=Soporte%20Barlis',
      contacto: 'soporte@example.com',
    },
  });
});

it.each(['', '   ', 'soporte', 'soporte@@example.com'])(
  'descarta el correo %j y conserva WhatsApp',
  (valor) => {
    process.env.EXPO_PUBLIC_SOPORTE_CORREO = valor;
    process.env.EXPO_PUBLIC_SOPORTE_WHATSAPP = '0991234567';
    expect(canalesSoporte().correo).toBeNull();
    expect(canalesSoporte().whatsapp?.contacto).toBe('593991234567');
  },
);

it('devuelve ambos canales vacíos sin configuración', () => {
  expect(canalesSoporte()).toEqual({ correo: null, whatsapp: null });
});
