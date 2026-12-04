// Recomendaciones del asesor desde una barbería (App 2.0, nodo 59:139; T5.5, T5.7, T5.12;
// IA-04, IA-05, IA-10, RES-13, D-50). Envía la primera etiqueta de `etiquetasEstilo` del servicio
// a POST /asesor-estilo/pruebatelo; si el servicio no tiene etiquetas, oculta el botón Pruébatelo.
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type CodigoEstiloCorte,
  type RecomendacionEstilo,
  useGenerarPruebatelo,
  useResultadoAsesor,
} from '@/api/asesor';
import { ErrorApi } from '@/api/cliente';
import { descartarFotoAsesor, useFotoAsesor } from '@/asesor/foto-asesor';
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
import { rutaPaso } from '@/reserva/estado-reserva';
import { textos } from '@/textos';
import { espacios, ForzarModo, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.asesor;
const tDetalle = textos.detalleBarberia;
const TAMANO_VOLVER = 44;
const MAXIMO_RECOMENDACIONES = 3;
const BORDE_ELEGIDA = 2;
const BORDE_NORMAL = 1;

export default function Recomendaciones() {
  return (
    <ForzarModo modo="oscuro">
      <StatusBar style="light" />
      <ContenidoRecomendaciones />
    </ForzarModo>
  );
}

function ContenidoRecomendaciones() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const id = String(parametros.id);
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const { data: resultado } = useResultadoAsesor(id);
  const recomendaciones = resultado?.recomendaciones.slice(0, MAXIMO_RECOMENDACIONES) ?? [];
  const [elegidoId, setElegidoId] = useState<string | null>(null);
  const elegida =
    recomendaciones.find((recomendacion) => recomendacion.servicio.id === elegidoId) ??
    recomendaciones[0];
  const sinResultado = recomendaciones.length === 0;
  const foto = useFotoAsesor(id);
  const pruebatelo = useGenerarPruebatelo(id);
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
    else router.replace({ pathname: '/(cliente)/barberias/[id]/asesor', params: { id } });
  };

  const reservar = () => {
    if (!elegida || !resultado) return;
    descartarFotoAsesor();
    setSimuladas({});
    setFallo(null);
    router.push(
      rutaPaso('barbero', {
        barberiaId: id,
        servicioId: elegida.servicio.id,
        barberoId: null,
        consultaEstiloId: resultado.consultaId,
      }),
    );
  };

  if (sinResultado || !resultado || !elegida) {
    return (
      <View
        style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
        testID="recomendaciones-sin-resultado"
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

  const probar = (servicioId: string, estilo: CodigoEstiloCorte) => {
    if (!foto || pruebatelo.isPending) return;
    setFallo(null);
    pruebatelo.mutate(
      { clave: servicioId, estilo },
      {
        onSuccess: (datos) => {
          haptica.exito();
          setSimuladas((actuales) => ({
            ...actuales,
            [servicioId]: `data:${datos.tipoMime};base64,${datos.imagen}`,
          }));
          setRestantes({
            clave: servicioId,
            cantidad: datos.pruebasRestantes,
            renuevaEn: datos.renuevaEn,
          });
          pruebatelo.reset();
        },
        onError: (error) => {
          haptica.error();
          const nuevo = falloPruebateloDe(servicioId, error);
          setFallo(nuevo);
          if (nuevo.tipo === 'apagado') setApagado(true);
          if (nuevo.tipo === 'limite') {
            setRestantes({
              clave: servicioId,
              cantidad: 0,
              renuevaEn: error instanceof ErrorApi ? renovacionDe(error) : null,
            });
          }
        },
      },
    );
  };

  // D-50: Pruébatelo solo se muestra si el servicio tiene al menos una etiqueta de ESTILOS_CORTE.
  const panelPrueba = (recomendacion: RecomendacionEstilo) => {
    const servicioId = recomendacion.servicio.id;
    const estilo = recomendacion.servicio.etiquetasEstilo[0];
    if (!conPruebatelo || !estilo) return null;
    const simulada = simuladas[servicioId];
    if (simulada && foto) {
      return (
        <View style={estilos.prueba} testID={`pruebatelo-resultado-${servicioId}`}>
          <DeslizadorAntesDespues
            antes={foto}
            despues={simulada}
            testID={`deslizador-${servicioId}`}
          />
          {restantes?.clave === servicioId ? (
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
    if (pruebatelo.isPending && pruebatelo.variables?.clave === servicioId) {
      return (
        <View style={estilos.prueba} testID={`pruebatelo-generando-${servicioId}`}>
          <Aviso tipo="espera" mensaje={t.pruebateloGenerando} />
          <Boton etiqueta={t.pruebatelo} tipo="secundario" cargando alPresionar={() => undefined} />
        </View>
      );
    }
    if (fallo?.clave === servicioId) {
      const reintentable = fallo.tipo === 'noDisponible' || fallo.tipo === 'error';
      return (
        <View style={estilos.prueba}>
          <Aviso
            tipo={fallo.tipo === 'limite' ? 'espera' : 'error'}
            mensaje={fallo.mensaje}
            testID={`pruebatelo-${fallo.tipo}-${servicioId}`}
          />
          {reintentable && foto ? (
            <Boton
              etiqueta={t.reintentar}
              tipo="secundario"
              deshabilitado={pruebatelo.isPending}
              alPresionar={() => probar(servicioId, estilo)}
              testID={`boton-reintentar-pruebatelo-${servicioId}`}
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
        alPresionar={() => probar(servicioId, estilo)}
        testID={`boton-pruebatelo-${servicioId}`}
      />
    );
  };

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="asesor-recomendaciones"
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
            <Entrada key={recomendacion.servicio.id} indice={indice + 3}>
              <View style={estilos.recomendacion}>
                <TarjetaRecomendacion
                  recomendacion={recomendacion}
                  elegida={recomendacion.servicio.id === elegida.servicio.id}
                  alElegir={() => {
                    haptica.toque();
                    setElegidoId(recomendacion.servicio.id);
                  }}
                />
                {panelPrueba(recomendacion)}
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
        <Boton etiqueta={t.reservarCorte} alPresionar={reservar} testID="boton-reservar-corte" />
      </View>
    </View>
  );
}

interface PropiedadesTarjeta {
  recomendacion: RecomendacionEstilo;
  elegida: boolean;
  alElegir: () => void;
}

function TarjetaRecomendacion({ recomendacion, elegida, alElegir }: PropiedadesTarjeta) {
  const { colores } = useTema();
  const { servicio, motivo, barberos } = recomendacion;
  const borde = elegida ? BORDE_ELEGIDA : BORDE_NORMAL;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida }}
      accessibilityHint={t.pistaRecomendacion}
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
      testID={`recomendacion-${servicio.id}`}
    >
      <Text style={[tipografia.opcion, { color: colores.colorTinta }]}>{servicio.nombre}</Text>
      <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>{motivo}</Text>
      <Text
        style={[
          tipografia.detalleFuerte,
          estilos.numeros,
          { color: elegida ? colores.colorAcentoTexto : colores.colorTinta },
        ]}
      >
        {tDetalle.precioDuracion(
          tDetalle.precio(servicio.precio),
          tDetalle.duracion(servicio.duracionMinutos),
        )}
      </Text>
      {barberos.length ? (
        <View style={estilos.barberos}>
          <Icono nombre="usuario" color={colores.colorTextoSecundario} tamano={14} />
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
            {t.conBarberos(barberos.map((barbero) => barbero.nombreVisible))}
          </Text>
        </View>
      ) : null}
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
  numeros: { fontVariant: ['tabular-nums'] },
  barberos: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  sinResultado: {
    flex: 1,
    gap: espacios.espacio4,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio4,
  },
  pie: { paddingHorizontal: espacios.espacio4, paddingTop: espacios.espacio3 },
});
