// Cambiar contraseña Premium (E4B.E, E4D.AF, D-56, D-114): solo para sesiones con proveedor
// de correo en Firebase. Comparte implementación entre (cliente)/perfil/cambiar-clave y
// (barbero)/agenda/perfil/cambiar-clave. Nunca registra contraseñas en logs ni las retiene en caché.
import { useMutation } from '@tanstack/react-query';
import { useRouter, useSegments } from 'expo-router';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';

import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { Icono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { cambiarClaveConCorreo, recuperarClave, tieneProveedorCorreo } from '@/firebase/acceso';
import { useSesion } from '@/sesion/proveedor-sesion';
import { espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { esCodigo, mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';
import { respaldoPerfilDeGrupo, volverORespaldo } from '@/utilidades/navegacion';

import { anuncioCambioRequisitos, revisarClaveNueva } from './clave-nueva';

const t = textos.cambiarClave;

const AREA_TACTIL_MINIMA = 44;
const TAMANO_INDICADOR = 20;
const TAMANO_CHECK = 12;

interface ErroresCampoClave {
  actual?: string;
  nueva?: string;
  confirmar?: string;
}

export default function PantallaCambiarClave() {
  const router = useRouter();
  const segmentos = useSegments();
  const respaldoVolver = respaldoPerfilDeGrupo(segmentos);
  const { colores } = useTema();
  const { perfil } = useSesion();
  const avisoBreve = useAvisoBreve();

  const [claveActual, setClaveActual] = useState('');
  const [claveNueva, setClaveNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [erroresCampo, setErroresCampo] = useState<ErroresCampoClave>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enlaceEnviado, setEnlaceEnviado] = useState(false);

  const enviandoRef = useRef(false);
  const enviandoRecuperacionRef = useRef(false);

  const mutacion = useMutation({
    mutationFn: cambiarClaveConCorreo,
    gcTime: 0,
    onSuccess: () => {
      haptica.exito();
      avisoBreve.mostrar(t.actualizada);
    },
    onError: () => {
      haptica.error();
    },
    onSettled: () => {
      enviandoRef.current = false;
    },
  });

  const recuperacion = useMutation({
    mutationFn: recuperarClave,
    onSuccess: () => {
      haptica.exito();
      setEnlaceEnviado(true);
    },
    onError: () => {
      haptica.error();
    },
    onSettled: () => {
      enviandoRecuperacionRef.current = false;
    },
  });

  if (!perfil) return <PantallaCarga />;

  const conCorreo = tieneProveedorCorreo();
  const revision = revisarClaveNueva(claveNueva, confirmacion);
  const guardando = mutacion.isPending;
  const etiquetaOlvide = recuperacion.isPending ? t.enviandoEnlace : t.olvide;

  const cambiarClaveNueva = (valor: string) => {
    const antes = revisarClaveNueva(claveNueva, confirmacion).requisitos;
    const despues = revisarClaveNueva(valor, confirmacion).requisitos;
    const anuncio = anuncioCambioRequisitos(antes, despues);
    if (anuncio) AccessibilityInfo.announceForAccessibility(anuncio);
    setClaveNueva(valor);
    setErroresCampo((prev) => ({ ...prev, nueva: undefined, confirmar: undefined }));
  };

  const cambiarConfirmacion = (valor: string) => {
    const antes = revisarClaveNueva(claveNueva, confirmacion).requisitos;
    const despues = revisarClaveNueva(claveNueva, valor).requisitos;
    const anuncio = anuncioCambioRequisitos(antes, despues);
    if (anuncio) AccessibilityInfo.announceForAccessibility(anuncio);
    setConfirmacion(valor);
    setErroresCampo((prev) => ({ ...prev, confirmar: undefined }));
  };

  const enviar = () => {
    if (enviandoRef.current || guardando) return;
    enviandoRef.current = true;
    setErrorGeneral(null);
    mutacion.reset();

    const errores: ErroresCampoClave = {};
    if (!claveActual) errores.actual = t.errores.actualVacia;
    if (revision.errorNueva) errores.nueva = revision.errorNueva;
    if (revision.errorConfirmar) errores.confirmar = revision.errorConfirmar;
    setErroresCampo(errores);

    if (Object.keys(errores).length > 0) {
      haptica.error();
      enviandoRef.current = false;
      return;
    }

    mutacion.mutate(
      { correo: perfil.correo, claveActual, claveNueva },
      {
        onSuccess: () => {
          setClaveActual('');
          setClaveNueva('');
          setConfirmacion('');
          setErroresCampo({});
          mutacion.reset();
          volverORespaldo(router, respaldoVolver);
        },
        onError: (error) => {
          if (esCodigo(error, 'auth/wrong-password', 'auth/invalid-credential')) {
            setErroresCampo((prev) => ({ ...prev, actual: t.errores.actualIncorrecta }));
            setErrorGeneral(null);
            return;
          }
          if (esCodigo(error, 'auth/weak-password')) {
            setErroresCampo((prev) => ({ ...prev, nueva: mensajeDeError(error) }));
            setErrorGeneral(null);
            return;
          }
          setErrorGeneral(mensajeDeError(error));
        },
      },
    );
  };

  const solicitarEnlace = () => {
    if (enviandoRecuperacionRef.current || recuperacion.isPending || guardando) return;
    enviandoRecuperacionRef.current = true;
    haptica.toque();
    setEnlaceEnviado(false);
    recuperacion.reset();
    recuperacion.mutate(perfil.correo);
  };

  const listaRequisitos: { clave: string; texto: string; cumplido: boolean }[] = [
    {
      clave: 'minimo',
      texto: t.requisitos.minimoCaracteres,
      cumplido: revision.requisitos.minimoCaracteres,
    },
    {
      clave: 'formato',
      texto: t.requisitos.letraYNumero,
      cumplido: revision.requisitos.letraYNumero,
    },
    {
      clave: 'coinciden',
      texto: t.requisitos.coinciden,
      cumplido: revision.requisitos.coinciden,
    },
  ];

  return (
    <PantallaFormulario
      encabezado="premium"
      titulo={t.tituloPantalla}
      respaldoVolver={respaldoVolver}
    >
      {!conCorreo ? (
        <Aviso tipo="informacion" mensaje={t.soloCorreo} testID="aviso-solo-correo" />
      ) : (
        <View style={estilos.bloque} testID="pantalla-cambiar-clave">
          {errorGeneral ? <Aviso mensaje={errorGeneral} testID="aviso-error-clave" /> : null}

          <View style={estilos.grupoActual}>
            <CampoTexto
              etiqueta={t.actual}
              esClave
              icono="candado"
              autoComplete="current-password"
              textContentType="password"
              editable={!guardando}
              value={claveActual}
              onChangeText={(valor) => {
                setClaveActual(valor);
                setErroresCampo((prev) => ({ ...prev, actual: undefined }));
              }}
              error={erroresCampo.actual}
              testID="campo-clave-actual"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={etiquetaOlvide}
              accessibilityState={{
                disabled: recuperacion.isPending || guardando,
                busy: recuperacion.isPending,
              }}
              disabled={recuperacion.isPending || guardando}
              onPress={solicitarEnlace}
              style={({ pressed }) => [
                estilos.botonOlvide,
                (recuperacion.isPending || (pressed && !guardando)) && estilos.presionado,
              ]}
              testID="boton-olvide-clave"
            >
              <Text style={[tipografia.enlace, estilos.textoOlvide, { color: colores.colorTinta }]}>
                {etiquetaOlvide}
              </Text>
            </Pressable>
            {enlaceEnviado ? (
              <Aviso tipo="informacion" mensaje={t.enlaceEnviado} testID="aviso-enlace-recuperar" />
            ) : null}
            {recuperacion.isError ? (
              <Aviso mensaje={mensajeDeError(recuperacion.error)} testID="aviso-error-recuperar" />
            ) : null}
          </View>

          <CampoTexto
            etiqueta={t.nueva}
            esClave
            icono="candado"
            autoComplete="new-password"
            textContentType="newPassword"
            editable={!guardando}
            value={claveNueva}
            onChangeText={cambiarClaveNueva}
            error={erroresCampo.nueva}
            testID="campo-clave-nueva"
          />

          <CampoTexto
            etiqueta={t.confirmar}
            esClave
            icono="candado"
            autoComplete="new-password"
            textContentType="newPassword"
            editable={!guardando}
            value={confirmacion}
            onChangeText={cambiarConfirmacion}
            onSubmitEditing={enviar}
            error={erroresCampo.confirmar}
            testID="campo-clave-confirmar"
          />

          <View style={estilos.listaRequisitos} testID="requisitos-clave">
            {listaRequisitos.map((item) => (
              <View
                key={item.clave}
                accessible
                accessibilityLabel={
                  item.cumplido
                    ? t.requisitos.cumplido(item.texto)
                    : t.requisitos.pendiente(item.texto)
                }
                style={estilos.filaRequisito}
                testID={`requisito-clave-${item.clave}`}
              >
                <View
                  style={[
                    estilos.indicador,
                    item.cumplido
                      ? { backgroundColor: colores.colorExito }
                      : {
                          borderColor: colores.colorTextoSecundario,
                          borderWidth: 1.5,
                        },
                  ]}
                >
                  {item.cumplido ? (
                    <Icono nombre="check" color={colores.colorFondo} tamano={TAMANO_CHECK} />
                  ) : null}
                </View>
                <Text
                  style={[
                    item.cumplido ? tipografia.textoChicoFuerte : tipografia.textoChico,
                    estilos.textoRequisito,
                    {
                      color: item.cumplido ? colores.colorTinta : colores.colorTextoSecundario,
                    },
                  ]}
                >
                  {item.texto}
                </Text>
              </View>
            ))}
          </View>

          <Boton
            etiqueta={t.guardar}
            cargando={guardando}
            alPresionar={enviar}
            testID="boton-guardar-clave"
          />
        </View>
      )}
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacios.espacio4 },
  grupoActual: { gap: espacios.espacio2 },
  botonOlvide: {
    alignSelf: 'flex-end',
    justifyContent: 'center',
    minHeight: AREA_TACTIL_MINIMA,
  },
  presionado: { opacity: 0.72 },
  textoOlvide: { textDecorationLine: 'underline' },
  listaRequisitos: { gap: espacios.espacio2 },
  filaRequisito: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacioCompacto,
  },
  indicador: {
    alignItems: 'center',
    borderRadius: TAMANO_INDICADOR / 2,
    flexShrink: 0,
    height: TAMANO_INDICADOR,
    justifyContent: 'center',
    width: TAMANO_INDICADOR,
  },
  textoRequisito: { flex: 1, minWidth: 0 },
});
