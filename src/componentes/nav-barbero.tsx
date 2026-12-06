import { StyleSheet } from 'react-native';

import { textos } from '@/textos';
import { espacios, radios, sombras, useTema } from '@/tema';

import { NavPestanas, type Pestana } from './nav-pestanas';

export type SeccionBarbero = 'hoy' | 'semana' | 'bloquear' | 'perfil';

const PESTANAS: readonly Pestana<SeccionBarbero>[] = [
  { seccion: 'hoy', etiqueta: textos.navegacion.hoy, icono: 'reloj' },
  { seccion: 'semana', etiqueta: textos.navegacion.semana, icono: 'calendario' },
  {
    seccion: 'bloquear',
    etiqueta: textos.navegacion.bloquear,
    etiquetaCorta: textos.navegacion.bloquearCorto,
    icono: 'mas',
    esAccion: true,
  },
  { seccion: 'perfil', etiqueta: textos.navegacion.perfil, icono: 'usuario' },
];

export const ALTO_NAV_BARBERO = 68;

interface PropiedadesNavBarbero {
  seccion: Exclude<SeccionBarbero, 'bloquear'>;
  alElegir: (seccion: SeccionBarbero) => void;
  alReelegir?: (seccion: SeccionBarbero) => void;
}

// Navegación inferior del barbero (App 2.0, Figma 77:1022): barra clara de ancho fijo con Hoy,
// Semana, Bloquear horario (acción) y Perfil.
export function NavBarbero({ seccion, alElegir, alReelegir }: PropiedadesNavBarbero) {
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
        backgroundColor: colores.colorSuperficie,
        borderColor: colores.colorBorde,
        shadowColor: colores.colorTinta,
      }}
      colorIconoActivo={colores.colorSobrePrimario}
      colorTextoActivo={colores.colorTinta}
      colorFondoActivo={colores.colorPrimario}
      colorInactivo={colores.colorTextoSecundario}
      testID="nav-barbero"
    />
  );
}

const estilos = StyleSheet.create({
  barra: {
    borderRadius: radios.radioNav,
    borderWidth: 1,
    height: ALTO_NAV_BARBERO,
    paddingHorizontal: espacios.espacio2,
    ...sombras.sombraNav,
  },
});
