// Ayuda y preguntas frecuentes (E4B.E, D-56).
// Los canales de contacto (correo / WhatsApp) solo se muestran cuando su variable de entorno está
// configurada; nunca se inventan datos de contacto.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icono } from '@/componentes/icono';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import {
  abrirCorreoSoporte,
  abrirWhatsappSoporte,
  correoSoporte,
  urlWhatsappSoporte,
} from '@/utilidades/soporte';

const t = textos.ayuda;

export default function PantallaAyuda() {
  const { colores } = useTema();
  const [abierta, setAbierta] = useState<number | null>(0);
  const correo = correoSoporte();
  const whatsapp = urlWhatsappSoporte();
  const hayContacto = Boolean(correo || whatsapp);

  const alternar = (indice: number) => {
    haptica.toque();
    setAbierta((actual) => (actual === indice ? null : indice));
  };

  return (
    <PantallaFormulario titulo={t.titulo} subtitulo={t.subtitulo}>
      <View style={estilos.bloque}>
        <Text
          accessibilityRole="header"
          style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}
        >
          {t.preguntasTitulo}
        </Text>
        <View
          style={[
            estilos.tarjeta,
            { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          ]}
        >
          {t.preguntas.map((item, indice) => {
            const expandida = abierta === indice;
            return (
              <View
                key={item.pregunta}
                style={
                  indice > 0 ? { borderTopColor: colores.colorBorde, borderTopWidth: 1 } : undefined
                }
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={item.pregunta}
                  accessibilityState={{ expanded: expandida }}
                  onPress={() => alternar(indice)}
                  style={estilos.pregunta}
                  testID={`faq-pregunta-${indice}`}
                >
                  <Text
                    style={[
                      tipografia.cuerpoFuerte,
                      estilos.textoFlex,
                      { color: colores.colorTinta },
                    ]}
                  >
                    {item.pregunta}
                  </Text>
                  <Icono
                    nombre={expandida ? 'arriba' : 'abajo'}
                    color={colores.colorTextoSecundario}
                    tamano={20}
                  />
                </Pressable>
                {expandida ? (
                  <View style={estilos.respuesta} testID={`faq-respuesta-${indice}`}>
                    <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                      {item.respuesta}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>

      {hayContacto ? (
        <View style={estilos.bloque} testID="seccion-contacto-ayuda">
          <Text
            accessibilityRole="header"
            style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}
          >
            {t.contactoTitulo}
          </Text>
          <View
            style={[
              estilos.tarjeta,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
          >
            {correo ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t.escribirCorreo}
                accessibilityHint={correo}
                onPress={() => {
                  haptica.toque();
                  void abrirCorreoSoporte();
                }}
                style={estilos.filaContacto}
                testID="boton-soporte-correo"
              >
                <Icono nombre="correo" color={colores.colorTinta} tamano={20} />
                <View style={estilos.textoFlex}>
                  <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                    {t.escribirCorreo}
                  </Text>
                  <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                    {correo}
                  </Text>
                </View>
                <Icono nombre="enlaceExterno" color={colores.colorTextoSecundario} tamano={18} />
              </Pressable>
            ) : null}
            {whatsapp ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t.escribirWhatsapp}
                onPress={() => {
                  haptica.toque();
                  void abrirWhatsappSoporte();
                }}
                style={[
                  estilos.filaContacto,
                  correo ? { borderTopColor: colores.colorBorde, borderTopWidth: 1 } : undefined,
                ]}
                testID="boton-soporte-whatsapp"
              >
                <Icono nombre="mensaje" color={colores.colorTinta} tamano={20} />
                <Text
                  style={[
                    tipografia.cuerpoFuerte,
                    estilos.textoFlex,
                    { color: colores.colorTinta },
                  ]}
                >
                  {t.escribirWhatsapp}
                </Text>
                <Icono nombre="enlaceExterno" color={colores.colorTextoSecundario} tamano={18} />
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacios.espacio2 },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pregunta: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  respuesta: {
    paddingBottom: espacios.espacio4,
    paddingHorizontal: espacios.espacio4,
  },
  filaContacto: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: 56,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  textoFlex: { flex: 1 },
});
