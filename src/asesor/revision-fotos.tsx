// Pantalla «Revisa tus fotos» (D-103, T10.84): antes de analizar se ven las fotos tomadas, cada una
// se puede ver en grande o repetir, y la foto de lado y la nuca se agregan desde aquí. El análisis solo
// se envía al tocar «Analizar mis fotos». Las fotos son archivos temporales de la caché (RN-27):
// las imágenes usan `cachePolicy="none"` para que no se escriba ninguna copia en disco, así que solo
// existen los temporales que borra `borrarTemporales`.
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { FotosAsesor, PoseAsesor } from '@/api/asesor';
import type { LimitesIa } from '@/api/contrato';
import { simulacionDisponibleRecordada } from '@/asesor/bandera-simulacion';
import { textoRestantes } from '@/asesor/limites';
import type { EstadoFoto } from '@/asesor/recortar-foto';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono } from '@/componentes/icono';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';

const t = textos.asesor;

// Alto táctil mínimo de los botones (48 dp).
export const ALTO_TACTIL = 48;
const MINIATURA_REVISION = { ancho: 96, alto: 120 } as const;

type PoseAgregable = 'perfil' | 'nuca';

// La imagen del archivo temporal, sin ninguna copia en disco (`cachePolicy="none"`).
function FotoTemporal({
  uri,
  pose,
  ancho,
  alto,
  contentFit = 'cover',
  testID,
}: {
  uri: string;
  pose: PoseAsesor;
  ancho?: number;
  alto?: number;
  contentFit?: 'cover' | 'contain';
  testID?: string;
}) {
  const { colores } = useTema();
  return (
    <Image
      accessibilityLabel={t.revision.fotoDe[pose]}
      cachePolicy="none"
      contentFit={contentFit}
      source={{ uri }}
      style={[
        ancho && alto ? { width: ancho, height: alto } : estilos.llena,
        { backgroundColor: colores.colorSuperficie },
      ]}
      testID={testID}
      transition={0}
    />
  );
}

// D-136: cómo salió la foto. Es un aviso: recomienda repetir, pero nunca impide analizar.
function EstadoDeFoto({ estado, pose }: { estado: EstadoFoto; pose: PoseAsesor }) {
  const { colores } = useTema();
  const bien = estado === 'bien';
  const color = bien ? colores.colorExito : colores.colorAviso;
  return (
    <View style={estilos.estado} testID={`estado-${pose}`}>
      <Icono nombre={bien ? 'check' : 'alerta'} color={color} tamano={16} />
      <Text style={[tipografia.ayudaFuerte, estilos.textoEstado, { color }]}>
        {t.revision.estado[estado]}
      </Text>
    </View>
  );
}

interface PropiedadesRevision {
  estados: Partial<Record<PoseAsesor, EstadoFoto | null>>;
  fotos: Partial<FotosAsesor>;
  alRepetir: (pose: PoseAsesor) => void;
  alAgregar: (pose: PoseAgregable, origen: 'camara' | 'galeria') => void;
  alQuitarNuca: () => void;
}

