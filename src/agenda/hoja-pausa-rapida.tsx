// Hoja inferior de pausa rápida del barbero desde Hoy (E4D.A, T10.4; RN-10, D-42).
// Permite bloquear 15, 30 o 60 min desde el siguiente bloque de 15 min con motivo "Pausa".
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ErrorApi } from '@/api/cliente';
import { useEnLinea } from '@/api/conexion';
import type { Bloqueo, CitaAgenda, JornadaAgenda } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { Chip } from '@/componentes/chip';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { horaLocal } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

import {
  calcularPausaRapida,
  citasEnConflicto,
  DURACIONES_PAUSA_RAPIDA,
  type DuracionPausaRapida,
  rangoCruzaBloqueo,
  useCrearBloqueo,
} from './bloqueos';

const t = textos.bloqueos.pausaRapida;

interface PropiedadesHojaPausaRapida {
  visible: boolean;
  alCerrar: () => void;
  barberiaId: string;
  barberoId: string;
  fecha: string;
  zona: string;
  ahora: Date;
  jornada: JornadaAgenda | null;
  citas: readonly CitaAgenda[];
  bloqueos: readonly Bloqueo[];
}

export function HojaPausaRapida({
  visible,
  alCerrar,
  barberiaId,
  barberoId,
  fecha,
  zona,
  ahora,
  jornada,
  citas,
  bloqueos,
}: PropiedadesHojaPausaRapida) {
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();
  const crear = useCrearBloqueo(barberiaId);
  const { reset: reiniciarMutacion } = crear;
  const enviando = useRef(false);
  const [duracion, setDuracion] = useState<DuracionPausaRapida>(30);

  useEffect(() => {
    if (!visible) {
      enviando.current = false;
      reiniciarMutacion();
    }
  }, [reiniciarMutacion, visible]);

  const pausa = calcularPausaRapida(ahora, duracion, jornada, fecha, zona);
  const cruzaBloqueo =
    !pausa.fueraDeJornada && rangoCruzaBloqueo(pausa.iniciaEn, pausa.terminaEn, bloqueos);
  const conflictos = citasEnConflicto(crear.error);
  const citasPorId = new Map(citas.map((cita) => [cita.id, cita]));

  const mensajeError = (() => {
    if (!crear.error || conflictos !== null) return null;
    if (crear.error instanceof ErrorApi) {
      const propio =
        textos.bloqueos.mensajes[crear.error.codigo as keyof typeof textos.bloqueos.mensajes];
      if (propio) return propio;
    }
    return mensajeDeError(crear.error);
  })();

  const avisoJornada = !pausa.fueraDeJornada
    ? null
    : pausa.motivoFuera === 'sinJornada' || !jornada
      ? t.sinJornada
      : t.fueraDeJornada(jornada.inicio, jornada.fin);

  const elegirDuracion = (valor: DuracionPausaRapida) => {
    setDuracion(valor);
    if (crear.error) reiniciarMutacion();
  };

  // D-142: mientras guarda no la cierran el velo, el gesto ni «Cerrar».
  const cerrar = () => {
    if (!crear.isPending) alCerrar();
  };

  const confirmar = () => {
    if (pausa.fueraDeJornada || cruzaBloqueo || enviando.current || crear.isPending) return;
    enviando.current = true;
    crear.mutate(
      {
        barberoId,
        iniciaEn: pausa.iniciaEn,
        terminaEn: pausa.terminaEn,
        motivo: t.motivo,
      },
      {
        onSuccess: (bloqueo) => {
          haptica.exito();
          alCerrar();
          avisoBreve.mostrar(
            bloqueo.estado === 'PENDIENTE'
              ? t.porAprobar(pausa.desde, pausa.hasta)
              : t.creada(pausa.desde, pausa.hasta),
          );
        },
        onError: () => {
          haptica.error();
        },
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  };

  return (
    <HojaInferior
      visible={visible}
      alCerrar={cerrar}
      etiquetaCerrar={t.cerrar}
      testID="hoja-pausa-rapida"
    >
      <View style={estilos.cabecera}>
        <TituloDestacado
          tramos={[t.titulo[0], { texto: t.titulo[1] }]}
          estilo={tipografia.titulo}
        />
        <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
          {t.subtitulo}
        </Text>
      </View>

      <View style={estilos.chips} testID="chips-duracion-pausa">
        {DURACIONES_PAUSA_RAPIDA.map((minutos) => (
          <Chip
            key={minutos}
            etiqueta={t.duracion(minutos)}
            seleccionado={duracion === minutos}
            alPresionar={() => elegirDuracion(minutos)}
            testID={`chip-pausa-${minutos}`}
          />
        ))}
      </View>

      <View
        style={[
          estilos.resumenRango,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
        testID="rango-pausa-rapida"
      >
        <Text style={[tipografia.cuerpoFuerte, estilos.cifra, { color: colores.colorTinta }]}>
          {t.rango(pausa.desde, pausa.hasta)}
        </Text>
      </View>

      {avisoJornada ? (
        <Aviso tipo="espera" mensaje={avisoJornada} testID="aviso-pausa-fuera-jornada" />
      ) : cruzaBloqueo ? (
        <Aviso tipo="espera" mensaje={textos.bloqueos.yaBloqueado} testID="aviso-pausa-bloqueada" />
      ) : null}

      {conflictos !== null ? (
        <View style={estilos.bloqueConflicto} testID="conflicto-pausa-rapida">
          <Aviso mensaje={t.conflicto(Math.max(conflictos.length, 1))} />
          {conflictos.map((conflicto) => {
            const detalle = citasPorId.get(conflicto.id);
            const desde = horaLocal(conflicto.iniciaEn, zona);
            const hasta = horaLocal(conflicto.terminaEn, zona);
            const cliente = detalle?.cliente.nombre ?? textos.bloqueos.citaSinDatos;
            const servicio = detalle?.servicio.nombre;
            return (
              <View
                key={conflicto.id}
                style={[
                  estilos.filaConflicto,
                  { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
                ]}
                testID={`conflicto-cita-${conflicto.id}`}
              >
                <Text
                  style={[
                    tipografia.textoChicoFuerte,
                    estilos.cifra,
                    { color: colores.colorTinta },
                  ]}
                >
                  {textos.bloqueos.rangoValor(desde, hasta)}
                </Text>
                <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                  {servicio ? `${cliente} · ${servicio}` : cliente}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}

      {mensajeError ? <Aviso mensaje={mensajeError} testID="error-pausa-rapida" /> : null}

      <View style={estilos.acciones}>
        <NotaSinConexion />
        <Boton
          etiqueta={t.confirmarConDuracion(duracion)}
          cargando={crear.isPending}
          deshabilitado={!enLinea || pausa.fueraDeJornada || cruzaBloqueo}
          alPresionar={confirmar}
          testID="boton-confirmar-pausa"
        />
        <Boton
          etiqueta={t.cerrar}
          tipo="texto"
          deshabilitado={crear.isPending}
          alPresionar={cerrar}
          testID="boton-cancelar-pausa"
        />
      </View>
    </HojaInferior>
  );
}

const estilos = StyleSheet.create({
  cabecera: { gap: espacios.espacio1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
  resumenRango: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  cifra: { fontVariant: ['tabular-nums'] },
  bloqueConflicto: { gap: espacios.espacio2 },
  filaConflicto: {
    borderRadius: radios.radioChico,
    borderWidth: 1,
    gap: 2,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacio2,
  },
  acciones: { gap: espacios.espacio2 },
});
