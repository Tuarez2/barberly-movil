// "¿Cómo usarás Barlis?" (D-53): se muestra tras el primer registro hasta que el usuario elige una
// opción, aunque cierre la app (banderas locales por usuarioId en expo-secure-store; no guarda
// ningun rol en el servidor).
import { Redirect, useNavigation, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Boton } from '@/componentes/boton';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import type { NavegadorConReset } from '@/reserva/navegacion-reserva';
import { limpiarDestinoPendiente } from '@/sesion/destino-pendiente';
import { rearmarPilaRaiz } from '@/sesion/pila-raiz';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { abrirEnlacePanel, urlPanel } from '@/utilidades/panel-web';

const t = textos.comoUsaras;

interface OpcionUsoProps {
  icono: NombreIcono;
  titulo: string;
  descripcion: string;
  seleccionada?: boolean;
  alPresionar: () => void;
  testID: string;
}

function OpcionUso({
  icono,
  titulo,
  descripcion,
  seleccionada = false,
  alPresionar,
  testID,
}: OpcionUsoProps) {
  const { colores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${titulo}. ${descripcion}`}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={[
        estilos.tarjeta,
        {
          backgroundColor: colores.colorSuperficie,
          borderColor: seleccionada ? colores.colorPrimario : colores.colorBorde,
          borderWidth: seleccionada ? 2 : 1,
        },
      ]}
      testID={testID}
    >
      <View style={[estilos.burbuja, { backgroundColor: colores.colorFondo }]}>
        <Icono nombre={icono} color={colores.colorPrimario} tamano={22} />
      </View>
      <View style={estilos.textos}>
        <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>{titulo}</Text>
        <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
          {descripcion}
        </Text>
      </View>
      <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={20} />
    </Pressable>
  );
}

export default function ComoUsaras() {
  const router = useRouter();
  // useNavigation() es el Stack de (autenticacion); la pila raíz, donde quedan las pantallas del
  // invitado, es su padre (como en reserva/exito.tsx).
  const navegacionRaiz = useNavigation()?.getParent?.() as unknown as NavegadorConReset | undefined;
  const { colores } = useTema();
  const { estado, perfil, terminarEleccionUso } = useSesion();
  const [mostrarBarberia, setMostrarBarberia] = useState(false);
  const hayPanel = urlPanel() !== null;

  if (estado === 'sin-sesion') return <Redirect href="/bienvenida" />;
  if (!perfil) return <PantallaCarga />;

  const continuarA = async (destino: '/explorar' | '/(cliente)/perfil/invitaciones') => {
    await terminarEleccionUso(perfil.id);
    // D-115: «Quiero reservar» pasa por la entrada, que abre el destino guardado (un enlace, un QR o
    // la barbería desde la que se pidió la cuenta) y deja la pila sin pantallas del invitado.
    if (destino === '/explorar') {
      router.replace('/');
      return;
    }
    // «Soy barbero» no usa ese destino: no debe abrirse más tarde.
    limpiarDestinoPendiente();
    // D-116: siempre [Explorar, Invitaciones] (atrás va a Explorar), aunque (cliente) ya no esté
    // debajo; si el reset falla, un replace normal.
    if (
      rearmarPilaRaiz(navegacionRaiz, '(cliente)', [
        { name: '(pestanas)' },
        { name: 'perfil/invitaciones' },
      ])
    ) {
      return;
    }
    router.replace(destino);
  };

  return (
    <PantallaFormulario titulo={t.tituloPremium} subtitulo={t.subtitulo} ocultarVolver>
      <OpcionUso
        icono="calendario"
        titulo={t.reservarTitulo}
        descripcion={t.reservarDescripcion}
        alPresionar={() => void continuarA('/explorar')}
        testID="opcion-quiero-reservar"
      />
      <OpcionUso
        icono="tijera"
        titulo={t.barberoTitulo}
        descripcion={t.barberoDescripcion}
        alPresionar={() => void continuarA('/(cliente)/perfil/invitaciones')}
        testID="opcion-soy-barbero"
      />
      <OpcionUso
        icono="tienda"
        titulo={t.barberiaTitulo}
        descripcion={t.barberiaDescripcion}
        seleccionada={mostrarBarberia}
        alPresionar={() => setMostrarBarberia((actual) => !actual)}
        testID="opcion-tengo-barberia"
      />
      {mostrarBarberia ? (
        <View
          style={[
            estilos.panelCaja,
            { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          ]}
          testID="detalle-tengo-barberia"
        >
          <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
            {t.barberiaDetalle}
          </Text>
          {hayPanel ? (
            <Boton
              etiqueta={t.abrirPanel}
              alPresionar={() => void abrirEnlacePanel()}
              testID="boton-abrir-panel"
            />
          ) : null}
          <Boton
            etiqueta={t.reservarComoCliente}
            tipo="secundario"
            alPresionar={() => void continuarA('/explorar')}
            testID="boton-reservar-como-cliente"
          />
        </View>
      ) : null}
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: 80,
    padding: espacios.espacio4,
  },
  burbuja: {
    alignItems: 'center',
    borderRadius: radios.radioTicket,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  textos: { flex: 1, gap: espacios.espacio1 },
  panelCaja: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
});
