// Recomendaciones del asesor de la app (App 2.0, base 59:139; T5.12, IA-04, IA-10, D-48 a D-50).
// Muestra los rasgos detectados y hasta 3 estilos de ESTILOS_CORTE con nombre, descripción y
// motivo personalizado. Cada estilo ofrece "Pruébatelo" (con DeslizadorAntesDespues, RN-27) y el
// botón principal "Dónde hacértelo" lleva a /(cliente)/asesor/donde-hacertelo.
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type CodigoEstiloCorte,
  type RecomendacionEstiloApp,
  useGenerarPruebatelo,
  useResultadoAsesorApp,
} from '@/api/asesor';
import { ErrorApi } from '@/api/cliente';
import { AMBITO_ASESOR_APP, descartarFotoAsesor, useFotoAsesor } from '@/asesor/foto-asesor';
import {
  type FalloPrueba,
  falloPruebateloDe,
  type PruebasRestantes,
  renovacionDe,
  textoAgotadas,
} from '@/asesor/pruebatelo';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { DeslizadorAntesDespues } from '@/componentes/deslizador-antes-despues';
import { Entrada } from '@/componentes/entrada';
import { FilaDato } from '@/componentes/fila-dato';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, ForzarModo, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.asesor;
const TAMANO_VOLVER = 44;
const MAXIMO_RECOMENDACIONES = 3;
const BORDE_ELEGIDA = 2;
const BORDE_NORMAL = 1;

export default function RecomendacionesApp() {
  return (
    <ForzarModo modo="oscuro">
      <StatusBar style="light" />
      <ContenidoRecomendacionesApp />
    </ForzarModo>
  );
}

