// Lista de requisitos de una contraseña nueva (E4D.AF, D-114; Registro en D-116). Visible desde el
// inicio: cada requisito cumplido pasa a `colorExito` con una marca, y los pendientes llevan un
// círculo vacío, así que el estado no depende solo del color. Anuncia al lector de pantalla cada
// requisito que cambia de estado y cada fila lo dice con su propia etiqueta.
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';

import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

import { Icono } from './icono';

export interface RequisitoClave {
  id: string;
  texto: string;
  cumplido: boolean;
}

interface PropiedadesRequisitosClave {
  requisitos: readonly RequisitoClave[];
  // Sin anuncios cuando los campos se vacían por código (p. ej. tras guardar), no por la persona.
  silenciar?: boolean;
  testID?: string;
}

const TAMANO_INDICADOR = 20;
const TAMANO_CHECK = 12;

// Espacio que hay que dejar entre el campo enfocado y el teclado para que la lista de requisitos, que va
// justo debajo del campo, se vea completa mientras se escribe (la separación del formulario más las filas).
export function espacioParaRequisitos(cantidad: number): number {
  return espacios.espacio4 + cantidad * TAMANO_INDICADOR + (cantidad - 1) * espacios.espacio2;
}

const textoEstado = (requisito: RequisitoClave) =>
  requisito.cumplido
    ? textos.cambiarClave.requisitos.cumplido(requisito.texto)
    : textos.cambiarClave.requisitos.pendiente(requisito.texto);

export function RequisitosClave({
  requisitos,
  silenciar = false,
  testID = 'requisitos-clave',
}: PropiedadesRequisitosClave) {
  const { colores } = useTema();
  const anteriores = useRef<Record<string, boolean> | null>(null);

  useEffect(() => {
    const previos = anteriores.current;
    anteriores.current = Object.fromEntries(requisitos.map((r) => [r.id, r.cumplido]));
    if (!previos || silenciar) return;
    const cambios = requisitos.filter(
      (r) => previos[r.id] !== undefined && previos[r.id] !== r.cumplido,
    );
    if (cambios.length > 0) {
      AccessibilityInfo.announceForAccessibility(cambios.map(textoEstado).join('. '));
    }
  }, [requisitos, silenciar]);

  return (
    <View style={estilos.lista} testID={testID}>
      {requisitos.map((requisito) => (
        <View
          key={requisito.id}
          accessible
          accessibilityLabel={textoEstado(requisito)}
          style={estilos.fila}
          testID={`requisito-clave-${requisito.id}`}
        >
          <View
            style={[
              estilos.indicador,
              requisito.cumplido
                ? { backgroundColor: colores.colorExito }
                : { borderColor: colores.colorTextoSecundario, borderWidth: 1.5 },
            ]}
          >
            {requisito.cumplido ? (
              <Icono nombre="check" color={colores.colorFondo} tamano={TAMANO_CHECK} />
            ) : null}
          </View>
          <Text
            style={[
              requisito.cumplido ? tipografia.textoChicoFuerte : tipografia.textoChico,
              estilos.texto,
              { color: requisito.cumplido ? colores.colorExito : colores.colorTextoSecundario },
            ]}
          >
            {requisito.texto}
          </Text>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espacios.espacio2 },
  fila: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioCompacto },
  indicador: {
    alignItems: 'center',
    borderRadius: TAMANO_INDICADOR / 2,
    flexShrink: 0,
    height: TAMANO_INDICADOR,
    justifyContent: 'center',
    width: TAMANO_INDICADOR,
  },
  texto: { flex: 1, minWidth: 0 },
});
