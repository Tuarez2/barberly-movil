// Preferencias de notificaciones (NOT-07, RN-NOT-D, D-55, E4B.E).
// Comparte implementación entre (cliente)/perfil/notificaciones y
// (barbero)/agenda/perfil/notificaciones.
import { StyleSheet, Switch, Text, View } from 'react-native';

import {
  useActualizarPreferenciasNotificaciones,
  usePreferenciasNotificaciones,
} from '@/api/notificaciones';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Esqueleto } from '@/componentes/esqueleto';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.preferenciasNotificaciones;

type ClavePreferencia = 'recordatorios' | 'listaEspera' | 'resenas' | 'volver';

const OPCIONES: { clave: ClavePreferencia; titulo: string; descripcion: string; testID: string }[] =
  [
    {
      clave: 'recordatorios',
      titulo: t.recordatoriosTitulo,
      descripcion: t.recordatoriosTexto,
      testID: 'switch-recordatorios',
    },
    {
      clave: 'listaEspera',
      titulo: t.listaEsperaTitulo,
      descripcion: t.listaEsperaTexto,
      testID: 'switch-lista-espera',
    },
    {
      clave: 'resenas',
      titulo: t.resenasTitulo,
      descripcion: t.resenasTexto,
      testID: 'switch-resenas',
    },
    {
      clave: 'volver',
      titulo: t.volverTitulo,
      descripcion: t.volverTexto,
      testID: 'switch-volver',
    },
  ];

export default function PantallaPreferenciasNotificaciones() {
  const { colores } = useTema();
  const consulta = usePreferenciasNotificaciones();
  const actualizacion = useActualizarPreferenciasNotificaciones();

  const cambiar = (clave: ClavePreferencia, valor: boolean) => {
    haptica.toque();
    actualizacion.mutate(
      { [clave]: valor },
      {
        onError: () => haptica.error(),
      },
    );
  };

  return (
    <PantallaFormulario titulo={t.titulo} subtitulo={t.subtitulo}>
      {consulta.isPending ? (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={[
            estilos.tarjeta,
            { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          ]}
          testID="preferencias-cargando"
        >
          {OPCIONES.map((opcion, indice) => (
            <View
              key={opcion.clave}
              style={[
                estilos.fila,
                indice > 0 && { borderTopColor: colores.colorBorde, borderTopWidth: 1 },
              ]}
            >
              <View style={estilos.textos}>
                <Esqueleto ancho="55%" alto={tipografia.cuerpoFuerte.lineHeight} />
                <Esqueleto ancho="85%" alto={tipografia.textoChico.lineHeight} />
              </View>
              <Esqueleto
                ancho={espacios.espacio7}
                alto={espacios.espacio5}
                radio={radios.radioTotal}
              />
            </View>
          ))}
        </View>
      ) : consulta.isError ? (
        <View style={estilos.errorBloque}>
          <Aviso mensaje={mensajeDeError(consulta.error)} testID="aviso-error-preferencias" />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            alPresionar={() => void consulta.refetch()}
            testID="boton-reintentar-preferencias"
          />
        </View>
      ) : (
        <View style={estilos.bloque}>
          {actualizacion.isError ? (
            <Aviso
              mensaje={mensajeDeError(actualizacion.error)}
              testID="aviso-error-guardar-preferencias"
            />
          ) : null}
          <View
            style={[
              estilos.tarjeta,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
          >
            {OPCIONES.map((opcion, indice) => {
              const activo = consulta.data[opcion.clave] === true;
              return (
                <View
                  key={opcion.clave}
                  style={[
                    estilos.fila,
                    indice > 0 && { borderTopColor: colores.colorBorde, borderTopWidth: 1 },
                  ]}
                >
                  <View style={estilos.textos}>
                    <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                      {opcion.titulo}
                    </Text>
                    <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                      {opcion.descripcion}
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel={opcion.titulo}
                    accessibilityHint={opcion.descripcion}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: activo, disabled: actualizacion.isPending }}
                    disabled={actualizacion.isPending}
                    onValueChange={(valor) => cambiar(opcion.clave, valor)}
                    thumbColor={colores.colorSobrePrimario}
                    trackColor={{ false: colores.colorBorde, true: colores.colorPrimario }}
                    value={activo}
                    testID={opcion.testID}
                  />
                </View>
              );
            })}
          </View>
          <Aviso
            tipo="informacion"
            mensaje={t.notaObligatorias}
            testID="nota-notificaciones-obligatorias"
          />
        </View>
      )}
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacios.espacio4 },
  errorBloque: { gap: espacios.espacio3 },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    overflow: 'hidden',
  },
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
    minHeight: espacios.espacio7 + espacios.espacio4,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  textos: { flex: 1, gap: espacios.espacio1 },
});
