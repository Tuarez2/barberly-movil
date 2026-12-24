// Pantalla interna de Términos de uso y Política de privacidad (D-53, T5).
// Accesible con o sin sesión desde el Stack raíz; muestra el contenido resumido de legal-lopdp.md
// con el aviso de borrador y los marcadores [entre corchetes] visibles.
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFreno } from '@/utilidades/freno';
import { VERSION_TERMINOS_VIGENTE } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { type DocumentoLegal, textosLegal, type TipoDocumentoLegal } from '@/textos/legal';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const TAMANO_VOLVER = 48;
const TAMANO_ICONO_VOLVER = 20;

function resolverDocumento(valor: string | string[] | undefined): TipoDocumentoLegal {
  const clave = Array.isArray(valor) ? valor[0] : valor;
  return clave === 'privacidad' ? 'privacidad' : 'terminos';
}

export default function PantallaLegal() {
  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{ documento?: string | string[] }>();

  const tipo = resolverDocumento(parametros.documento);
  const documento: DocumentoLegal = textosLegal.documentos[tipo];

  const volver = () => {
    haptica.toque();
    if (router.canGoBack()) {
      frenar(() => router.back());
    } else {
      frenar(() => router.replace('/bienvenida' as Href));
    }
  };

  return (
    <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <ScrollView
        style={estilos.raiz}
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: espacios.espacio3,
            paddingBottom: margenes.bottom + espacios.espacio6,
          },
        ]}
        testID={`pantalla-legal-${tipo}`}
      >
        <View style={estilos.volver}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={textos.volver}
            hitSlop={4}
            onPress={volver}
            style={[
              estilos.botonVolver,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
            testID="boton-volver-legal"
          >
            <Icono nombre="atras" color={colores.colorTinta} tamano={TAMANO_ICONO_VOLVER} />
          </Pressable>
        </View>

        <Text
          accessibilityRole="header"
          style={[tipografia.tituloGrande, { color: colores.colorTinta }]}
        >
          {documento.titulo}
        </Text>
        <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
          {documento.subtitulo}
        </Text>
        <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
          {textosLegal.versionVigente(VERSION_TERMINOS_VIGENTE)}
        </Text>

        <Aviso
          tipo="informacion"
          mensaje={textosLegal.avisoBorrador}
          testID="aviso-borrador-legal"
        />

        {documento.introduccion ? (
          <Text style={[tipografia.cuerpo, { color: colores.colorTinta }]}>
            {documento.introduccion}
          </Text>
        ) : null}

        <View style={estilos.secciones}>
          {documento.secciones.map((seccion) => (
            <View
              key={seccion.titulo}
              style={[
                estilos.tarjeta,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
            >
              <Text
                accessibilityRole="header"
                style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}
              >
                {seccion.titulo}
              </Text>
              {seccion.parrafos.map((parrafo, indice) => (
                <Text
                  key={`${seccion.titulo}-${indice}`}
                  style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}
                >
                  {parrafo}
                </Text>
              ))}
            </View>
          ))}
        </View>

        <Boton
          etiqueta={documento.etiquetaOtroDocumento}
          tipo="secundario"
          alPresionar={() =>
            frenar(() => router.replace(`/legal/${documento.otroDocumento}` as Href))
          }
          testID="boton-cambiar-documento-legal"
        />
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: {
    flexGrow: 1,
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
  },
  volver: { alignItems: 'flex-start', marginBottom: espacios.espacio1 },
  botonVolver: {
    alignItems: 'center',
    borderRadius: TAMANO_VOLVER / 2,
    borderWidth: 1,
    height: TAMANO_VOLVER,
    justifyContent: 'center',
    width: TAMANO_VOLVER,
  },
  secciones: { gap: espacios.espacio3, marginTop: espacios.espacio2 },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio2,
    padding: espacios.espacio4,
  },
});
