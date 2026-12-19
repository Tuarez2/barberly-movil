// Confirmación de una acción que no se puede deshacer, que avisa a otra persona o que borra datos
// (D-105). Hoja inferior con título, texto, el botón principal que nombra la acción («Marcar
// ausente», «Salir de la lista»; nunca «Sí» ni «Aceptar») y «Volver» o «Cancelar». El tono
// destructivo solo se usa cuando la acción borra o pierde algo. La carga y el error se ven dentro
// de la hoja, y el botón no admite un segundo toque mientras la acción sigue en curso.
import { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { espacios, tipografia, useTema } from '@/tema';

export interface IdentificadoresHojaConfirmar {
  texto: string;
  confirmar: string;
  cancelar: string;
  error: string;
}

interface PropiedadesHojaConfirmar {
  visible: boolean;
  // «Marcar *ausente.*»: la segunda parte va destacada.
  titulo: readonly [string, string];
  texto: string;
  etiquetaConfirmar: string;
  // «Volver» o «Cancelar»; también es lo que lee el lector de pantalla en el velo.
  etiquetaCancelar: string;
  // Devuelve la promesa de la acción (mutateAsync) para que el botón no admita otro toque hasta que termine.
  alConfirmar: () => unknown;
  alCerrar: () => void;
  // Solo si la acción borra o pierde algo.
  destructiva?: boolean;
  cargando?: boolean;
  error?: string | null;
  testID?: string;
  ids?: Partial<IdentificadoresHojaConfirmar>;
}

export function HojaConfirmar({
  visible,
  titulo,
  texto,
  etiquetaConfirmar,
  etiquetaCancelar,
  alConfirmar,
  alCerrar,
  destructiva = false,
  cargando = false,
  error = null,
  testID = 'hoja-confirmar',
  ids,
}: PropiedadesHojaConfirmar) {
  const { colores } = useTema();
  // Freno síncrono: isPending llega un render tarde.
  const enviando = useRef(false);

  const identificadores: IdentificadoresHojaConfirmar = {
    texto: ids?.texto ?? `${testID}-texto`,
    confirmar: ids?.confirmar ?? `${testID}-confirmar`,
    cancelar: ids?.cancelar ?? `${testID}-cancelar`,
    error: ids?.error ?? `${testID}-error`,
  };

  const cerrar = () => {
    if (!cargando && !enviando.current) alCerrar();
  };

  const confirmar = async () => {
    if (cargando || enviando.current) return;
    enviando.current = true;
    try {
      await alConfirmar();
    } finally {
      enviando.current = false;
    }
  };

  return (
    <HojaInferior
      visible={visible}
      alCerrar={cerrar}
      etiquetaCerrar={etiquetaCancelar}
      testID={testID}
    >
      <View style={estilos.contenido}>
        <TituloDestacado
          tramos={[titulo[0], { texto: titulo[1] }]}
          estilo={tipografia.tituloHoja}
        />
        <Text
          style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
          testID={identificadores.texto}
        >
          {texto}
        </Text>
        {error ? <Aviso mensaje={error} testID={identificadores.error} /> : null}
        <Boton
          etiqueta={etiquetaConfirmar}
          tipo={destructiva ? 'peligro' : 'primario'}
          cargando={cargando}
          alPresionar={() => void confirmar()}
          testID={identificadores.confirmar}
        />
        <Boton
          etiqueta={etiquetaCancelar}
          tipo="secundario"
          deshabilitado={cargando}
          alPresionar={cerrar}
          testID={identificadores.cancelar}
        />
      </View>
    </HojaInferior>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espacios.espacio4 },
});
