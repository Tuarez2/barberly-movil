// D-115: hoja que pide crear la cuenta cuando quien explora sin sesión toca algo que la necesita
// (reservar, guardar favoritas, usar el asesor o ver sus citas). Reutiliza la hoja inferior.
import { StyleSheet, Text, View } from 'react-native';

import { Boton } from '@/componentes/boton';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

export type AccionInvitado = keyof typeof textos.invitado.titulos;

interface PropiedadesHojaPedirCuenta {
  visible: boolean;
  // La acción que se intentó; decide el título. Se conserva mientras la hoja baja.
  accion: AccionInvitado;
  alCrearCuenta: () => void;
  alIniciarSesion: () => void;
  alCerrar: () => void;
  testID?: string;
}

export function HojaPedirCuenta({
  visible,
  accion,
  alCrearCuenta,
  alIniciarSesion,
  alCerrar,
  testID = 'hoja-pedir-cuenta',
}: PropiedadesHojaPedirCuenta) {
  const { colores } = useTema();
  const t = textos.invitado;
  const [inicio, destacado] = t.titulos[accion];

  return (
    <HojaInferior visible={visible} alCerrar={alCerrar} etiquetaCerrar={t.ahoraNo} testID={testID}>
      <View style={estilos.contenido}>
        <TituloDestacado
          tramos={[inicio, { texto: destacado }]}
          estilo={tipografia.tituloHoja}
          testID={`${testID}-titulo`}
        />
        <Text
          style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
          testID={`${testID}-texto`}
        >
          {t.texto}
        </Text>
        <Boton
          etiqueta={t.crearCuenta}
          alPresionar={alCrearCuenta}
          testID={`${testID}-crear-cuenta`}
        />
        <Boton
          etiqueta={t.iniciarSesion}
          tipo="secundario"
          alPresionar={alIniciarSesion}
          testID={`${testID}-iniciar-sesion`}
        />
        <Boton
          etiqueta={t.ahoraNo}
          tipo="texto"
          alPresionar={alCerrar}
          testID={`${testID}-ahora-no`}
        />
      </View>
    </HojaInferior>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espacios.espacio4 },
});
