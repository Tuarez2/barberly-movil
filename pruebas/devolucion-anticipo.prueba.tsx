import { AccessibilityInfo } from 'react-native';
import { fireEvent, waitFor } from '@testing-library/react-native';

import { textos } from '@/textos';
import { pedir } from '@/api/cliente';
import type { Devolucion } from '@/api/contrato';
import { DevolucionAnticipo } from '@/componentes/devolucion-anticipo';

import { renderConConsultas } from './utilidades';

const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

jest.mock('@/api/cliente', () => ({ pedir: jest.fn() }));
jest.mock('@/api/conexion', () => ({ useEnLinea: () => true }));

const pedirSimulado = jest.mocked(pedir);

const marcada: Devolucion = {
  id: '318405a6-0da0-4a75-89d7-e89a99c0badc',
  citaId: '4b072952-d012-45f1-8e21-586902f9ba9c',
  iniciaEn: '2026-12-02T15:00:00.000Z',
  canceladaEn: '2026-12-01T15:00:00.000Z',
  monto: '4.00',
  estado: 'MARCADA',
  version: 3,
  cobradoEn: '2026-12-01T14:00:00.000Z',
  venceEn: '2026-12-09T04:59:59.999Z',
  responderHastaEn: '2026-12-08T15:00:00.000Z',
  politica: null,
  aceptadaEn: null,
  historial: [
    { estado: 'MARCADA', version: 3, fecha: '2026-12-01T15:00:00.000Z', comprobante: 'COMP-001' },
  ],
};

it.each([
  ['Lo recibí', true, 'RECIBIDA'],
  ['No lo recibí', false, 'RECLAMADA'],
] as const)(
  'D-91: %s responde al comprobante que se mostró',
  async (etiqueta, recibido, estado) => {
    let caso = marcada;
    pedirSimulado.mockImplementation(async (_ruta, opciones) => {
      if (opciones?.metodo === 'PATCH') caso = { ...marcada, estado, version: 4 };
      return { datos: caso };
    });
    const vista = await renderConConsultas(<DevolucionAnticipo citaId={marcada.citaId} />);
    expect(await vista.findByText(/COMP-001/)).toBeTruthy();
    await fireEvent.press(vista.getByRole('button', { name: etiqueta }));
    await waitFor(() =>
      expect(pedirSimulado).toHaveBeenCalledWith(`/citas/${marcada.citaId}/devolucion`, {
        metodo: 'PATCH',
        autenticado: true,
        cuerpo: { recibido, version: 3 },
      }),
    );
    await waitFor(() => expect(vista.queryByRole('button', { name: etiqueta })).toBeNull());
    // D-140: queda dicho que se registró.
    expect(anunciar).toHaveBeenCalledWith(
      recibido
        ? textos.confirmaciones.reembolsoRecibido
        : textos.confirmaciones.reembolsoNoRecibido,
    );
  },
);
