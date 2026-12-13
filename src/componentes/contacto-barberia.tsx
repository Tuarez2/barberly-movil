// Botones "Llamar" y "WhatsApp" para hablar con la barbería cuando ya pasó el plazo de cancelar o
// cambiar la cita en línea (T8.29; RES-10, RES-11, RN-13). Sin teléfono no muestra nada; WhatsApp
// solo para celulares (+5939…).
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { espacios, useTema } from '@/tema';
import { textos } from '@/textos';
import { numeroParaLlamar, urlWhatsappBarberia } from '@/utilidades/contacto-barberia';

import { Aviso } from './aviso';
import { Boton } from './boton';
import { Icono } from './icono';

const t = textos.contactoBarberia;
const TAMANO_ICONO = 18;

export function tieneContactoBarberia(telefono: string): boolean {
  return numeroParaLlamar(telefono) !== null;
}

export function ContactoBarberia({
  telefono,
  ocultarLlamar = false,
}: {
  telefono: string;
  ocultarLlamar?: boolean;
}) {
  const { colores } = useTema();
  const [sinApp, setSinApp] = useState(false);
  const numero = numeroParaLlamar(telefono);
  const whatsapp = urlWhatsappBarberia(telefono);
  const mostrarLlamar = Boolean(numero) && !ocultarLlamar;
  if (!mostrarLlamar && !whatsapp) return null;

  const abrir = (url: string) => {
    setSinApp(false);
    Linking.openURL(url).catch(() => setSinApp(true));
  };

  return (
    <View style={estilos.contenedor} testID="contacto-barberia">
      <View style={estilos.fila}>
        {mostrarLlamar && numero ? (
          <View style={estilos.accion}>
            <Boton
              etiqueta={t.llamar}
              tipo="secundario"
              iconoIzquierdo={
                <Icono nombre="telefono" color={colores.colorTinta} tamano={TAMANO_ICONO} />
              }
              alPresionar={() => abrir(`tel:${numero}`)}
              testID="boton-llamar"
            />
          </View>
        ) : null}
        {whatsapp ? (
          <View style={estilos.accion}>
            <Boton
              etiqueta={t.whatsapp}
              tipo="secundario"
              iconoIzquierdo={
                <Icono nombre="mensaje" color={colores.colorTinta} tamano={TAMANO_ICONO} />
              }
              alPresionar={() => abrir(whatsapp)}
              testID="boton-whatsapp"
            />
          </View>
        ) : null}
      </View>
      {sinApp ? (
        <Aviso tipo="informacion" mensaje={t.sinApp} testID="aviso-sin-app-contacto" />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { gap: espacios.espacio3 },
  fila: { flexDirection: 'row', gap: espacios.espacio3 },
  accion: { flex: 1 },
});
