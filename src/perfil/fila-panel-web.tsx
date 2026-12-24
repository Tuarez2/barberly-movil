// Fila abierta del panel web en Perfil Premium (E4D.AF, D-114).
// Sin tarjeta; respeta los 6 casos (no propietario, propietario de una, propietario de varias; con
// y sin URL del panel) y preserva el orden de barberías que entrega la API (D-18).
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { MembresiaUsuario } from '@/api/contrato';
import { Icono } from '@/componentes/icono';
import { espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

export interface PropiedadesFilaPanelWeb {
  membresias: readonly MembresiaUsuario[];
  hayPanel: boolean;
  alAbrirPanel: () => void;
}

const TAMANO_ICONO = 22;
const TAMANO_EXTERNO = 18;
const ALTO_MINIMO = 48;

export function muestraFilaPanelWeb(
  membresias: readonly MembresiaUsuario[],
  hayPanel: boolean,
): boolean {
  return hayPanel || membresias.some((membresia) => membresia.rol === 'PROPIETARIO');
}

export function FilaPanelWeb({ membresias, hayPanel, alAbrirPanel }: PropiedadesFilaPanelWeb) {
  const { colores } = useTema();
  const t = textos.perfil;
  // D-18: se conserva exactamente el orden en que entrega las membresías la API.
  const barberiasPropias = membresias.filter((membresia) => membresia.rol === 'PROPIETARIO');
  const esPropietario = barberiasPropias.length > 0;

  if (!esPropietario && !hayPanel) return null;

  const nombresPropios = barberiasPropias.map((membresia) => membresia.barberia.nombre);
  let titulo: string;
  let subtitulo: string | null;

  if (!esPropietario) {
    titulo = t.tengoBarberiaTitulo;
    subtitulo = t.tengoBarberiaTexto;
  } else if (nombresPropios.length === 1) {
    const nombre = nombresPropios[0]!;
    titulo = hayPanel ? t.panelWeb.administraUna(nombre) : nombre;
    subtitulo = hayPanel ? t.tengoBarberiaTexto : null;
  } else {
    titulo = t.panelWeb.variasTitulo;
    subtitulo = nombresPropios.join(' · ');
  }

  const contenido = (
    <>
      <Icono nombre="tienda" color={colores.colorTextoSecundario} tamano={TAMANO_ICONO} />
      <View style={estilos.textos}>
        <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>{titulo}</Text>
        {subtitulo ? (
          <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
            {subtitulo}
          </Text>
        ) : null}
      </View>
      {hayPanel ? (
        <Icono
          nombre="enlaceExterno"
          color={colores.colorTextoSecundario}
          tamano={TAMANO_EXTERNO}
        />
      ) : null}
    </>
  );

  if (!hayPanel) {
    return (
      <View style={estilos.fila} testID="fila-barberias-propietario">
        {contenido}
      </View>
    );
  }

  const etiquetaAccesible = subtitulo ? `${titulo}. ${subtitulo}` : titulo;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={etiquetaAccesible}
      accessibilityHint={t.tengoBarberiaPista}
      onPress={() => {
        haptica.toque();
        alAbrirPanel();
      }}
      style={({ pressed }) => [estilos.fila, pressed && estilos.presionada]}
      testID="tarjeta-tengo-barberia"
    >
      {contenido}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: ALTO_MINIMO,
    paddingHorizontal: espacios.espacio1,
    paddingVertical: espacios.espacio2,
  },
  presionada: { opacity: 0.85 },
  textos: {
    flex: 1,
    gap: espacios.espacio1,
    minWidth: 0,
  },
});
