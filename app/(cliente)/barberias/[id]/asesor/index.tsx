// Asesor de estilo: "Descubre tu estilo" (App 2.0, nodo 73:665; T5.2, IA-01, RN-28, HU-IA-01,
// D-39). Sin consentimiento pide la casilla y lo guarda con PUT /usuarios/yo/consentimiento-ia al
// elegir selfie o galería. Con consentimiento queda un estado provisional: la cámara (58:135) y el
// análisis llegan con T5.4. El diseño la pinta siempre oscura. El contador de consultas del diseño
// espera a GET /usuarios/yo con `consultasIaRestantes` (T5.8).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCambiarConsentimientoIa } from '@/api/asesor';
import { useBarberia } from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Icono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { conAlfa, espacios, ForzarModo, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.asesor;
const ELEGIR_BARBERIA = '/(cliente)/asesor';

// Medidas del diseño (73:665): botón cerrar de 44 px, muestra de 232 px con la guía de 120 × 160 y
// la casilla de 24 px. La muestra no usa fotos: la guía del rostro se dibuja con un borde.
const TAMANO_CERRAR = 44;
const ALTO_MUESTRA = 232;
const GUIA = { ancho: 120, alto: 160, arriba: 22 } as const;
const TAMANO_CASILLA = 24;
const ALFA_INSIGNIA = 0.18;
const ALFA_GUIA = 0.7;

export default function Asesor() {
  return (
    <ForzarModo modo="oscuro">
      <StatusBar style="light" />
      <ContenidoAsesor />
    </ForzarModo>
  );
}

function ContenidoAsesor() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const id = String(parametros.id);
  const router = useRouter();
  const { perfil } = useSesion();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const barberia = useBarberia(id);
  const consentimiento = useCambiarConsentimientoIa();
  const [acepta, setAcepta] = useState(false);

  if (!perfil) return <PantallaCarga />;

  const cerrar = () => (router.canGoBack() ? router.back() : router.replace(ELEGIR_BARBERIA));
  const noEncontrada =
    barberia.error instanceof ErrorApi && barberia.error.codigo === 'NO_ENCONTRADO';
  const conConsentimiento = perfil.consentimientoIaEn !== null;

  const aceptar = () => {
    if (!acepta || consentimiento.isPending) return;
    consentimiento.mutate(true, {
      onSuccess: () => haptica.exito(),
      onError: () => haptica.error(),
    });
  };

  const alternar = () => {
    haptica.toque();
    setAcepta((actual) => !actual);
  };

  const marco = (contenido: ReactNode, acciones?: ReactNode) => (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]} testID="asesor">
      <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.cerrar}
          onPress={() => {
            haptica.toque();
            cerrar();
          }}
          style={[estilos.cerrar, { backgroundColor: colores.colorSuperficie }]}
          testID="boton-cerrar-asesor"
        >
          <View style={estilos.equis}>
            <Icono nombre="mas" color={colores.colorTinta} tamano={20} />
          </View>
        </Pressable>
        <View style={estilos.titulo}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
          >
            {t.titulo}
          </Text>
          {barberia.data ? (
            <Text
              numberOfLines={1}
              style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
              testID="nombre-barberia"
            >
              {barberia.data.nombre}
            </Text>
          ) : null}
        </View>
        <View
          style={[
            estilos.insignia,
            { backgroundColor: conAlfa(colores.colorAcento, ALFA_INSIGNIA) },
          ]}
        >
          <Icono nombre="destello" color={colores.colorAcentoTexto} tamano={14} />
          <Text style={[tipografia.ayudaFuerte, { color: colores.colorAcentoTexto }]}>{t.ia}</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={estilos.contenido}>{contenido}</ScrollView>
      {acciones ? (
        <View style={[estilos.acciones, { paddingBottom: margenes.bottom + espacios.espacio4 }]}>
          {acciones}
        </View>
      ) : null}
    </View>
  );

  if (noEncontrada) {
    return marco(
      <Entrada>
        <View style={estilos.estado} testID="asesor-barberia-no-disponible">
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloEstado, { color: colores.colorTinta }]}
          >
            {textos.detalleBarberia.noDisponibleTitulo}
          </Text>
          <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
            {textos.detalleBarberia.noDisponible}
          </Text>
          <Boton etiqueta={textos.volver} tipo="secundario" alPresionar={cerrar} />
        </View>
      </Entrada>,
    );
  }

  const privacidad = (
    <Entrada indice={2}>
      <View
        style={[estilos.privacidad, { backgroundColor: colores.colorSuperficie }]}
        testID="aviso-privacidad"
      >
        <Icono nombre="escudo" color={colores.colorExito} tamano={20} />
        <Text
          style={[tipografia.detalle, estilos.flexible, { color: colores.colorTextoSecundario }]}
        >
          {t.privacidad}
        </Text>
      </View>
    </Entrada>
  );

  // Provisional hasta T5.4: con el consentimiento dado, aquí va la cámara.
  if (conConsentimiento) {
    return marco(
      <>
        <Entrada indice={0}>
          <Muestra />
        </Entrada>
        <Entrada indice={1}>
          <View style={estilos.encabezado} testID="asesor-listo">
            <TituloDestacado tramos={[t.listoTitulo[0], { texto: t.listoTitulo[1] }]} />
            <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
              {t.listo}
            </Text>
          </View>
        </Entrada>
        {privacidad}
      </>,
    );
  }

  return marco(
    <>
      <Entrada indice={0}>
        <Muestra />
      </Entrada>
      <Entrada indice={1}>
        <TituloDestacado tramos={[t.descubre[0], { texto: t.descubre[1] }]} />
      </Entrada>
      {privacidad}
      <Entrada indice={3}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={t.acepto}
          accessibilityHint={t.pistaAcepto}
          accessibilityState={{ checked: acepta, disabled: consentimiento.isPending }}
          disabled={consentimiento.isPending}
          onPress={alternar}
          style={estilos.consentimiento}
          testID="casilla-consentimiento"
        >
          <View
            style={[
              estilos.casilla,
              acepta
                ? { backgroundColor: colores.colorPrimario, borderColor: colores.colorPrimario }
                : { borderColor: colores.colorTextoSecundario },
            ]}
          >
            {acepta ? (
              <Icono nombre="check" color={colores.colorSobrePrimario} tamano={14} />
            ) : null}
          </View>
          <Text
            style={[tipografia.textoChicoFuerte, estilos.flexible, { color: colores.colorTinta }]}
          >
            {t.acepto}
          </Text>
        </Pressable>
      </Entrada>
      {consentimiento.isError ? (
        <Aviso mensaje={mensajeDeError(consentimiento.error)} testID="aviso-consentimiento" />
      ) : null}
    </>,
    <>
      <Boton
        etiqueta={t.tomarSelfie}
        deshabilitado={!acepta}
        cargando={consentimiento.isPending}
        alPresionar={aceptar}
        testID="boton-tomar-selfie"
      />
      <Boton
        etiqueta={t.elegirGaleria}
        tipo="secundario"
        deshabilitado={!acepta || consentimiento.isPending}
        alPresionar={aceptar}
        testID="boton-elegir-galeria"
      />
    </>,
  );
}

