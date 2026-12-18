// Notas y foto de referencia de una cita en una sola tarjeta (72:590, D-101). La foto solo con la cita
// activa (RES-14, RN-31); sin notas y sin cita activa no hay tarjeta.
import { StyleSheet, Text } from 'react-native';

import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';

import { FotoReferenciaGuardada } from './foto-referencia-cita';
import { Tarjeta } from './tarjeta';

export function ParaTuBarbero({
  citaId,
  notas,
  conFoto,
  urlFoto,
}: {
  citaId: string;
  notas: string | null;
  conFoto: boolean;
  urlFoto: string | null | undefined;
}) {
  const { colores } = useTema();
  if (!notas && !conFoto) return null;

  return (
    <Tarjeta estilo={estilos.tarjeta} testID="tarjeta-para-tu-barbero">
      <Text
        accessibilityRole="header"
        style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}
      >
        {textos.detalleCita.paraTuBarbero}
      </Text>
      {notas ? (
        <Text style={[tipografia.textoChico, { color: colores.colorTinta }]}>{notas}</Text>
      ) : null}
      {conFoto ? <FotoReferenciaGuardada citaId={citaId} url={urlFoto} sinMarco /> : null}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { borderRadius: radios.radioOpcion, gap: espacios.espacioCompacto },
});