function ContenidoRecomendacionesApp() {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const { data: resultado } = useResultadoAsesorApp();
  const recomendaciones = resultado?.recomendaciones.slice(0, MAXIMO_RECOMENDACIONES) ?? [];
  const [elegidoCodigo, setElegidoCodigo] = useState<CodigoEstiloCorte | null>(null);
  const elegida =
    recomendaciones.find((recomendacion) => recomendacion.estilo.codigo === elegidoCodigo) ??
    recomendaciones[0];
  const sinResultado = recomendaciones.length === 0;
  const foto = useFotoAsesor(AMBITO_ASESOR_APP);
  const pruebatelo = useGenerarPruebatelo(AMBITO_ASESOR_APP);
  const [simuladas, setSimuladas] = useState<Record<string, string>>({});
  const [restantes, setRestantes] = useState<PruebasRestantes | null>(null);
  const [fallo, setFallo] = useState<FalloPrueba | null>(null);
  const [apagado, setApagado] = useState(false);

  // RN-27, RN-IA-B: al perder el foco o desmontarse se descartan la foto y las simulaciones.
  useFocusEffect(
    useCallback(
      () => () => {
        descartarFotoAsesor();
        setSimuladas({});
        setFallo(null);
      },
      [],
    ),
  );

  const volver = () => {
    haptica.toque();
    if (router.canGoBack()) router.back();
    else router.replace('/(cliente)/(pestanas)/asesor');
  };

  const abrirDondeHacertelo = () => {
    if (!elegida || !resultado) return;
    haptica.toque();
    descartarFotoAsesor();
    setSimuladas({});
    setFallo(null);
    router.push({
      pathname: '/(cliente)/asesor/donde-hacertelo',
      params: {
        estilo: elegida.estilo.codigo,
        consultaEstiloId: resultado.consultaId,
      },
    });
  };

  if (sinResultado || !resultado || !elegida) {
    return (
      <View
        style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
        testID="recomendaciones-app-sin-resultado"
      >
        <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={textos.volver}
            onPress={volver}
            style={[estilos.volver, { backgroundColor: colores.colorSuperficie }]}
            testID="boton-volver-recomendaciones"
          >
            <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
          </Pressable>
          <View style={estilos.titulo}>
            <Text
              accessibilityRole="header"
              style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
            >
              {t.recomendacionesTitulo}
            </Text>
          </View>
        </View>
        <View style={estilos.sinResultado}>
          <Aviso mensaje={t.sinResultadosMensaje} testID="aviso-sin-resultados" />
          <Boton etiqueta={t.volverAsesor} alPresionar={volver} testID="boton-volver-asesor" />
        </View>
      </View>
    );
  }

  const { rasgos } = resultado;
  const conPruebatelo = resultado.pruebateloDisponible;
  const agotadas = restantes?.cantidad === 0;

  const probar = (codigo: CodigoEstiloCorte) => {
    if (!foto || pruebatelo.isPending) return;
    setFallo(null);
    pruebatelo.mutate(
      { clave: codigo, estilo: codigo },
      {
        onSuccess: (datos) => {
          haptica.exito();
          setSimuladas((actuales) => ({
            ...actuales,
            [codigo]: `data:${datos.tipoMime};base64,${datos.imagen}`,
          }));
          setRestantes({
            clave: codigo,
            cantidad: datos.pruebasRestantes,
            renuevaEn: datos.renuevaEn,
          });
          pruebatelo.reset();
        },
        onError: (error) => {
          haptica.error();
          const nuevo = falloPruebateloDe(codigo, error);
          setFallo(nuevo);
          if (nuevo.tipo === 'apagado') setApagado(true);
          if (nuevo.tipo === 'limite') {
            setRestantes({
              clave: codigo,
              cantidad: 0,
              renuevaEn: error instanceof ErrorApi ? renovacionDe(error) : null,
            });
          }
        },
      },
    );
  };

  const panelPrueba = (codigo: CodigoEstiloCorte) => {
    if (!conPruebatelo) return null;
    const simulada = simuladas[codigo];
    if (simulada && foto) {
      return (
        <View style={estilos.prueba} testID={`pruebatelo-resultado-${codigo}`}>
          <DeslizadorAntesDespues antes={foto} despues={simulada} testID={`deslizador-${codigo}`} />
          {restantes?.clave === codigo ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[tipografia.ayuda, estilos.numeros, { color: colores.colorTextoSecundario }]}
              testID="pruebas-restantes"
            >
              {restantes.cantidad > 0
                ? t.pruebasRestantes(restantes.cantidad)
                : textoAgotadas(restantes.renuevaEn)}
            </Text>
          ) : null}
        </View>
      );
    }
    if (pruebatelo.isPending && pruebatelo.variables?.clave === codigo) {
      return (
        <View style={estilos.prueba} testID={`pruebatelo-generando-${codigo}`}>
          <Aviso tipo="espera" mensaje={t.pruebateloGenerando} />
          <Boton etiqueta={t.pruebatelo} tipo="secundario" cargando alPresionar={() => undefined} />
        </View>
      );
    }
    if (fallo?.clave === codigo) {
      const reintentable = fallo.tipo === 'noDisponible' || fallo.tipo === 'error';
      return (
        <View style={estilos.prueba}>
          <Aviso
            tipo={fallo.tipo === 'limite' ? 'espera' : 'error'}
            mensaje={fallo.mensaje}
            testID={`pruebatelo-${fallo.tipo}-${codigo}`}
          />
          {reintentable && foto ? (
            <Boton
              etiqueta={t.reintentar}
              tipo="secundario"
              deshabilitado={pruebatelo.isPending}
              alPresionar={() => probar(codigo)}
              testID={`boton-reintentar-pruebatelo-${codigo}`}
            />
          ) : null}
        </View>
      );
    }
    if (!foto || apagado || agotadas) return null;
    return (
      <Boton
        etiqueta={t.pruebatelo}
        tipo="secundario"
        deshabilitado={pruebatelo.isPending}
        alPresionar={() => probar(codigo)}
        testID={`boton-pruebatelo-${codigo}`}
      />
    );
  };

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="asesor-app-recomendaciones"
    >
      <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={textos.volver}
          onPress={volver}
          style={[estilos.volver, { backgroundColor: colores.colorSuperficie }]}
          testID="boton-volver-recomendaciones"
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
        </Pressable>
        <View style={estilos.titulo}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
          >
            {t.recomendacionesTitulo}
          </Text>
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
            {t.resumenRasgos(rasgos.formaRostro, rasgos.tipoCabello)}
          </Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={estilos.contenido}>
        <Entrada indice={0}>
          <View
            style={[estilos.rasgos, { backgroundColor: colores.colorSuperficie }]}
            testID="rasgos-asesor"
          >
            <Text style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}>
              {t.tusRasgos}
            </Text>
            <FilaDato etiqueta={t.formaRostro} valor={rasgos.formaRostro} />
            <FilaDato etiqueta={t.tipoCabello} valor={rasgos.tipoCabello} />
            <FilaDato etiqueta={t.largoCabello} valor={rasgos.largoCabello} />
            {rasgos.notas ? <FilaDato etiqueta={t.notas} valor={rasgos.notas} /> : null}
          </View>
        </Entrada>
        <Entrada indice={1}>
          <View style={estilos.orientativo} testID="aviso-orientativo">
            <Icono nombre="alerta" color={colores.colorAcento} tamano={16} />
            <Text
              style={[
                tipografia.ayuda,
                estilos.textoOrientativo,
                { color: colores.colorTextoSecundario },
              ]}
            >
              {t.orientativo}
            </Text>
          </View>
        </Entrada>
        <Entrada indice={2}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
          >
            {t.teRecomendamos}
          </Text>
        </Entrada>
        <View accessibilityRole="radiogroup" style={estilos.lista}>
          {recomendaciones.map((recomendacion, indice) => (
            <Entrada key={recomendacion.estilo.codigo} indice={indice + 3}>
              <View style={estilos.recomendacion}>
                <TarjetaEstilo
                  recomendacion={recomendacion}
                  elegida={recomendacion.estilo.codigo === elegida.estilo.codigo}
                  alElegir={() => {
                    haptica.toque();
                    setElegidoCodigo(recomendacion.estilo.codigo);
                  }}
                />
                {panelPrueba(recomendacion.estilo.codigo)}
              </View>
            </Entrada>
          ))}
        </View>
      </ScrollView>
      <View
        style={[
          estilos.pie,
          {
            backgroundColor: colores.colorFondo,
            paddingBottom: margenes.bottom + espacios.espacio4,
          },
        ]}
      >
        <Boton
          etiqueta={t.dondeHacertelo}
          alPresionar={abrirDondeHacertelo}
          testID="boton-donde-hacertelo"
        />
      </View>
    </View>
  );
}

