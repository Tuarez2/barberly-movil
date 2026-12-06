// Ficha de estilo del detalle de la cita del barbero (App 2.0: 77:1262 dentro de 77:1228 y 77:1283;
// AGE-12, IA-06, HU-IA-03, RES-14, D-38). Muestra las notas, la foto de referencia y el último
// servicio del cliente que entrega GET /citas/:id/ficha-estilo. Sin rasgos ni recomendaciones del
// asesor (D-43): el chip "Recomendación IA" del diseño no se pinta. La carga y el error se quedan
// dentro de la ficha, así el resto del detalle sigue usable.
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import type { FichaEstilo as DatosFichaEstilo } from '@/api/contrato';
import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { fechaLocal, partesFecha } from '@/utilidades/fechas';

import { Aviso } from './aviso';
import { Boton } from './boton';
import { Esqueleto } from './esqueleto';
import { Icono } from './icono';

const t = textos.citaBarbero;
const ALTO_FOTO = 160;
const TAMANO_ICONO = 16;

interface PropiedadesFichaEstilo {
  ficha: DatosFichaEstilo | undefined;
  // Zona de la agenda: la fecha del último servicio se muestra en hora local de la barbería.
  zona: string;
  // Mensaje ya traducido del error al pedir la ficha (nunca el crudo de la API).
  error?: string | null;
  reintentando?: boolean;
  alReintentar?: () => void;
}

export function FichaEstilo({
  ficha,
  zona,
  error = null,
  reintentando = false,
  alReintentar,
}: PropiedadesFichaEstilo) {
  const { colores } = useTema();
  const reducir = useReducedMotion();

  const cuerpo = () => {
    if (ficha) {
      const ultimo = ficha.ultimoServicio;
      let textoUltimo: string = t.sinUltimoServicio;
      if (ultimo) {
        const partes = partesFecha(fechaLocal(new Date(ultimo.iniciaEn), zona));
        textoUltimo = t.ultimoServicio(
          ultimo.servicio.nombre,
          ultimo.barbero.nombreVisible,
          `${partes.dia} ${partes.mesCorto}`,
        );
      }
      return (
        <>
          <Text
            style={[
              estilos.notas,
              { color: ficha.notas ? colores.colorTinta : colores.colorTextoSecundario },
            ]}
            testID="notas-cita"
          >
            {ficha.notas ?? t.sinNotas}
          </Text>
          <Text
            style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}
            testID="ultimo-servicio"
          >
            {textoUltimo}
          </Text>
          {ficha.urlFotoReferencia ? (
            <Image
              accessibilityLabel={t.fotoReferencia}
              accessible
              source={{ uri: urlArchivo(ficha.urlFotoReferencia) }}
              // Solo en memoria: la URL vence en 10 minutos y no se guarda en disco (RES-14).
              cachePolicy="memory"
              contentFit="cover"
              transition={reducir ? 0 : movimiento.duracionBase}
              style={[estilos.foto, { backgroundColor: colores.colorSuperficie }]}
              testID="foto-referencia"
            />
          ) : null}
        </>
      );
    }
    if (error) {
      return (
        <View style={estilos.error} testID="error-ficha">
          <Aviso mensaje={error} />
          {alReintentar ? (
            <Boton
              etiqueta={t.reintentar}
              tipo="texto"
              cargando={reintentando}
              alPresionar={alReintentar}
              testID="boton-reintentar-ficha"
            />
          ) : null}
        </View>
      );
    }
    return (
      <View
        accessibilityLabel={t.cargandoFicha}
        accessibilityRole="progressbar"
        style={estilos.cargando}
        testID="cargando-ficha"
      >
        <Esqueleto ancho="90%" alto={18} />
        <Esqueleto ancho="55%" alto={14} />
      </View>
    );
  };

  return (
    <View style={[estilos.ficha, { borderColor: colores.colorBorde }]} testID="ficha-estilo">
      <View style={estilos.titulo}>
        <Icono nombre="tijera" color={colores.colorAcentoTexto} tamano={TAMANO_ICONO} />
        <Text style={[tipografia.bloque, { color: colores.colorAcentoTexto }]}>
          {t.fichaEstilo}
        </Text>
      </View>
      {cuerpo()}
    </View>
  );
}

const estilos = StyleSheet.create({
  ficha: {
    borderRadius: radios.radioCita,
    borderWidth: 1,
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioOpcion,
  },
  titulo: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  notas: { ...tipografia.cuerpoMedio, lineHeight: 21 },
  foto: { borderRadius: radios.radioHora, height: ALTO_FOTO, width: '100%' },
  cargando: { gap: espacios.espacio2 },
  error: { alignItems: 'flex-start', gap: espacios.espacio1 },
});
