// Barra inferior del detalle de cita (72:590, 72:696 y 72:751). Activa y dentro del plazo: "Cambiar
// cita" relleno en tinta y "Cancelar cita" como texto neutro (D-119: el rojo queda para su hoja). Fuera de plazo (RN-13): aviso y el contacto que la tarjeta de la barbería no
// muestra ("Llamar" cuando ella ofrece WhatsApp, D-101). Terminada o cancelada: reseña y reservar de
// nuevo (RES-09).
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';
import { numeroParaLlamar, urlWhatsappBarberia } from '@/utilidades/contacto-barberia';

import { Aviso } from './aviso';
import { NotaSinConexion } from './banda-sin-conexion';
import { BarraInferior } from './barra-inferior';
import { Boton } from './boton';
import { ContactoBarberia } from './contacto-barberia';
import { Icono } from './icono';

const t = textos.detalleCita;
const TAMANO_RELOJ = 14;

export function BarraCita({
  activa,
  fueraDePlazo,
  telefono,
  enLinea,
  limite,
  cancelacionTardia,
  textoCancelada,
  pago,
  puedeResenar,
  tieneResena,
  reservando,
  alCambiarCita,
  alCancelar,
  alResenar,
  alReservarDeNuevo,
}: {
  activa: boolean;
  fueraDePlazo: boolean;
  telefono: string;
  enLinea: boolean;
  // Hora límite de cancelación, ya en la zona de la barbería.
  limite: { dia: string; hora: string } | null;
  // La barbería canceló con menos de 2 horas (E4B.L, D-80).
  cancelacionTardia: boolean;
  textoCancelada: string | null;
  // Anticipo con plazo vigente (D-143): es lo primero de la barra.
  pago?: ReactNode;
  puedeResenar: boolean;
  tieneResena: boolean;
  reservando: boolean;
  alCambiarCita: () => void;
  alCancelar: () => void;
  alResenar: () => void;
  alReservarDeNuevo: () => void;
}) {
  if (activa && pago) {
    return (
      <BarraInferior
        testID="barra-pago"
        nota={
          <>
            {!enLinea ? <NotaSinConexion /> : null}
            {fueraDePlazo ? (
              <Aviso
                tipo="espera"
                mensaje={t.fueraDePlazo(numeroParaLlamar(telefono) !== null)}
                testID="aviso-fuera-de-plazo"
              />
            ) : null}
          </>
        }
      >
        <View style={estilos.pago}>
          {pago}
          {!fueraDePlazo ? (
            <View style={estilos.acciones} testID="acciones-barra-cita">
              <View style={estilos.accion}>
                <Boton
                  etiqueta={t.cambiarCita.boton}
                  tipo="textoNeutro"
                  unaLinea
                  deshabilitado={!enLinea}
                  alPresionar={alCambiarCita}
                  testID="boton-cambiar-cita"
                />
              </View>
              <View style={estilos.accion}>
                <Boton
                  etiqueta={t.cancelar}
                  tipo="textoNeutro"
                  unaLinea
                  deshabilitado={!enLinea}
                  alPresionar={alCancelar}
                  testID="boton-cancelar"
                />
              </View>
            </View>
          ) : urlWhatsappBarberia(telefono) ? (
            <ContactoBarberia telefono={telefono} ocultarWhatsapp />
          ) : null}
        </View>
      </BarraInferior>
    );
  }

  if (activa && fueraDePlazo) {
    return (
      <BarraInferior
        testID="barra-fuera-de-plazo"
        nota={
          <Aviso
            tipo="espera"
            mensaje={t.fueraDePlazo(numeroParaLlamar(telefono) !== null)}
            testID="aviso-fuera-de-plazo"
          />
        }
      >
        {urlWhatsappBarberia(telefono) ? (
          <ContactoBarberia telefono={telefono} ocultarWhatsapp />
        ) : null}
      </BarraInferior>
    );
  }

  if (activa) {
    return (
      <BarraInferior
        testID="barra-activa"
        nota={
          !enLinea ? (
            <NotaSinConexion />
          ) : limite ? (
            <NotaConReloj
              texto={t.puedesCancelarHasta(limite.dia, limite.hora)}
              testID="nota-plazo"
            />
          ) : undefined
        }
      >
        <View testID="acciones-barra-cita">
          <Boton
            etiqueta={t.cambiarCita.boton}
            tipo="tinta"
            unaLinea
            deshabilitado={!enLinea}
            alPresionar={alCambiarCita}
            testID="boton-cambiar-cita"
          />
          <Boton
            etiqueta={t.cancelar}
            tipo="textoNeutro"
            unaLinea
            deshabilitado={!enLinea}
            alPresionar={alCancelar}
            testID="boton-cancelar"
          />
        </View>
      </BarraInferior>
    );
  }

  return (
    <BarraInferior
      testID="barra-terminada"
      nota={
        !enLinea ? (
          <NotaSinConexion />
        ) : cancelacionTardia ? (
          <Aviso tipo="espera" mensaje={t.canceladaTardia} testID="aviso-cancelacion-tardia" />
        ) : textoCancelada ? (
          <NotaConReloj texto={textoCancelada} testID="nota-cancelada" />
        ) : undefined
      }
    >
      <View style={estilos.acciones} testID="acciones-barra-cita">
        {puedeResenar || tieneResena ? (
          <View style={estilos.accion}>
            <Boton
              etiqueta={puedeResenar ? t.calificaTuVisita : t.verTuResena}
              tipo="secundario"
              unaLinea
              deshabilitado={!enLinea}
              alPresionar={alResenar}
              testID={puedeResenar ? 'boton-calificar-cita' : 'boton-ver-resena'}
            />
          </View>
        ) : null}
        <View style={estilos.accion}>
          <Boton
            etiqueta={cancelacionTardia ? t.elegirOtraHora : t.reservarDeNuevo}
            unaLinea
            cargando={reservando}
            etiquetaEnCurso={textos.enCurso.abriendo}
            deshabilitado={!enLinea}
            alPresionar={alReservarDeNuevo}
            testID="boton-reservar-de-nuevo"
          />
        </View>
      </View>
    </BarraInferior>
  );
}

function NotaConReloj({ texto, testID }: { texto: string; testID: string }) {
  const { colores } = useTema();
  return (
    <View style={estilos.nota} testID={testID}>
      <Icono nombre="reloj" color={colores.colorTextoSecundario} tamano={TAMANO_RELOJ} />
      <Text style={[tipografia.ayuda, estilos.textoNota, { color: colores.colorTextoSecundario }]}>
        {texto}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  nota: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: espacios.espacioIcono,
  },
  textoNota: { flexShrink: 1 },
  acciones: { flexDirection: 'row', gap: espacios.espacio2 },
  accion: { flex: 1 },
  pago: { gap: espacios.espacio2 },
});
