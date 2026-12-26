// Fila de la bandeja de notificaciones (E4D.AF, D-114; E4D.AR, D-126).
// Todas las filas son iguales: sin tarjeta, con las mismas medidas (padding, lineHeight 24 en el
// título y reserva del punto) entre no leída y leída, así al marcar nada se mueve. No leída: punto
// `colorPrimario` y título en negrita; leída: título normal. Los separadores los pone la lista.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { NotificacionUsuario } from '@/api/contrato';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { espacios, type Tema, tipografia, useTema } from '@/tema';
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

// D-126: los íconos van en `colorTextoSecundario`; el rojo solo en la cancelada y el bloqueo
// rechazado, y el latón solo en la estrella de calificar.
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
  if (tipo === 'BARBERIA_CERRADA') {
    return { icono: 'candado', color: colores.colorTextoSecundario };
  }
  if (tipo === 'BARBERIA_REABIERTA') {
    return { icono: 'calendario', color: colores.colorTextoSecundario };
  }
  if (tipo === 'TRANSFERENCIA_PROPIEDAD') {
    return { icono: 'intercambio', color: colores.colorTextoSecundario };
  }
  if (tipo === 'RESENA_SOLICITADA') {
    return { icono: 'estrella', color: colores.colorAcentoTexto };
  }
  if (tipo === 'HORARIO_LIBERADO') {
    return { icono: 'reloj', color: colores.colorTextoSecundario };
  }
  if (tipo === 'TOCA_VOLVER' || tipo === 'CITA_SERVICIO_CAMBIADO') {
    return { icono: 'tijera', color: colores.colorTextoSecundario };
  }
  if (tipo === 'CITA_CREADA') {
    return { icono: 'calendario', color: colores.colorTextoSecundario };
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
        { backgroundColor: pressed ? colores.colorSuperficie : 'transparent' },
        ocupada && estilos.ocupada,
      ]}
    >
      <View
        style={[
          estilos.circuloIcono,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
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
              color={colores.colorTextoSecundario}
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
    flexDirection: 'row',
    gap: espacios.espacio3,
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
