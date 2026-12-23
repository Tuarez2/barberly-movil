// El barbero elige el estilo de su foto (D-131): buscador, lo que sugiere la IA, los más pedidos y las
// familias plegadas. Se elige uno y la hoja se cierra.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  buscarEstilos,
  type CodigoEstiloCorte,
  ESTILOS_CORTE,
  ESTILOS_POPULARES,
  FAMILIAS_CORTE,
  type FamiliaCorte,
} from '@/api/contrato';
import { CampoTexto } from '@/componentes/campo-texto';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.portafolio.hojaEstilo;
const ALTO_FILA = 48;

type Estilo = (typeof ESTILOS_CORTE)[number];

const POR_CODIGO = new Map<CodigoEstiloCorte, Estilo>(
  ESTILOS_CORTE.map((estilo) => [estilo.codigo, estilo]),
);
const POPULARES = ESTILOS_POPULARES.flatMap((codigo) => POR_CODIGO.get(codigo) ?? []);
const POR_FAMILIA = FAMILIAS_CORTE.map((familia) => ({
  familia,
  estilos: ESTILOS_CORTE.filter((estilo) => estilo.familia === familia),
}));

interface PropiedadesHojaEstilo {
  visible: boolean;
  elegido: CodigoEstiloCorte | null;
  // Lo que propuso la IA para la foto, si propuso algo.
  sugerido: CodigoEstiloCorte | null;
  alElegir: (codigo: CodigoEstiloCorte) => void;
  alCerrar: () => void;
}

export function HojaEstiloCorte({ visible, alCerrar, ...contenido }: PropiedadesHojaEstilo) {
  return (
    <HojaInferior
      visible={visible}
      alCerrar={alCerrar}
      etiquetaCerrar={t.cerrar}
      desplazable
      testID="hoja-estilo-corte"
    >
      <Contenido {...contenido} />
    </HojaInferior>
  );
}

type PropiedadesContenido = Pick<PropiedadesHojaEstilo, 'elegido' | 'sugerido' | 'alElegir'>;

// Aparte para que la búsqueda y las familias abiertas empiecen de cero cada vez que se abre.
function Contenido({ elegido, sugerido, alElegir }: PropiedadesContenido) {
  const { colores } = useTema();
  const [busqueda, setBusqueda] = useState('');
  const [abierta, setAbierta] = useState<FamiliaCorte | null>(null);
  const resultados = busqueda.trim() ? buscarEstilos(busqueda) : null;
  const propuesto = sugerido ? POR_CODIGO.get(sugerido) : undefined;
  const titulo = [tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }];

  const filas = (estilos: readonly Estilo[], seccion: string) =>
    estilos.map((estilo) => (
      <Pressable
        key={estilo.codigo}
        accessibilityRole="button"
        accessibilityState={{ selected: elegido === estilo.codigo }}
        onPress={() => {
          haptica.toque();
          alElegir(estilo.codigo);
        }}
        style={estilosHoja.fila}
        testID={`estilo-${seccion}-${estilo.codigo}`}
      >
        <Text style={[tipografia.cuerpo, estilosHoja.flexible, { color: colores.colorTinta }]}>
          {estilo.nombre}
        </Text>
        {elegido === estilo.codigo ? (
          <Icono nombre="check" color={colores.colorTinta} tamano={18} />
        ) : null}
      </Pressable>
    ));

  return (
    <View style={estilosHoja.contenido}>
      <CampoTexto
        etiqueta={t.buscar}
        value={busqueda}
        onChangeText={setBusqueda}
        autoCorrect={false}
        testID="campo-buscar-estilo"
      />

      {resultados ? (
        <View>
          {resultados.length === 0 ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}
            >
              {t.sinResultados}
            </Text>
          ) : (
            filas(resultados, 'busqueda')
          )}
        </View>
      ) : (
        <>
          {propuesto ? (
            <View>
              <Text accessibilityRole="header" style={titulo}>
                {t.sugerido}
              </Text>
              {filas([propuesto], 'sugerido')}
            </View>
          ) : null}
          <View>
            <Text accessibilityRole="header" style={titulo}>
              {t.populares}
            </Text>
            {filas(POPULARES, 'popular')}
          </View>
          <View>
            {POR_FAMILIA.map(({ familia, estilos }, indice) => (
              <View
                key={familia}
                style={[estilosHoja.familia, { borderColor: colores.colorBorde }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: abierta === familia }}
                  onPress={() => {
                    haptica.toque();
                    setAbierta(abierta === familia ? null : familia);
                  }}
                  style={estilosHoja.fila}
                  testID={`familia-estilo-${indice}`}
                >
                  <Text
                    style={[
                      tipografia.detalleFuerte,
                      estilosHoja.flexible,
                      { color: colores.colorTinta },
                    ]}
                  >
                    {familia}
                  </Text>
                  <Icono
                    nombre={abierta === familia ? 'arriba' : 'abajo'}
                    color={colores.colorTextoSecundario}
                    tamano={18}
                  />
                </Pressable>
                {abierta === familia ? filas(estilos, 'familia') : null}
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const estilosHoja = StyleSheet.create({
  contenido: { gap: espacios.espacio3 },
  fila: {
    alignItems: 'center',
    borderRadius: radios.radioChico,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: ALTO_FILA,
  },
  familia: { borderTopWidth: 1 },
  flexible: { flex: 1 },
});
