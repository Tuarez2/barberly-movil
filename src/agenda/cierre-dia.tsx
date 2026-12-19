import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { CitaAgenda } from '@/api/contrato';
import { Boton } from '@/componentes/boton';
import { Icono } from '@/componentes/icono';
import { ResumenCifras } from '@/componentes/resumen-cifras';
import { Tarjeta } from '@/componentes/tarjeta';
import { espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { fechaLocal, horaLocal } from '@/utilidades/fechas';

import { type AccionCita, puedeCerrarCita } from './acciones-cita';
import { duracionMinutos } from './agenda';
import { cuandoCita } from './cuando-cita';

const t = textos.agenda;
const TAMANO_FLECHA = 20;

interface Propiedades {
  atendidas: number;
  ausentes: number;
  ingresos: string;
  porCerrar: readonly CitaAgenda[];
  fecha: string;
  zona: string;
  ahora: Date;
  enLinea: boolean;
  alAbrir: (cita: CitaAgenda) => void;
  alAccionar: (cita: CitaAgenda, accion: AccionCita) => void;
}

// D-104: lo que dejó el día (atendidas, ausentes y ganado) y un solo bloque «Por cerrar» con las
// citas terminadas que siguen sin cerrar (RN-20). Sin pendientes, un mensaje breve.
export function CierreDia({
  atendidas,
  ausentes,
  ingresos,
  porCerrar,
  fecha,
  zona,
  ahora,
  enLinea,
  alAbrir,
  alAccionar,
}: Propiedades) {
  const { colores } = useTema();
  const secundario = { color: colores.colorTextoSecundario };

  return (
    <View style={estilos.cierre} testID="cierre-dia">
      <Text
        accessibilityRole="header"
        style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}
      >
        {t.cierre.titulo}
      </Text>
      <ResumenCifras
        testID="cierre-cifras"
        cifras={[
          { clave: 'atendidas', valor: String(atendidas), texto: t.cierre.atendidas },
          { clave: 'ausentes', valor: String(ausentes), texto: t.cierre.ausentes },
          { clave: 'ganado', valor: t.semana.ingresosValor(ingresos), texto: t.cierre.ganado },
        ]}
      />
      <Tarjeta estilo={estilos.porCerrar} testID="por-cerrar">
        <Text
          accessibilityRole="header"
          style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}
        >
          {porCerrar.length > 0 ? t.cierre.porCerrarTotal(porCerrar.length) : t.cierre.porCerrar}
        </Text>
        {porCerrar.length === 0 ? (
          <Text style={[tipografia.cuerpo, secundario]} testID="cierre-sin-pendientes">
            {t.cierre.sinPendientes}
          </Text>
        ) : (
          porCerrar.map((cita, indice) => {
            const nombre = cita.cliente.nombre?.trim() || t.cliente;
            const servicio = t.servicio(cita.servicio.nombre, duracionMinutos(cita));
            // Las de hoy muestran solo la hora; las de días anteriores, también el día.
            const cuando =
              fechaLocal(new Date(cita.iniciaEn), zona) === fecha
                ? horaLocal(cita.iniciaEn, zona)
                : cuandoCita(cita, zona);
            const puedeCerrar = puedeCerrarCita(cita, ahora);
            return (
              <View key={cita.id} style={estilos.fila} testID={`por-cerrar-${cita.id}`}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.tarjetaSinCerrar.etiqueta(nombre, cuando, servicio)}
                  accessibilityHint={t.pistaCita}
                  onPress={() => alAbrir(cita)}
                  style={estilos.cabecera}
                >
                  <View style={estilos.textos}>
                    <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
                      {nombre}
                    </Text>
                    <Text style={[tipografia.detalle, secundario]}>
                      {cuando} · {servicio}
                    </Text>
                  </View>
                  <Icono
                    nombre="siguiente"
                    color={colores.colorTextoSecundario}
                    tamano={TAMANO_FLECHA}
                  />
                </Pressable>
                {puedeCerrar ? (
                  <View style={estilos.botones}>
                    <View style={estilos.boton}>
                      <Boton
                        etiqueta={t.premium.ausente}
                        tipo="secundario"
                        deshabilitado={!enLinea}
                        alPresionar={() => alAccionar(cita, 'ausente')}
                        testID={`por-cerrar-ausente-${cita.id}`}
                      />
                    </View>
                    <View style={estilos.boton}>
                      <Boton
                        etiqueta={t.premium.completar}
                        tipo={indice === 0 ? 'primario' : 'secundario'}
                        deshabilitado={!enLinea}
                        alPresionar={() => alAccionar(cita, 'completar')}
                        testID={`por-cerrar-completar-${cita.id}`}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </Tarjeta>
    </View>
  );
}

const estilos = StyleSheet.create({
  cierre: { gap: espacios.espacio3 },
  porCerrar: { gap: espacios.espacio3 },
  fila: { gap: espacios.espacio3 },
  cabecera: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  textos: { flex: 1, gap: espacios.espacio1 },
  botones: { flexDirection: 'row', gap: espacios.espacio3 },
  boton: { flex: 1 },
});
