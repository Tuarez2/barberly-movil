// Hoja inferior de «¿Hiciste otro servicio?» al registrar el pago (RN-CS-C, D-105): lista los
// servicios activos que ofrece el barbero, sin disponibilidad, y devuelve el elegido. Se puede volver
// al servicio reservado; los de precio menor que el anticipo pagado salen deshabilitados (RN-36).
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ServicioBarberia } from '@/api/contrato';
import { Boton } from '@/componentes/boton';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { ListaServiciosBarbero, useOpcionesServicio } from '@/componentes/lista-servicios-barbero';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

const t = textos.registrarPago.hojaServicio;

interface PropiedadesHojaServicioRealizado {
  visible: boolean;
  barberiaId: string;
  barberoId: string;
  // El servicio reservado: queda marcado y se puede volver a él.
  servicioReservadoId: string;
  // El que está elegido ahora (el reservado, o el realizado ya elegido).
  servicioElegidoId: string;
  anticipoPagado: string | null;
  alElegir: (servicio: ServicioBarberia) => void;
  alCerrar: () => void;
}

export function HojaServicioRealizado(propiedades: PropiedadesHojaServicioRealizado) {
  return (
    <HojaInferior
      visible={propiedades.visible}
      alCerrar={propiedades.alCerrar}
      etiquetaCerrar={t.cerrar}
      desplazable
      testID="hoja-servicio-realizado"
    >
      {propiedades.visible ? <ContenidoServicioRealizado {...propiedades} /> : null}
    </HojaInferior>
  );
}

function ContenidoServicioRealizado({
  barberiaId,
  barberoId,
  servicioReservadoId,
  servicioElegidoId,
  anticipoPagado,
  alElegir,
  alCerrar,
}: PropiedadesHojaServicioRealizado) {
  const { colores } = useTema();
  const opciones = useOpcionesServicio(barberiaId, barberoId);
  const [elegido, setElegido] = useState<ServicioBarberia | null>(null);
  const elegidoId = elegido?.id ?? servicioElegidoId;

  const usar = () => {
    // Sin tocar la lista, el servicio vigente se mantiene.
    if (elegido) alElegir(elegido);
    alCerrar();
  };

  return (
    <View style={estilos.contenido}>
      <View style={estilos.cabecera}>
        <TituloDestacado
          tramos={[t.titulo[0], { texto: t.titulo[1] }]}
          estilo={tipografia.tituloHoja}
        />
        <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
          {t.subtitulo}
        </Text>
      </View>

      <ListaServiciosBarbero
        estado={opciones}
        servicioActualId={servicioReservadoId}
        etiquetaActual={t.reservado}
        permitirActual
        elegidoId={elegidoId}
        alElegir={setElegido}
        anticipoPagado={anticipoPagado}
        notaAnticipo={t.menorQueAnticipo}
      />

      <Boton
        etiqueta={t.usar}
        deshabilitado={opciones.cargando}
        alPresionar={usar}
        testID="boton-usar-servicio"
      />
      <Boton
        etiqueta={t.cerrar}
        tipo="secundario"
        alPresionar={alCerrar}
        testID="boton-cerrar-servicio-realizado"
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espacios.espacio3 },
  cabecera: { gap: espacios.espacio1 },
});
