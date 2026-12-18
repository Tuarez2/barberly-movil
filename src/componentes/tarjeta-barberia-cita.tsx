// Barbería de una cita en el detalle (72:590, D-101): la dirección a todo el ancho (el nombre ya va
// en el ticket) y debajo las acciones redondas, repartidas a lo ancho. El contacto es WhatsApp con un
// celular ecuatoriano y "Llamar" con un fijo u otro número; sin teléfono no se muestra. El calendario
// solo llega con la cita activa (T8.28).
import { StyleSheet, Text, View } from 'react-native';

import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { numeroParaLlamar, urlWhatsappBarberia } from '@/utilidades/contacto-barberia';

import { BotonCircular } from './boton-circular';
import { Tarjeta } from './tarjeta';

const t = textos.detalleCita;

export function TarjetaBarberiaCita({
  nombre,
  direccion,
  telefono,
  alComoLlegar,
  alAbrir,
  alAgregarCalendario,
}: {
  nombre: string;
  direccion: string;
  telefono: string;
  alComoLlegar: () => void;
  // Abre un enlace tel: o wa.me.
  alAbrir: (url: string) => void;
  alAgregarCalendario?: () => void;
}) {
  const { colores } = useTema();
  const numero = numeroParaLlamar(telefono);
  const whatsapp = urlWhatsappBarberia(telefono);

  return (
    <Tarjeta relleno="ninguno" estilo={estilos.tarjeta} testID="tarjeta-barberia-cita">
      <Text style={[tipografia.textoChico, { color: colores.colorTinta }]}>{direccion}</Text>
      <View style={estilos.acciones} testID="acciones-barberia-cita">
        <BotonCircular
          icono="ubicacion"
          etiqueta={t.comoLlegar(nombre)}
          etiquetaVisible={t.etiquetaMapa}
          alPresionar={alComoLlegar}
          testID="boton-como-llegar"
        />
        {whatsapp ? (
          <BotonCircular
            icono="whatsapp"
            etiqueta={t.whatsappA(nombre)}
            etiquetaVisible={t.etiquetaWhatsapp}
            alPresionar={() => alAbrir(whatsapp)}
            testID="boton-whatsapp-barberia"
          />
        ) : numero ? (
          <BotonCircular
            icono="telefono"
            etiqueta={t.llamarA(nombre)}
            etiquetaVisible={t.etiquetaLlamar}
            alPresionar={() => alAbrir(`tel:${numero}`)}
            testID="boton-llamar-barberia"
          />
        ) : null}
        {alAgregarCalendario ? (
          <BotonCircular
            icono="calendario"
            etiqueta={t.agregarAlCalendario}
            etiquetaVisible={t.etiquetaCalendario}
            alPresionar={alAgregarCalendario}
            testID="boton-agregar-calendario"
          />
        ) : null}
      </View>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    borderRadius: radios.radioOpcion,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  acciones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio3,
    justifyContent: 'space-evenly',
  },
});