export function RevisionFotos({
  estados,
  fotos,
  alRepetir,
  alAgregar,
  alQuitarNuca,
}: PropiedadesRevision) {
  const { colores } = useTema();
  const [grande, setGrande] = useState<PoseAsesor | null>(null);
  const [agregando, setAgregando] = useState<PoseAgregable | null>(null);
  const poses = (['frente', 'perfil', 'nuca'] as const).filter((pose) => fotos[pose]);
  const faltan = (['perfil', 'nuca'] as const).filter((pose) => !fotos[pose]);
  const uriGrande = grande ? fotos[grande] : undefined;
  return (
    <>
      <Entrada indice={0}>
        <View style={estilos.encabezado}>
          <TituloDestacado
            tramos={[t.revision.titulo[0], { texto: t.revision.titulo[1] }]}
            testID="titulo-revision"
          />
          <Text
            style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}
            testID="ayuda-revision"
          >
            {t.revision.ayuda}
          </Text>
        </View>
      </Entrada>
      {poses.map((pose) => {
        const uri = fotos[pose];
        if (!uri) return null;
        const etiqueta = t.revision.fotoDe[pose];
        const estado = estados[pose];
        return (
          <View
            key={pose}
            style={[estilos.tarjeta, { borderColor: colores.colorBorde }]}
            testID={`revision-${pose}`}
          >
            <Pressable
              accessibilityRole="imagebutton"
              accessibilityLabel={t.revision.verEnGrande(etiqueta)}
              onPress={() => setGrande(pose)}
              style={[
                estilos.marcoMiniatura,
                { width: MINIATURA_REVISION.ancho, height: MINIATURA_REVISION.alto },
              ]}
              testID={`miniatura-${pose}`}
            >
              <FotoTemporal
                uri={uri}
                pose={pose}
                ancho={MINIATURA_REVISION.ancho}
                alto={MINIATURA_REVISION.alto}
                testID={`imagen-${pose}`}
              />
            </Pressable>
            <View style={estilos.datos}>
              <Text
                style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}
                testID={`etiqueta-${pose}`}
              >
                {etiqueta}
              </Text>
              {pose === 'nuca' ? (
                <Text
                  style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
                  testID="ayuda-nuca"
                >
                  {t.revision.nucaAyuda}
                </Text>
              ) : null}
              {/* Sin rostro o con varios, solo la de frente lo dice: de lado el detector se equivoca
                  (puede no ver la cara o verla dos veces, D-141). */}
              {estado &&
              (pose === 'frente' || (estado !== 'sinRostro' && estado !== 'variasPersonas')) ? (
                <EstadoDeFoto estado={estado} pose={pose} />
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.revision.repetirFoto(etiqueta)}
                onPress={() => alRepetir(pose)}
                style={[estilos.accion, { borderColor: colores.colorBorde }]}
                testID={`repetir-${pose}`}
              >
                <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
                  {t.revision.repetir}
                </Text>
              </Pressable>
              {pose === 'nuca' ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.revision.quitarNuca}
                  onPress={alQuitarNuca}
                  style={estilos.accionTexto}
                  testID="quitar-nuca"
                >
                  <Text style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}>
                    {t.revision.quitarNuca}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })}
      {faltan.map((pose) => (
        <Pressable
          key={pose}
          accessibilityRole="button"
          accessibilityLabel={pose === 'perfil' ? t.revision.agregarPerfil : t.revision.agregarNuca}
          onPress={() => setAgregando(pose)}
          style={[estilos.agregar, { borderColor: colores.colorBorde }]}
          testID={`agregar-${pose}`}
        >
          <Text style={[tipografia.textoChicoFuerte, { color: colores.colorAcentoTexto }]}>
            {pose === 'perfil' ? t.revision.agregarPerfil : t.revision.agregarNuca}
          </Text>
        </Pressable>
      ))}

      <HojaInferior
        visible={agregando !== null}
        alCerrar={() => setAgregando(null)}
        etiquetaCerrar={t.revision.hoja.cerrar}
        testID="hoja-agregar-foto"
      >
        <TituloDestacado
          tramos={[t.revision.hoja.titulo[0], { texto: t.revision.hoja.titulo[1] }]}
        />
        <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
          {agregando === 'nuca' ? t.revision.hoja.nuca : t.revision.hoja.perfil}
        </Text>
        <Boton
          etiqueta={
            agregando === 'nuca' ? t.revision.hoja.camaraNuca : t.revision.hoja.camaraPerfil
          }
          alPresionar={() => {
            const pose = agregando;
            setAgregando(null);
            if (pose) alAgregar(pose, 'camara');
          }}
          testID="agregar-con-camara"
        />
        <Boton
          etiqueta={t.revision.hoja.galeria}
          tipo="secundario"
          alPresionar={() => {
            const pose = agregando;
            setAgregando(null);
            if (pose) alAgregar(pose, 'galeria');
          }}
          testID="agregar-con-galeria"
        />
      </HojaInferior>

      <Modal
        animationType="fade"
        onRequestClose={() => setGrande(null)}
        statusBarTranslucent
        transparent
        visible={Boolean(grande && uriGrande)}
      >
        <View accessibilityViewIsModal style={estilos.fondoGrande} testID="foto-grande">
          {grande && uriGrande ? (
            <FotoTemporal
              uri={uriGrande}
              pose={grande}
              contentFit="contain"
              testID="imagen-grande"
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.revision.cerrarFoto}
            onPress={() => setGrande(null)}
            style={estilos.cerrarGrande}
            testID="cerrar-foto-grande"
          >
            <Text style={[tipografia.textoChicoFuerte, estilos.textoCerrarGrande]}>
              {t.revision.cerrarFoto}
            </Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

// Acciones fijas bajo la revisión: el análisis solo se envía desde aquí.
export function AccionesRevision({
  enLinea,
  ocupado,
  simulaciones,
  renuevaEn,
  limites,
  alAnalizar,
}: {
  enLinea: boolean;
  // D-133: se está recortando una foto que aún no entró.
  ocupado: boolean;
  // Simulaciones que quedan este mes (IA-07), cuándo se renuevan y los límites de la API (D-128):
  // aquí solo se avisa cuando quedan pocas (D-136).
  simulaciones: number;
  renuevaEn: string | null;
  limites: LimitesIa | undefined;
  alAnalizar: () => void;
}) {
  const { colores } = useTema();
  const conSimulacion = simulacionDisponibleRecordada();
  const restantes = conSimulacion ? textoRestantes(simulaciones, renuevaEn, limites) : null;
  return (
    <>
      {restantes ? (
        <Text
          style={[tipografia.ayuda, estilos.centrado, { color: colores.colorTextoSecundario }]}
          testID="simulaciones-revision"
        >
          {restantes}
        </Text>
      ) : null}
      <NotaSinConexion />
      <Boton
        etiqueta={t.revision.analizar}
        deshabilitado={!enLinea || ocupado}
        alPresionar={alAnalizar}
        testID="boton-analizar-fotos"
      />
    </>
  );
}

const estilos = StyleSheet.create({
  llena: { height: '100%', width: '100%' },
  centrado: { textAlign: 'center' },
  encabezado: { gap: espacios.espacio2 },
  tarjeta: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    padding: espacios.espacio3,
  },
  marcoMiniatura: { borderRadius: radios.radioBoton, overflow: 'hidden' },
  datos: { flex: 1, gap: espacios.espacio2 },
  estado: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  textoEstado: { flexShrink: 1 },
  accion: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radios.radioBoton,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: ALTO_TACTIL,
    minWidth: ALTO_TACTIL,
    paddingHorizontal: espacios.espacio4,
  },
  accionTexto: { justifyContent: 'center', minHeight: ALTO_TACTIL },
  agregar: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    justifyContent: 'center',
    minHeight: ALTO_TACTIL + espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
  },
  fondoGrande: { backgroundColor: '#000000', flex: 1, justifyContent: 'center' },
  cerrarGrande: {
    alignItems: 'center',
    bottom: espacios.espacio5,
    justifyContent: 'center',
    minHeight: ALTO_TACTIL,
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: espacios.espacio5,
  },
  textoCerrarGrande: { color: '#FFFFFF' },
});