// Muestra del análisis (73:681): guía del rostro y dos etiquetas sobre la superficie. Es una
// ilustración fija, sin fotos; nunca la foto del cliente (RN-27).
function Muestra() {
  const { colores } = useTema();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t.descripcionMuestra}
      style={[estilos.muestra, { backgroundColor: colores.colorSuperficie }]}
    >
      <View
        pointerEvents="none"
        style={[estilos.guia, { borderColor: conAlfa(colores.colorAcento, ALFA_GUIA) }]}
      />
      <View
        style={[estilos.etiqueta, estilos.etiquetaArriba, { backgroundColor: colores.colorFondo }]}
      >
        <Text style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}>
          {t.muestraRostro}
        </Text>
      </View>
      <View
        style={[estilos.etiqueta, estilos.etiquetaAbajo, { backgroundColor: colores.colorAcento }]}
      >
        <Icono nombre="destello" color={colores.colorFondo} tamano={12} />
        <Text style={[tipografia.ayudaFuerte, { color: colores.colorFondo }]}>
          {t.muestraCorte}
        </Text>
      </View>
    </View>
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
  cerrar: {
    alignItems: 'center',
    borderRadius: TAMANO_CERRAR / 2,
    height: TAMANO_CERRAR,
    justifyContent: 'center',
    width: TAMANO_CERRAR,
  },
  // El ícono "mas" girado 45° es la equis del diseño (73:668).
  equis: { transform: [{ rotate: '45deg' }] },
  titulo: { flex: 1 },
  insignia: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    flexDirection: 'row',
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
  },
  contenido: {
    gap: espacios.espacioOpcion,
    paddingHorizontal: espacios.espacio5,
    paddingVertical: espacios.espacio4,
  },
  muestra: { borderRadius: radios.radioPestana, height: ALTO_MUESTRA, overflow: 'hidden' },
  guia: {
    alignSelf: 'center',
    borderRadius: GUIA.ancho / 2,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    height: GUIA.alto,
    position: 'absolute',
    top: GUIA.arriba,
    width: GUIA.ancho,
  },
  etiqueta: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    left: espacios.espacio3,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
    position: 'absolute',
  },
  etiquetaArriba: { top: espacios.espacioOpcion },
  etiquetaAbajo: { bottom: espacios.espacioOpcion },
  encabezado: { gap: espacios.espacio2 },
  privacidad: {
    alignItems: 'flex-start',
    borderRadius: radios.radioTarjeta,
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio3,
  },
  flexible: { flex: 1 },
  consentimiento: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: TAMANO_CERRAR,
  },
  casilla: {
    alignItems: 'center',
    borderRadius: radios.radioChico,
    borderWidth: 1.5,
    height: TAMANO_CASILLA,
    justifyContent: 'center',
    width: TAMANO_CASILLA,
  },
  acciones: { gap: espacios.espacio3, paddingHorizontal: espacios.espacio4 },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5 },
});
