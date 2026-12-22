// Fila de la bandeja de notificaciones Premium (E4D.AF, D-114).
// Mantiene exactamente las mismas métricas (padding, borderWidth, lineHeight 24 en el título y
// reserva del punto rojo) entre no leída y leída para evitar saltos de altura al marcar como leída.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { NotificacionUsuario } from '@/api/contrato';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { espacios, radios, type Tema, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';

export interface PropiedadesFilaNotificacion {
  item: NotificacionUsuario;
  fecha: string;
  accion: string | null;
  ocupada: boolean;
  bloqueada: boolean;
  alPresionar: () => void;
}

const t = textos.notificaciones;
const TAMANO_ICONO_AVISO = 18;
const TAMANO_CIRCULO_AVISO = 40;
const TAMANO_PUNTO = 8;
const TAMANO_FLECHA_ACCION = 16;

export function presentacionIconoAviso(
  tipo: string,
  colores: Tema['colores'],
): { icono: NombreIcono; color: string } {
  if (tipo === 'CITA_CANCELADA') {
    return { icono: 'alerta', color: colores.colorError };
  }
  if (tipo === 'BLOQUEO_RECHAZADO') {
    return { icono: 'candado', color: colores.colorError };
  }
  if (tipo === 'HORARIO_LIBERADO') {
    return { icono: 'reloj', color: colores.colorAcentoTexto };
  }
  if (tipo === 'RESENA_SOLICITADA') {
    return { icono: 'estrella', color: colores.colorAcentoTexto };
  }
  if (tipo === 'TOCA_VOLVER') {
    return { icono: 'tijera', color: colores.colorAcentoTexto };
  }
  if (tipo === 'CITA_CREADA') {
    return { icono: 'calendario', color: colores.colorTextoSecundario };
  }
  if (tipo === 'RECORDATORIO_CITA') {
    return { icono: 'campana', color: colores.colorTextoSecundario };
  }
  if (tipo === 'CITA_SERVICIO_CAMBIADO') {
    return { icono: 'tijera', color: colores.colorTextoSecundario };
  }
  if (tipo === 'BLOQUEO_CREADO' || tipo === 'BLOQUEO_POR_APROBAR') {
    return { icono: 'reloj', color: colores.colorTextoSecundario };
  }
  return { icono: 'campana', color: colores.colorTextoSecundario };
}

export function FilaNotificacion({
  item,
  fecha,
  accion,
  ocupada,
  bloqueada,
  alPresionar,
}: PropiedadesFilaNotificacion) {
  const { colores } = useTema();
  const sinLeer = item.leidaEn === null;
  const { icono, color: colorIcono } = presentacionIconoAviso(item.tipo, colores);

  const partesEtiqueta: string[] = [];
  if (sinLeer) partesEtiqueta.push(t.sinLeer);
  partesEtiqueta.push(item.titulo, item.cuerpo, fecha);
  if (accion) partesEtiqueta.push(accion);
  const etiquetaAccesible = partesEtiqueta.join('. ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesible}
      accessibilityState={{ busy: ocupada, disabled: bloqueada }}
      disabled={bloqueada}
      onPress={alPresionar}
      testID={`notificacion-${item.id}`}
      style={({ pressed }) => [
        estilos.fila,
        sinLeer
          ? {
              backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
              borderColor: colores.colorBorde,
            }
          : {
              backgroundColor: pressed ? colores.colorSuperficie : 'transparent',
              borderColor: 'transparent',
            },
        ocupada && estilos.ocupada,
      ]}
    >
      <View
        style={[
          estilos.circuloIcono,
          {
            backgroundColor: sinLeer ? colores.colorFondo : colores.colorSuperficie,
            borderColor: colores.colorBorde,
          },
        ]}
      >
        <Icono nombre={icono} color={colorIcono} tamano={TAMANO_ICONO_AVISO} />
      </View>

      <View style={estilos.cuerpo}>
        <View style={estilos.filaSuperior}>
          <Text
            style={[
              sinLeer ? tipografia.cuerpoFuerte : tipografia.cuerpo,
              estilos.titulo,
              { color: colores.colorTinta },
            ]}
          >
            {item.titulo}
          </Text>
          <View style={estilos.marcaHora}>
            <Text
              numberOfLines={1}
              style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
            >
              {fecha}
            </Text>
            {sinLeer ? (
              <View
                style={[estilos.puntoSinLeer, { backgroundColor: colores.colorPrimario }]}
                testID={`punto-sin-leer-${item.id}`}
              />
            ) : (
              <View style={estilos.espacioPunto} />
            )}
          </View>
        </View>

        <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
          {item.cuerpo}
        </Text>

        {accion ? (
          <View style={estilos.filaAccion} testID={`accion-notificacion-${item.id}`}>
            <Text style={[tipografia.enlace, { color: colores.colorTinta }]}>{accion}</Text>
            <Icono
              nombre="siguiente"
              color={colores.colorTextoPrimario}
              tamano={TAMANO_FLECHA_ACCION}
            />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'flex-start',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio4,
  },
  ocupada: { opacity: 0.7 },
  circuloIcono: {
    alignItems: 'center',
    borderRadius: TAMANO_CIRCULO_AVISO / 2,
    borderWidth: 1,
    height: TAMANO_CIRCULO_AVISO,
    justifyContent: 'center',
    width: TAMANO_CIRCULO_AVISO,
  },
  cuerpo: { flex: 1, gap: espacios.espacioIcono, minWidth: 0 },
  filaSuperior: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  titulo: { flex: 1, minWidth: 0 },
  marcaHora: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
    gap: espacios.espacioIcono,
    minHeight: tipografia.cuerpoFuerte.lineHeight,
  },
  puntoSinLeer: {
    borderRadius: TAMANO_PUNTO / 2,
    height: TAMANO_PUNTO,
    width: TAMANO_PUNTO,
  },
  espacioPunto: {
    height: TAMANO_PUNTO,
    width: TAMANO_PUNTO,
  },
  filaAccion: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio1,
    marginTop: espacios.espacio1,
  },
});
