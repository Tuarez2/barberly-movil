import { StyleSheet } from 'react-native';

import { textos } from '@/textos';
import { colores as paleta, conAlfa, espacios, radios, sombras, useTema } from '@/tema';

import { NavPestanas, type Pestana } from './nav-pestanas';

export type SeccionCliente = 'explorar' | 'citas' | 'asesor' | 'perfil';

const PESTANAS: readonly Pestana<SeccionCliente>[] = [
  { seccion: 'explorar', etiqueta: textos.navegacion.explorar, icono: 'brujula' },
  { seccion: 'citas', etiqueta: textos.navegacion.citas, icono: 'calendario' },
  { seccion: 'asesor', etiqueta: textos.navegacion.asesor, icono: 'destello' },
  { seccion: 'perfil', etiqueta: textos.navegacion.perfil, icono: 'usuario' },
];

export const ALTO_NAV_FLOTANTE = 68;
const ALFA_INACTIVO = 0.72;

interface PropiedadesNavFlotante {
  seccion: SeccionCliente;
  alElegir: (seccion: SeccionCliente) => void;
  alReelegir?: (seccion: SeccionCliente) => void;
  enExplorar?: boolean;
}

// Navegación inferior flotante del cliente (App 2.0, Figma 70:842): ancho fijo en tinta con ícono
// y etiqueta siempre visibles; la pestaña activa resalta el ícono con píldora primaria.
export function NavFlotante({
  seccion,
  alElegir,
  alReelegir,
  enExplorar = false,
}: PropiedadesNavFlotante) {
  const { colores } = useTema();
  const oscuro = paleta.oscuro;
  return (
    <NavPestanas
      pestanas={PESTANAS}
      activa={seccion}
      alElegir={alElegir}
      alReelegir={alReelegir}
      etiqueta={textos.navegacion.etiqueta}
      estiloBarra={{
        ...estilos.barra,
        ...(enExplorar
          ? estilos.barraExplorar
          : {
              backgroundColor: colores.colorTinta,
              shadowColor: colores.colorTinta,
            }),
      }}
      colorIconoActivo={enExplorar ? oscuro.colorSobrePrimario : colores.colorSobrePrimario}
      colorTextoActivo={enExplorar ? oscuro.colorTextoPrimario : colores.colorFondo}
      colorFondoActivo={enExplorar ? oscuro.colorPrimario : colores.colorPrimario}
      colorInactivo={
        enExplorar ? oscuro.colorTextoSecundario : conAlfa(colores.colorFondo, ALFA_INACTIVO)
      }
      testID="nav-flotante"
    />
  );
}

const estilos = StyleSheet.create({
  barra: {
    borderRadius: radios.radioNav,
    height: ALTO_NAV_FLOTANTE,
    paddingHorizontal: espacios.espacio2,
    ...sombras.sombraNav,
  },
  barraExplorar: {
    backgroundColor: paleta.oscuro.colorFondo,
    borderColor: paleta.oscuro.colorBorde,
    borderWidth: 1,
    shadowColor: paleta.oscuro.colorVelo,
  },
});
