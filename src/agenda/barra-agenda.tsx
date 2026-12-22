// El botón «+» del menú compartido abre las acciones de agenda.
import { useRouter } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useState } from 'react';
import { Text } from 'react-native';

import { useEnLinea } from '@/api/conexion';
import { FilaOpcion } from '@/componentes/fila-opcion';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { MarcoNavFlotante } from '@/componentes/marco-nav-flotante';
import { PESTANAS_BARBERO } from '@/componentes/pestanas-por-rol';
import { tipografia, useTema } from '@/tema';
import { textos } from '@/textos';

import { esFechaValida } from './agenda';
import { rutaBloquear } from './bloqueos';

export function BarraAgenda(props: BottomTabBarProps) {
  const router = useRouter();
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const [agregando, setAgregando] = useState(false);
  const { state } = props;
  const parametros = state.routes[state.index]?.params as { fecha?: unknown } | undefined;
  const fecha = esFechaValida(parametros?.fecha) ? parametros.fecha : undefined;

  return (
    <>
      <MarcoNavFlotante
        {...props}
        pestanas={PESTANAS_BARBERO}
        alAccionar={() => setAgregando(true)}
      />
      {agregando ? (
        <HojaInferior
          visible
          alCerrar={() => setAgregando(false)}
          etiquetaCerrar={textos.agenda.premium.cerrarAcciones}
          testID="hoja-acciones-agenda"
        >
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloHoja, { color: colores.colorTinta }]}
          >
            {textos.agenda.premium.acciones}
          </Text>
          <FilaOpcion
            primera
            icono="calendario"
            etiqueta={textos.agenda.registrarCita}
            testID="accion-agenda-registrar-cita"
            alPresionar={
              enLinea
                ? () => {
                    setAgregando(false);
                    router.push({
                      pathname: '/(barbero)/agenda/citas/nueva',
                      params: fecha ? { fecha } : {},
                    });
                  }
                : undefined
            }
          />
          <FilaOpcion
            icono="reloj"
            etiqueta={textos.agenda.premium.pausa}
            alPresionar={
              enLinea
                ? () => {
                    setAgregando(false);
                    router.navigate({
                      pathname: '/(barbero)/agenda/(pestanas)/hoy',
                      params: { pausa: String(Date.now()) },
                    });
                  }
                : undefined
            }
          />
          <FilaOpcion
            icono="candado"
            etiqueta={textos.agenda.bloquearHorario}
            testID="accion-agenda-bloquear-horario"
            alPresionar={
              enLinea
                ? () => {
                    setAgregando(false);
                    router.push(rutaBloquear(fecha ? { fecha } : {}));
                  }
                : undefined
            }
          />
        </HojaInferior>
      ) : null}
    </>
  );
}
