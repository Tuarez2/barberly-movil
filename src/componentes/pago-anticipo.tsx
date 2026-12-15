import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, Text } from 'react-native';

import { abrirAnticipo, claveCita, CLAVE_MIS_CITAS } from '@/api/citas';
import { useEnLinea } from '@/api/conexion';
import type { Cita } from '@/api/contrato';
import { espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';

import { Aviso } from './aviso';
import { Boton } from './boton';
import { Tarjeta } from './tarjeta';

const t = textos.anticipo;

export function PagoAnticipo({ cita }: { cita: Cita }) {
  const { colores } = useTema();
  const consultas = useQueryClient();
  const enLinea = useEnLinea();
  const [acepto, cambiarAceptacion] = useState(false);
  const [ahora, actualizarHora] = useState(Date.now);
  const pendiente = cita.estado === 'PENDIENTE';
  const politica = cita.politicaAnticipo;
  const pago = useMutation({
    mutationFn: async () => {
      const { url } = await abrirAnticipo(cita.id);
      await Linking.openURL(url);
    },
    gcTime: 0,
    retry: false,
  });

  useEffect(() => {
    if (!pendiente) {
      void consultas.invalidateQueries({ queryKey: CLAVE_MIS_CITAS });
      return;
    }
    const intervalo = setInterval(() => actualizarHora(Date.now()), 1000);
    const escucha = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') {
        actualizarHora(Date.now());
        void consultas.invalidateQueries({ queryKey: claveCita(cita.id) });
      }
    });
    return () => {
      clearInterval(intervalo);
      escucha.remove();
    };
  }, [pendiente, cita.id, consultas]);

  if (!politica) return null;
  const segundos = Math.ceil((Date.parse(politica.venceEn) - ahora) / 1000);
  const limite =
    partesFecha(fechaLocal(new Date(politica.devolucionHastaEn), politica.zonaHoraria)).completa +
    ', ' +
    horaLocal(politica.devolucionHastaEn, politica.zonaHoraria);
  const estilo = [tipografia.detalle, { color: colores.colorTinta }];
  return (
    <Tarjeta estilo={{ gap: espacios.espacio3 }}>
      <Text style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}>
        {t.titulo(politica.monto)}
      </Text>
      <Text style={estilo}>{t.limite(limite)}</Text>
      <Text style={estilo}>{politica.condiciones}</Text>
      {cita.anticipoAceptadoEn ? <Text style={estilo}>{t.aceptada}</Text> : null}
      {pendiente && segundos <= 0 ? <Aviso tipo="espera" mensaje={t.vencido} /> : null}
      {pendiente && segundos > 0 ? (
        <>
          <Aviso tipo="informacion" mensaje={t.prueba(Math.floor(segundos / 60), segundos % 60)} />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: acepto }}
            accessibilityLabel={t.acepto}
            onPress={() => cambiarAceptacion(!acepto)}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={[tipografia.enlace, { color: colores.colorTinta }]}>
              {acepto ? '☑ ' : '☐ '}
              {t.acepto}
            </Text>
          </Pressable>
          <Boton
            etiqueta={t.pagar}
            cargando={pago.isPending}
            deshabilitado={!acepto || !enLinea}
            alPresionar={() => pago.mutate()}
          />
          {pago.error ? <Aviso mensaje={mensajeDeError(pago.error)} /> : null}
        </>
      ) : null}
    </Tarjeta>
  );
}
