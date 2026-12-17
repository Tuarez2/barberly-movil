import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { esquemaRedesSociales, REDES_SOCIALES, type RedesSociales } from '@/api/contrato';
import { textosRedesSociales as t } from '@/textos/redes-sociales';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono } from './icono';

export function EnlacesRedesSociales({
  redes,
  titulo = t.titulo,
  variante,
}: {
  redes: readonly (RedesSociales | undefined)[];
  titulo?: string;
  variante?: 'detalle-barberia';
}) {
  const { colores } = useTema();
  const [error, setError] = useState(false);
  const enDetalle = variante === 'detalle-barberia';
  const enlaces = redes.flatMap((datos) => {
    const validas = esquemaRedesSociales.safeParse(datos);
    if (!validas.success) return [];
    return REDES_SOCIALES.flatMap((red) => {
      const url = validas.data[red.id];
      return url && (!enDetalle || red.id !== 'youtube') ? [{ red, url }] : [];
    });
  });
  const disponibles = [...new Map(enlaces.map((enlace) => [enlace.url, enlace])).values()];
  if (disponibles.length === 0) return null;

  return (
    <View style={estilos.grupo}>
      {enDetalle ? null : (
        <Text style={[tipografia.detalleFuerte, { color: colores.colorTextoSecundario }]}>
          {titulo}
        </Text>
      )}
      <View style={[estilos.fila, enDetalle && estilos.filaDetalle]}>
        {disponibles.map(({ red, url }) => (
          <Pressable
            key={url}
            accessible
            accessibilityRole="link"
            accessibilityLabel={`${titulo} · ${red.nombre}`}
            onPress={() => {
              setError(false);
              haptica.toque();
              void Linking.openURL(url).catch(() => setError(true));
            }}
            style={({ pressed }) => [
              estilos.enlace,
              enDetalle && estilos.enlaceDetalle,
              {
                backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
                borderColor: colores.colorBorde,
              },
            ]}
          >
            <Icono
              nombre={red.id}
              color={colores.colorTinta}
              relleno={enDetalle && red.id !== 'instagram' ? colores.colorTinta : undefined}
              tamano={18}
            />
            <Text
              style={[
                tipografia.ayudaFuerte,
                enDetalle && estilos.textoDetalle,
                { color: colores.colorTinta },
              ]}
            >
              {red.nombre}
            </Text>
          </Pressable>
        ))}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[tipografia.ayuda, { color: colores.colorError }]}>
          {t.errorEnlace}
        </Text>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espacios.espacio2 },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
  filaDetalle: { flexWrap: 'nowrap' },
  enlace: {
    minHeight: espacios.espacio7,
    borderWidth: 1,
    borderRadius: radios.radioTotal,
    paddingHorizontal: espacios.espacio3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacios.espacioIcono,
  },
  enlaceDetalle: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    flexDirection: 'column',
    paddingHorizontal: espacios.espacio1,
    paddingVertical: espacios.espacio2,
    borderRadius: radios.radioBoton,
  },
  textoDetalle: { textAlign: 'center' },
});
