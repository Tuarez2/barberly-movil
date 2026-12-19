// Tocar un tramo libre de la línea de tiempo ofrece registrar una cita ahí o bloquear el rango
// (D-107, T10.106). Los tramos que ya pasaron no llegan aquí: no tienen acción.
import { useRouter } from 'expo-router';
import { Text } from 'react-native';

import { useEnLinea } from '@/api/conexion';
import { FilaOpcion } from '@/componentes/fila-opcion';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { tipografia, useTema } from '@/tema';
import { textos } from '@/textos';

import { rutaBloquear } from './bloqueos';

const t = textos.agenda.tramoLibre;

export interface TramoLibreElegido {
  desde: string;
  hasta: string;
}

interface PropiedadesHojaTramoLibre {
  // null: la hoja está cerrada.
  tramo: TramoLibreElegido | null;
  fecha: string;
  alCerrar: () => void;
}

export function HojaTramoLibre({ tramo, fecha, alCerrar }: PropiedadesHojaTramoLibre) {
  const router = useRouter();
  const { colores } = useTema();
  const enLinea = useEnLinea();
  if (!tramo) return null;

  return (
    <HojaInferior visible alCerrar={alCerrar} etiquetaCerrar={t.cerrar} testID="hoja-tramo-libre">
      <Text
        accessibilityRole="header"
        style={[tipografia.tituloHoja, { color: colores.colorTinta }]}
        testID="titulo-tramo-libre"
      >
        {t.titulo(tramo.desde, tramo.hasta)}
      </Text>
      <FilaOpcion
        primera
        icono="calendario"
        etiqueta={t.registrarAqui}
        alPresionar={
          enLinea
            ? () => {
                alCerrar();
                router.push({
                  pathname: '/(barbero)/agenda/citas/nueva',
                  params: { fecha, hora: tramo.desde },
                });
              }
            : undefined
        }
        testID="tramo-registrar-cita"
      />
      <FilaOpcion
        icono="candado"
        etiqueta={textos.agenda.bloquearHorario}
        alPresionar={
          enLinea
            ? () => {
                alCerrar();
                router.push(rutaBloquear({ fecha, desde: tramo.desde, hasta: tramo.hasta }));
              }
            : undefined
        }
        testID="tramo-bloquear"
      />
    </HojaInferior>
  );
}
