import { StyleSheet, Text, type TextStyle } from 'react-native';

import { tipografia, useTema } from '@/tema';
import { fuentes } from '@/tema/tipografia';

// Un tramo del título: texto plano, o en cursiva y, si se pide, en rojo barbero.
export type TramoTitulo = string | { texto: string; cursiva?: boolean; resaltado?: boolean };

interface PropiedadesTituloDestacado {
  tramos: readonly TramoTitulo[];
  estilo?: TextStyle;
  // Falso cuando `estilo` ya trae el tamaño con la escala de letra aplicada.
  allowFontScaling?: boolean;
  testID?: string;
}

// Título de pantalla de la App 2.0: Fraunces 32 con la palabra destacada en cursiva (por ejemplo,
// "Elige tu *servicio.*"). Se anuncia como encabezado con el texto completo.
export function TituloDestacado({
  tramos,
  estilo,
  allowFontScaling,
  testID,
}: PropiedadesTituloDestacado) {
  const { colores } = useTema();
  const textoCompleto = tramos
    .map((tramo) => (typeof tramo === 'string' ? tramo : tramo.texto))
    .join('');

  return (
    <Text
      accessibilityRole="header"
      accessibilityLabel={textoCompleto}
      allowFontScaling={allowFontScaling}
      style={[tipografia.tituloPantalla, { color: colores.colorTinta }, estilo]}
      testID={testID}
    >
      {tramos.map((tramo, indice) =>
        typeof tramo === 'string' ? (
          tramo
        ) : (
          <Text
            key={indice}
            style={[
              tramo.cursiva !== false && estilos.cursiva,
              tramo.resaltado && { color: colores.colorTextoPrimario },
            ]}
          >
            {tramo.texto}
          </Text>
        ),
      )}
    </Text>
  );
}

const estilos = StyleSheet.create({
  cursiva: { fontFamily: fuentes.fraunces600Cursiva },
});