interface PropiedadesTarjetaEstilo {
  recomendacion: RecomendacionEstiloApp;
  elegida: boolean;
  alElegir: () => void;
}

function TarjetaEstilo({ recomendacion, elegida, alElegir }: PropiedadesTarjetaEstilo) {
  const { colores } = useTema();
  const { estilo, motivo } = recomendacion;
  const borde = elegida ? BORDE_ELEGIDA : BORDE_NORMAL;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida }}
      accessibilityHint={t.pistaRecomendacionEstilo}
      onPress={alElegir}
      style={[
        estilos.tarjeta,
        {
          backgroundColor: colores.colorSuperficie,
          borderColor: elegida ? colores.colorAcento : colores.colorBorde,
          borderWidth: borde,
          paddingHorizontal: espacios.espacioOpcion - borde,
          paddingVertical: espacios.espacio3 - borde,
        },
      ]}
      testID={`recomendacion-estilo-${estilo.codigo}`}
    >
      <View style={estilos.cabeceraTarjeta}>
        <Text style={[tipografia.opcion, { color: colores.colorTinta }]}>{estilo.nombre}</Text>
        {elegida ? <Icono nombre="destello" color={colores.colorAcentoTexto} tamano={16} /> : null}
      </View>
      <Text
        style={[
          tipografia.ayuda,
          { color: elegida ? colores.colorAcentoTexto : colores.colorTextoSecundario },
        ]}
      >
        {estilo.descripcion}
      </Text>
      <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>{motivo}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
  },
  volver: {
    alignItems: 'center',
    borderRadius: TAMANO_VOLVER / 2,
    height: TAMANO_VOLVER,
    justifyContent: 'center',
    width: TAMANO_VOLVER,
  },
  titulo: { flexShrink: 1 },
  contenido: {
    gap: espacios.espacioOpcion,
    paddingBottom: espacios.espacio5,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio4,
  },
  rasgos: {
    borderRadius: radios.radioCita,
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio3,
  },
  orientativo: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio1,
  },
  textoOrientativo: { flex: 1 },
  lista: { gap: espacios.espacioCompacto },
  recomendacion: { gap: espacios.espacioCompacto },
  prueba: { gap: espacios.espacioCompacto },
  tarjeta: { borderRadius: radios.radioCita, gap: espacios.espacio1 },
  cabeceraTarjeta: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: espacios.espacio2,
  },
  numeros: { fontVariant: ['tabular-nums'] },
  sinResultado: {
    flex: 1,
    gap: espacios.espacio4,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio4,
  },
  pie: { paddingHorizontal: espacios.espacio4, paddingTop: espacios.espacio3 },
});
