// Tarjeta de rol de Perfil Premium (E4D.AF, D-114). En el barbero va en latón suave; en el cliente,
// neutra, porque el único latón de su pantalla es «Tu última visita» (D-138).
// Toda la tarjeta es un solo botón (testID="boton-abrir-cambiar-rol"); «Cambiar» es visual.
import { StyleSheet, Text, View } from 'react-native';

import { PresionableAnimado, TonoPresion, usePresion } from '@/componentes/presion';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

export type PropiedadesTarjetaRol =
  | {
      esBarbero: true;
      nombreBarberia: string;
      alCambiar: () => void;
    }
  | {
      esBarbero: false;
      alCambiar: () => void;
    };

const ALFA_FONDO_LATON = 0.14;
const ALFA_BORDE_LATON = 0.45;
const ALTO_MINIMO = 64;

export function TarjetaRol(props: PropiedadesTarjetaRol) {
  const { colores } = useTema();
  const presion = usePresion();
  const t = textos.perfil.tarjetaRol;

  const titulo = props.esBarbero ? t.comoBarbero : t.comoCliente;
  const valor = props.esBarbero ? props.nombreBarberia : t.cliente;
  const etiquetaAccesible = props.esBarbero
    ? t.etiquetaBarbero(props.nombreBarberia)
    : t.etiquetaCliente;

  return (
    <PresionableAnimado
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesible}
      onPress={() => {
        haptica.toque();
        props.alCambiar();
      }}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      style={[
        estilos.tarjeta,
        {
          backgroundColor: props.esBarbero
            ? conAlfa(colores.colorAcento, ALFA_FONDO_LATON)
            : colores.colorSuperficie,
          borderColor: props.esBarbero
            ? conAlfa(colores.colorAcento, ALFA_BORDE_LATON)
            : colores.colorBorde,
        },
        presion.estilo,
      ]}
      testID="boton-abrir-cambiar-rol"
    >
      <TonoPresion presion={presion} radio={radios.radioOpcion} />
      <View style={estilos.textos}>
        <Text
          style={[
            tipografia.bloque,
            { color: props.esBarbero ? colores.colorAcentoTexto : colores.colorTextoSecundario },
          ]}
        >
          {titulo}
        </Text>
        <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>{valor}</Text>
      </View>
      <Text style={[tipografia.enlace, estilos.accion, { color: colores.colorTinta }]}>
        {t.cambiar}
      </Text>
    </PresionableAnimado>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    alignItems: 'center',
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: ALTO_MINIMO,
    overflow: 'hidden',
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioOpcion,
  },
  textos: {
    flex: 1,
    gap: espacios.espacio1,
    minWidth: 0,
  },
  accion: {
    flexShrink: 0,
    textDecorationLine: 'underline',
  },
});
