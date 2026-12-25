import { Image } from 'expo-image';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { useCitaPersonal } from '@/api/citas';
import { urlArchivo } from '@/api/cliente';
import type { CitaAgenda } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Tarjeta } from '@/componentes/tarjeta';
import { TextoConReloj } from '@/componentes/texto-con-reloj';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { numeroParaLlamar } from '@/utilidades/contacto-barberia';

import { cuentaRegresivaAgenda, puedeCerrarCita, relojRegresivo } from './acciones-cita';
import { proximaCita, useAhora } from './agenda';

const t = textos.agenda.premium;

interface Acciones {
  alCompletar: (cita: CitaAgenda) => void;
  alVerFicha: (cita: CitaAgenda) => void;
  enLinea: boolean;
}

export function CitaDelMomento({ citas, ...acciones }: Acciones & { citas: CitaAgenda[] }) {
  const ahora = useAhora(1000);
  const destacada = proximaCita(citas, ahora);
  const cita = citas.find((elemento) => elemento.id === destacada?.id);
  return cita ? (
    <TarjetaCitaDelMomento key={cita.id} cita={cita} ahora={ahora} {...acciones} />
  ) : null;
}

function TarjetaCitaDelMomento({
  cita,
  ahora,
  alCompletar,
  alVerFicha,
  enLinea,
}: Acciones & {
  cita: CitaAgenda;
  ahora: Date;
}) {
  const { colores } = useTema();
  const detalle = useCitaPersonal(cita.id);
  const [fotoFallida, setFotoFallida] = useState<string | null>(null);
  const [errorLlamada, setErrorLlamada] = useState(false);
  const foto = detalle.data?.urlFotoReferencia;
  const telefono = numeroParaLlamar(cita.cliente.telefono ?? '');
  const cuenta = cuentaRegresivaAgenda(cita, ahora);
  const reloj = relojRegresivo(cuenta.segundos);

  return (
    <Tarjeta estilo={estilos.tarjeta} testID="cita-del-momento">
      <View style={estilos.cabecera}>
        <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
          {cuenta.enCurso ? t.ahora : t.siguiente}
        </Text>
        <TextoConReloj
          frase={cuenta.enCurso ? t.restante : t.empiezaEn}
          reloj={reloj}
          estilo={[tipografia.hora, { color: colores.colorTinta }]}
          testID="cuenta-regresiva-agenda"
        />
      </View>
      <View style={estilos.cuerpo}>
        <View style={estilos.datos}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloCita, { color: colores.colorTinta }]}
          >
            {cita.cliente.nombre?.trim() || textos.agenda.cliente}
          </Text>
          <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
            {cita.servicio.nombre}
          </Text>
        </View>
        {foto && foto !== fotoFallida ? (
          <Image
            source={{ uri: urlArchivo(foto) }}
            cachePolicy="memory"
            contentFit="cover"
            style={estilos.foto}
            alt={textos.fotoReferencia.titulo}
            onError={() => setFotoFallida(foto)}
            testID="referencia-cita-del-momento"
          />
        ) : null}
      </View>
      <View style={estilos.acciones}>
        <Boton
          etiqueta={t.completar}
          deshabilitado={!enLinea || !puedeCerrarCita(cita, ahora)}
          alPresionar={() => alCompletar(cita)}
        />
        <Boton
          etiqueta={t.llamar}
          tipo="secundario"
          deshabilitado={!telefono}
          alPresionar={() => {
            setErrorLlamada(false);
            if (telefono)
              void Linking.openURL(`tel:${telefono}`).catch(() => setErrorLlamada(true));
          }}
        />
        <Boton etiqueta={t.ficha} tipo="secundario" alPresionar={() => alVerFicha(cita)} />
      </View>
      {errorLlamada ? <Aviso tipo="informacion" mensaje={t.sinMarcador} /> : null}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: espacios.espacio3 },
  cabecera: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: espacios.espacio2,
  },
  cuerpo: { flexDirection: 'row', alignItems: 'center', gap: espacios.espacio3 },
  datos: { flex: 1, minWidth: 0 },
  foto: {
    width: espacios.espacio7 + espacios.espacio5,
    aspectRatio: 1,
    borderRadius: radios.radioTarjeta,
  },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
});
