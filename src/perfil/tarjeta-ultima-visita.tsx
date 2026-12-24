// «Tu última visita» del Perfil del cliente (D-138). Su borde es el único latón de la pantalla.
// Abrir el detalle y reservar de nuevo son dos botones hermanos para el lector de pantalla.
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useFreno } from '@/utilidades/freno';
import { urlArchivo } from '@/api/cliente';
import type { CitaResumida } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Icono } from '@/componentes/icono';
import { haceCuanto } from '@/perfil/hace-cuanto';
import { useReservarDeNuevo } from '@/reserva/reservar-de-nuevo';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

const t = textos.perfil.ultimaVisita;
const ALFA_BORDE_LATON = 0.45;
const LADO_PORTADA = 64;
const TAMANO_ICONO = 22;

export function TarjetaUltimaVisita({ cita }: { cita: CitaResumida }) {
  const { colores } = useTema();
  const router = useRouter();
  const frenar = useFreno();
  const reserva = useReservarDeNuevo();
  const con = t.con(cita.barbero.nombreVisible, cita.barberia.nombre);
  const hace = haceCuanto(cita.iniciaEn, cita.barberia.zonaHoraria);
  const secundario = { color: colores.colorTextoSecundario };

  return (
    <View
      style={[
        estilos.tarjeta,
        {
          backgroundColor: colores.colorSuperficie,
          borderColor: conAlfa(colores.colorAcentoTexto, ALFA_BORDE_LATON),
        },
      ]}
      testID="tarjeta-ultima-visita"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t.titulo}. ${cita.servicio.nombre}, ${con}, ${hace}`}
        accessibilityHint={t.abrir}
        onPress={() => {
          haptica.toque();
          frenar(() => router.push({ pathname: '/(cliente)/citas/[id]', params: { id: cita.id } }));
        }}
        style={({ pressed }) => [estilos.datos, pressed && estilos.presionado]}
        testID="abrir-ultima-visita"
      >
        <View style={estilos.textos}>
          <Text style={[tipografia.textoChicoFuerte, secundario]}>{t.titulo}</Text>
          <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
            {cita.servicio.nombre}
          </Text>
          <Text style={[tipografia.textoChico, secundario]}>{con}</Text>
          <Text style={[tipografia.ayuda, secundario]}>{hace}</Text>
        </View>
        {cita.barberia.urlPortada ? (
          <Image
            source={{ uri: urlArchivo(cita.barberia.urlPortada) }}
            contentFit="cover"
            style={[estilos.portada, { backgroundColor: colores.colorBorde }]}
            testID="portada-ultima-visita"
          />
        ) : (
          <View
            style={[estilos.portada, estilos.sinPortada, { borderColor: colores.colorBorde }]}
            testID="sin-portada-ultima-visita"
          >
            <Icono nombre="tienda" color={colores.colorTextoSecundario} tamano={TAMANO_ICONO} />
          </View>
        )}
      </Pressable>
      <View style={estilos.accion}>
        <Boton
          etiqueta={t.reservarDeNuevo}
          tipo="secundario"
          cargando={reserva.cargandoId === cita.id}
          etiquetaEnCurso={textos.enCurso.abriendo}
          alPresionar={() => void reserva.reservar(cita)}
          testID="boton-reservar-ultima-visita"
        />
        {reserva.mensaje ? (
          <Aviso mensaje={reserva.mensaje} testID="error-reservar-ultima-visita" />
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { borderRadius: radios.radioOpcion, borderWidth: 1, overflow: 'hidden' },
  datos: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio3,
    padding: espacios.espacio4,
    paddingBottom: espacios.espacio3,
  },
  presionado: { opacity: 0.7 },
  textos: { flex: 1, gap: espacios.espacio1, minWidth: 0 },
  portada: { borderRadius: radios.radioChico, height: LADO_PORTADA, width: LADO_PORTADA },
  sinPortada: { alignItems: 'center', borderWidth: 1, justifyContent: 'center' },
  accion: {
    gap: espacios.espacio2,
    paddingBottom: espacios.espacio4,
    paddingHorizontal: espacios.espacio4,
  },
});
