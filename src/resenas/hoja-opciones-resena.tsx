// Menú de tu reseña (D-125): «Editar reseña» solo dentro del plazo y «Eliminar reseña» siempre.
import { Text } from 'react-native';

import { FilaOpcion } from '@/componentes/fila-opcion';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { textos } from '@/textos';
import { tipografia, useTema } from '@/tema';

interface PropiedadesHojaOpcionesResena {
  visible: boolean;
  // Se decide al abrir la hoja: si el plazo vence con ella abierta, lo maneja la pantalla de reseñar.
  editable: boolean;
  alEditar: () => void;
  alEliminar: () => void;
  alCerrar: () => void;
  // Cuando la hoja ya terminó de bajar.
  alCerrada: () => void;
}

export function HojaOpcionesResena({
  visible,
  editable,
  alEditar,
  alEliminar,
  alCerrar,
  alCerrada,
}: PropiedadesHojaOpcionesResena) {
  const { colores } = useTema();
  const t = textos.resenasDetalle;

  return (
    <HojaInferior
      visible={visible}
      alCerrar={alCerrar}
      alCerrada={alCerrada}
      etiquetaCerrar={t.cerrarOpciones}
      testID="hoja-opciones-resena"
    >
      <Text
        accessibilityRole="header"
        style={[tipografia.tituloHoja, { color: colores.colorTinta }]}
        testID="titulo-opciones-resena"
      >
        {t.opciones}
      </Text>
      {editable ? (
        <FilaOpcion
          primera
          icono="lapiz"
          etiqueta={t.editar}
          alPresionar={alEditar}
          testID="opcion-editar-resena"
        />
      ) : null}
      <FilaOpcion
        primera={!editable}
        icono="basura"
        etiqueta={t.eliminar}
        peligro
        alPresionar={alEliminar}
        testID="opcion-eliminar-resena"
      />
    </HojaInferior>
  );
}
