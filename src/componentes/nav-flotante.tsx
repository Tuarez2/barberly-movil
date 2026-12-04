import { StyleSheet } from 'react-native';

import { textos } from '@/textos';
import { espacios, radios, sombras, tipografia, useTema } from '@/tema';

import { NavPestanas, type Pestana } from './nav-pestanas';

export type SeccionCliente = 'explorar' | 'citas' | 'asesor' | 'perfil';

const PESTANAS: readonly Pestana<SeccionCliente>[] = [
  { seccion: 'explorar', etiqueta: textos.navegacion.explorar, icono: 'brujula' },
  { seccion: 'citas', etiqueta: textos.navegacion.citas, icono: 'calendario' },
  { seccion: 'asesor', etiqueta: textos.navegacion.asesor, icono: 'destello' },
  { seccion: 'perfil', etiqueta: textos.navegacion.perfil, icono: 'usuario' },
];

export const ALTO_NAV_FLOTANTE = 64;

interface PropiedadesNavFlotante {
  seccion: SeccionCliente;
  alElegir: (seccion: SeccionCliente) => void;
  alReelegir?: (seccion: SeccionCliente) => void;
}

// Navegación inferior flotante del cliente (App 2.0, Figma 70:842): barra de tinta y la pestaña
// activa en rojo barbero con su nombre.
export function NavFlotante({ seccion, alElegir, alReelegir }: PropiedadesNavFlotante) {
  const { colores } = useTema();
  return (
    <NavPestanas
      pestanas={PESTANAS}
      activa={seccion}
      alElegir={alElegir}
      alReelegir={alReelegir}
      etiqueta={textos.navegacion.etiqueta}
      estiloBarra={{
        ...estilos.barra,
        backgroundColor: colores.colorTinta,
        shadowColor: colores.colorTinta,
      }}
      estiloPestana={estilos.pestana}
      estiloPestanaActiva={estilos.pestanaActiva}
      estiloTexto={tipografia.pestana}
      colorActivo={colores.colorSobrePrimario}
      colorFondoActivo={colores.colorPrimario}
      colorInactivo={colores.colorFondo}
      testID="nav-flotante"
    />
  );
}

const estilos = StyleSheet.create({
  barra: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    flexDirection: 'row',
    height: ALTO_NAV_FLOTANTE,
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    ...sombras.sombraNav,
  },
  pestana: { borderRadius: radios.radioTotal, paddingHorizontal: 14, paddingVertical: 12 },
  pestanaActiva: { gap: espacios.espacioIcono },
});
