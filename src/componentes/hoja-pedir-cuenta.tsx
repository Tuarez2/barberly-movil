// D-115: hoja que pide crear la cuenta cuando quien explora sin sesión toca algo que la necesita
// (reservar, guardar favoritas, usar el asesor o ver sus citas). Reutiliza la hoja inferior.
import { StyleSheet, Text, View } from 'react-native';

import { Aviso, type TipoAviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { EnlaceDosTonos } from '@/componentes/enlace-dos-tonos';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { IconoGoogle } from '@/componentes/icono-google';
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
  alGoogle: () => void;
  // Google en curso: la hoja no se cierra y las otras acciones quedan deshabilitadas.
  cargandoGoogle?: boolean;
  // Fallo de Google, dentro de la hoja (la cancelación no deja aviso).
  avisoGoogle?: { tipo: TipoAviso; mensaje: string } | null;
  alCerrar: () => void;
  testID?: string;
}

// Orden (D-116): título y texto, «Crear cuenta» primario, «Continuar con Google» secundario y el
// enlace de dos tonos «¿Ya tienes cuenta? Inicia sesión». Sin «Ahora no»: se cierra tocando fuera,
// con atrás de Android o con el cierre accesible de HojaInferior.
export function HojaPedirCuenta({
  visible,
  accion,
  alCrearCuenta,
  alIniciarSesion,
  alGoogle,
  cargandoGoogle = false,
  avisoGoogle = null,
  alCerrar,
  testID = 'hoja-pedir-cuenta',
}: PropiedadesHojaPedirCuenta) {
  const { colores } = useTema();
  const t = textos.invitado;
  const [inicio, destacado] = t.titulos[accion];

  return (
    <HojaInferior
      visible={visible}
      alCerrar={cargandoGoogle ? () => undefined : alCerrar}
      etiquetaCerrar={t.cerrar}
      testID={testID}
    >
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
        {avisoGoogle ? (
          <Aviso
            tipo={avisoGoogle.tipo}
            mensaje={avisoGoogle.mensaje}
            testID={`${testID}-aviso-google`}
          />
        ) : null}
        <Boton
          etiqueta={t.crearCuenta}
          deshabilitado={cargandoGoogle}
          alPresionar={alCrearCuenta}
          testID={`${testID}-crear-cuenta`}
        />
        <Boton
          etiqueta={textos.bienvenida.google}
          tipo="secundario"
          iconoIzquierdo={<IconoGoogle />}
          cargando={cargandoGoogle}
          etiquetaEnCurso={textos.enCurso.entrando}
          alPresionar={alGoogle}
          testID={`${testID}-google`}
        />
        <EnlaceDosTonos
          pregunta={textos.registro.conCuentaPrefijo}
          accion={textos.registro.conCuentaAccion}
          deshabilitado={cargandoGoogle}
          alPresionar={alIniciarSesion}
          testID={`${testID}-iniciar-sesion`}
        />
      </View>
    </HojaInferior>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espacios.espacio4 },
});
