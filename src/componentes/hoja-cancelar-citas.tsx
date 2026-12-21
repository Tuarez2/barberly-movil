// Hoja para cancelar una o varias citas como barbero, con motivo obligatorio (App 2.0: 77:1330 en el
// detalle de la cita y 78:1316 para las citas en conflicto de un bloqueo; RN-14, RN-17). La hoja
// valida el motivo (1 a 200 caracteres) y se lo entrega recortado a `alConfirmar`; la pantalla hace
// la llamada y le devuelve el error del motivo (`errorMotivo`) o el aviso (`error`).
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';

import { MAXIMO_MOTIVO_CANCELACION } from '@/api/contrato';
import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

import { Aviso } from './aviso';
import { Boton } from './boton';
import { CampoTexto } from './campo-texto';
import { HojaInferior } from './hoja-inferior';
import { TituloDestacado } from './titulo-destacado';

const t = textos.citaBarbero.hoja;

const esquemaMotivo = z.object({
  motivo: z.string().trim().min(1, t.motivoVacio).max(MAXIMO_MOTIVO_CANCELACION, t.motivoLargo),
});
type EntradaMotivo = z.input<typeof esquemaMotivo>;
type SalidaMotivo = z.output<typeof esquemaMotivo>;

interface PropiedadesHojaCancelarCitas {
  visible: boolean;
  // "Cancelar la *cita.*": el segundo tramo va en cursiva.
  titulo: readonly [string, string];
  texto: string;
  pistaMotivo: string;
  ayudaMotivo: string;
  confirmar: string;
  mantener: string;
  enviando: boolean;
  // Texto opcional de progreso al cancelar varias citas (sin liveRegion para no leer cada paso).
  progreso?: string | null;
  // Rechazo del motivo en la API (DATOS_INVALIDOS): se muestra bajo el campo.
  errorMotivo?: string | null;
  // Otro rechazo que se puede reintentar (sin conexión, INTERNO).
  error?: string | null;
  alConfirmar: (motivo: string) => void;
  alCerrar: () => void;
  testID?: string;
}

export function HojaCancelarCitas({
  visible,
  titulo,
  texto,
  pistaMotivo,
  ayudaMotivo,
  confirmar,
  mantener,
  enviando,
  progreso,
  errorMotivo,
  error,
  alConfirmar,
  alCerrar,
  testID = 'hoja-cancelar',
}: PropiedadesHojaCancelarCitas) {
  const { colores } = useTema();
  const { control, handleSubmit, reset, setError } = useForm<EntradaMotivo, unknown, SalidaMotivo>({
    resolver: zodResolver(esquemaMotivo),
    defaultValues: { motivo: '' },
  });

  // Cada apertura empieza con el campo vacío.
  useEffect(() => {
    if (visible) reset({ motivo: '' });
  }, [visible, reset]);

  useEffect(() => {
    if (errorMotivo) setError('motivo', { message: errorMotivo });
  }, [errorMotivo, setError]);

  const cerrar = () => {
    if (!enviando) alCerrar();
  };

  return (
    <HojaInferior
      visible={visible}
      alCerrar={cerrar}
      etiquetaCerrar={mantener}
      desplazable
      testID={testID}
    >
      <View style={estilos.cabecera}>
        <TituloDestacado
          tramos={[titulo[0], { texto: titulo[1] }]}
          estilo={tipografia.tituloHoja}
        />
        <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
          {texto}
        </Text>
      </View>
      <Controller
        control={control}
        name="motivo"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={t.motivo}
            placeholder={pistaMotivo}
            ayuda={ayudaMotivo}
            maxLength={MAXIMO_MOTIVO_CANCELACION}
            editable={!enviando}
            returnKeyType="done"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            testID="campo-motivo"
          />
        )}
      />
      {progreso ? (
        <Text
          style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}
          testID="progreso-cancelar-citas"
        >
          {progreso}
        </Text>
      ) : null}
      {error ? <Aviso mensaje={error} testID="aviso-hoja" /> : null}
      <Boton
        etiqueta={confirmar}
        tipo="peligro"
        cargando={enviando}
        alPresionar={() => void handleSubmit(({ motivo }) => alConfirmar(motivo))()}
        testID="boton-confirmar-cancelar"
      />
      <Boton
        etiqueta={mantener}
        tipo="secundario"
        deshabilitado={enviando}
        alPresionar={cerrar}
        testID="boton-mantener"
      />
    </HojaInferior>
  );
}

const estilos = StyleSheet.create({
  cabecera: { gap: espacios.espacioIcono },
});
