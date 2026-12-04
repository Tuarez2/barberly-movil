import { StyleSheet } from 'react-native';

import { textos } from '@/textos';
import { radios, tipografia, useTema } from '@/tema';

import { NavPestanas, type Pestana } from './nav-pestanas';

export type SeccionBarbero = 'hoy' | 'semana' | 'bloquear' | 'perfil';

const PESTANAS: readonly Pestana<SeccionBarbero>[] = [
  { seccion: 'hoy', etiqueta: textos.navegacion.hoy, icono: 'reloj' },
  { seccion: 'semana', etiqueta: textos.navegacion.semana, icono: 'calendario' },
  { seccion: 'bloquear', etiqueta: textos.navegacion.bloquear, icono: 'mas', esAccion: true },
  { seccion: 'perfil', etiqueta: textos.navegacion.perfil, icono: 'usuario' },
];

interface PropiedadesNavBarbero {
  seccion: Exclude<SeccionBarbero, 'bloquear'>;
  alElegir: (seccion: SeccionBarbero) => void;
  alReelegir?: (seccion: SeccionBarbero) => void;
}

// Navegación inferior del barbero (App 2.0, Figma 77:1022): barra clara con Hoy, Semana, Bloquear
// horario (acción) y Perfil.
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
      }}
      estiloPestana={estilos.pestana}
      estiloPestanaActiva={estilos.pestanaActiva}
      estiloTexto={tipografia.pestanaBarbero}
      colorActivo={colores.colorSobrePrimario}
      colorFondoActivo={colores.colorPrimario}
      colorInactivo={colores.colorTextoSecundario}
      testID="nav-barbero"
    />
  );
}

const estilos = StyleSheet.create({
  barra: {
    alignItems: 'center',
    alignSelf: 'center',
    borderRadius: radios.radioNav,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    padding: 8,
  },
  pestana: { borderRadius: radios.radioPestana, paddingHorizontal: 14, paddingVertical: 12 },
  pestanaActiva: { gap: 8, paddingLeft: 16, paddingRight: 18 },
});
