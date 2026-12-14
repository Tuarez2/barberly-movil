// Chip pequeño de marca del cliente en la agenda del barbero (E4D.G, T10.30, D-82).
// Usa solo tokens existentes (§2); "Ausencias" usa tono aviso (nunca el rojo del botón principal).
import { StyleSheet, Text, View } from 'react-native';

import type { MarcaCliente } from '@/api/contrato';
import { textos } from '@/textos';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';

const ALFA_FONDO = 0.14;
const ALFA_BORDE = 0.45;
const ALFA_VOLVIO = 0.08;

interface PropiedadesMarcaClienteChip {
  marca: MarcaCliente | null | undefined;
  testID?: string;
}

export function MarcaClienteChip({ marca, testID }: PropiedadesMarcaClienteChip) {
  const { colores } = useTema();
  if (!marca) return null;

  const etiqueta = textos.agenda.marcasCliente[marca];
  const paleta =
    marca === 'AUSENCIAS'
      ? {
          fondo: conAlfa(colores.colorAviso, ALFA_FONDO),
          borde: conAlfa(colores.colorAviso, ALFA_BORDE),
          texto: colores.colorAviso,
        }
      : marca === 'FRECUENTE'
        ? {
            fondo: conAlfa(colores.colorExito, ALFA_FONDO),
            borde: conAlfa(colores.colorExito, ALFA_BORDE),
            texto: colores.colorExito,
          }
        : marca === 'PRIMERA_VISITA'
          ? {
              fondo: conAlfa(colores.colorAcento, ALFA_FONDO),
              borde: conAlfa(colores.colorAcento, ALFA_BORDE),
              texto: colores.colorAcentoTexto,
            }
          : {
              fondo: conAlfa(colores.colorTinta, ALFA_VOLVIO),
              borde: colores.colorBorde,
              texto: colores.colorTinta,
            };

  return (
    <View
      style={[estilos.chip, { backgroundColor: paleta.fondo, borderColor: paleta.borde }]}
      testID={testID ?? `marca-cliente-${marca.toLowerCase()}`}
    >
      <Text numberOfLines={1} style={[tipografia.bloqueFecha, { color: paleta.texto }]}>
        {etiqueta}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    paddingHorizontal: espacios.espacio2,
    paddingVertical: espacios.espacio1,
  },
});
