// Calificar / editar / ver y borrar la reseña de una cita (E4B.F, T8.16, D-57, RN-RES-A a RN-RES-C).
// Reglas clave:
// - La API decide si la cita es reseñable (`puedeResenar`); la app no calcula los 30 días.
// - Si ya existe reseña y `editableHastaEn` venció, se muestra en modo solo lectura con "Borrar reseña".
// - Al tocar un push RESENA_SOLICITADA de una cita ya reseñada se abre en edición o solo lectura (nunca duplica).
// - El error de enlace en el comentario se muestra junto al campo sin borrar lo escrito.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFreno } from '@/utilidades/freno';
import { useCita } from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import {
  esquemaCrearResena,
  esquemaEditarResena,
  MAXIMO_COMENTARIO_RESENA,
  type CitaConFoto,
  type Resena,
} from '@/api/contrato';
import { useCrearResena, useEditarResena, useEliminarResena } from '@/api/resenas';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Aviso } from '@/componentes/aviso';
import { ALTO_BARRA_INFERIOR, BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { erroresPorCampo, MENSAJES_CITA, mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';

const t = textos.resenar;
const ESTRELLAS = [1, 2, 3, 4, 5] as const;
const TAMANO_ATRAS = 44;
const TAMANO_ESTRELLA_BOTON = 48;
const TAMANO_ESTRELLA_ICONO = 32;

function puedeEditarResena(resena: Resena | null): boolean {
  if (!resena?.editableHastaEn) return false;
  const limite = Date.parse(resena.editableHastaEn);
  return !Number.isNaN(limite) && Date.now() <= limite;
}

export default function PantallaResenar() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const id = String(parametros.id);
  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const consulta = useCita(id);

  const volver = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(`/citas/${encodeURIComponent(id)}`);
  };

  const cabecera = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={textos.volver}
      testID="boton-volver"
      onPress={() => {
        haptica.toque();
        frenar(volver);
      }}
      style={[estilos.atras, { backgroundColor: colores.colorSuperficie }]}
    >
      <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
    </Pressable>
  );

  if (consulta.isPending) {
    return (
      <View
        accessibilityLabel={t.cargando}
        accessibilityRole="progressbar"
        style={[
          estilos.marco,
          { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio4 },
        ]}
        testID="esqueleto-resenar"
      >
        {cabecera}
        <Esqueleto ancho="65%" alto={32} />
        <Esqueleto ancho="85%" alto={18} />
        <Esqueleto alto={56} radio={radios.radioTarjeta} />
        <Esqueleto alto={120} radio={radios.radioTarjeta} />
      </View>
    );
  }

  const noEncontrada =
    consulta.error instanceof ErrorApi && consulta.error.codigo === 'NO_ENCONTRADO';

  if (noEncontrada) {
    return (
      <View
        style={[
          estilos.marco,
          { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio4 },
        ]}
        testID="cita-no-encontrada"
      >
        {cabecera}
        <Text accessibilityRole="header" style={[tipografia.titulo, { color: colores.colorTinta }]}>
          {textos.detalleCita.noEncontradaTitulo}
        </Text>
        <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
          {MENSAJES_CITA.NO_ENCONTRADO}
        </Text>
        <Boton
          etiqueta={textos.detalleCita.irMisCitas}
          tipo="secundario"
          alPresionar={() => frenar(volver)}
        />
      </View>
    );
  }

  if (consulta.isError || !consulta.data) {
    return (
      <View
        style={[
          estilos.marco,
          { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio4 },
        ]}
        testID="error-resenar"
      >
        {cabecera}
        <Aviso mensaje={mensajeDeError(consulta.error, MENSAJES_CITA)} />
        <Boton
          etiqueta={t.reintentar}
          tipo="secundario"
          cargando={consulta.isFetching}
          alPresionar={() => void consulta.refetch()}
          testID="boton-reintentar"
        />
      </View>
    );
  }

  const cita = consulta.data;
  const resena = cita.resena;

  if (!resena && !cita.puedeResenar) {
    return (
      <View
        style={[
          estilos.marco,
          { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio4 },
        ]}
        testID="no-puede-resenar"
      >
        {cabecera}
        <Text accessibilityRole="header" style={[tipografia.titulo, { color: colores.colorTinta }]}>
          {t.noDisponibleTitulo}
        </Text>
        <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
          {t.noDisponibleTexto}
        </Text>
        <Boton etiqueta={t.volverCita} tipo="secundario" alPresionar={() => frenar(volver)} />
      </View>
    );
  }

  return (
    <ContenidoResena
      key={resena?.id ?? 'nueva'}
      cita={cita}
      resena={resena}
      alVolver={volver}
      cabecera={cabecera}
    />
  );
}

interface PropiedadesContenidoResena {
  cita: CitaConFoto;
  resena: Resena | null;
  alVolver: () => void;
  cabecera: React.ReactNode;
}

function ContenidoResena({ cita, resena, alVolver, cabecera }: PropiedadesContenidoResena) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const crear = useCrearResena();
  const editar = useEditarResena();
  const eliminar = useEliminarResena();
  const avisoBreve = useAvisoBreve();
  const [errorBorrar, setErrorBorrar] = useState<string | null>(null);

  const esEdicion = puedeEditarResena(resena);
  const esSoloLectura = resena !== null && !esEdicion;

  const [calificacion, setCalificacion] = useState<number>(resena?.calificacion ?? 0);
  const [comentario, setComentario] = useState<string>(resena?.comentario ?? '');
  const [errorCalificacion, setErrorCalificacion] = useState<string | null>(null);
  const [errorComentario, setErrorComentario] = useState<string | null>(null);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [hojaBorrarAbierta, setHojaBorrarAbierta] = useState(false);
  const enviando = useRef(false);

  const titulo = resena ? (esSoloLectura ? t.tituloVer : t.tituloEditar) : t.tituloCrear;
  const guardando = crear.isPending || editar.isPending;

  const alEnviar = () => {
    if (enviando.current || esSoloLectura) return;
    setErrorCalificacion(null);
    setErrorComentario(null);
    setErrorGeneral(null);

    if (calificacion < 1 || calificacion > 5) {
      setErrorCalificacion(t.estrellaRequerida);
      haptica.error();
      return;
    }

    const comentarioRecortado = comentario.trim();
    const carga = resena
      ? { calificacion, comentario: comentarioRecortado.length > 0 ? comentarioRecortado : null }
      : {
          calificacion,
          ...(comentarioRecortado.length > 0 ? { comentario: comentarioRecortado } : {}),
        };

    const validacion = resena
      ? esquemaEditarResena.safeParse(carga)
      : esquemaCrearResena.safeParse(carga);

    if (!validacion.success) {
      for (const problema of validacion.error.issues) {
        const campo = problema.path[0];
        if (campo === 'comentario') setErrorComentario(problema.message);
        else if (campo === 'calificacion') setErrorCalificacion(problema.message);
        else setErrorGeneral(problema.message);
      }
      haptica.error();
      return;
    }

    enviando.current = true;
    const alError = (error: unknown) => {
      enviando.current = false;
      haptica.error();
      const campos = erroresPorCampo(error);
      if (campos.comentario) {
        setErrorComentario(campos.comentario);
        return;
      }
      if (campos.calificacion) {
        setErrorCalificacion(campos.calificacion);
        return;
      }
      setErrorGeneral(mensajeDeError(error));
    };

    const alExito = () => {
      enviando.current = false;
      haptica.exito();
      avisoBreve.mostrar(
        resena ? textos.confirmaciones.resenaGuardada : textos.confirmaciones.resenaPublicada,
      );
      alVolver();
    };

    if (resena) {
      editar.mutate(
        { citaId: cita.id, resenaId: resena.id, entrada: validacion.data },
        { onSuccess: alExito, onError: alError },
      );
      return;
    }

    crear.mutate(
      {
        citaId: cita.id,
        entrada: validacion.data as { calificacion: number; comentario?: string },
      },
      { onSuccess: alExito, onError: alError },
    );
  };

  const confirmarBorrado = () => {
    if (!resena || eliminar.isPending) return;
    setErrorGeneral(null);
    setErrorBorrar(null);
    eliminar.mutate(
      { citaId: cita.id, resenaId: resena.id },
      {
        onSuccess: () => {
          haptica.exito();
          setHojaBorrarAbierta(false);
          avisoBreve.mostrar(textos.confirmaciones.resenaBorrada);
          alVolver();
        },
        // D-140: el error se ve dentro de la hoja, junto al botón, para reintentar.
        onError: (error) => {
          haptica.error();
          setErrorBorrar(mensajeDeError(error));
        },
      },
    );
  };

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="pantalla-resenar"
    >
      <FondoBarraEstado />
      <KeyboardAwareScrollView
        bottomOffset={ALTO_BARRA_INFERIOR + espacios.espacio4}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[estilos.contenido, { paddingTop: espacios.espacio4 }]}
      >
        {cabecera}

        <Entrada indice={0}>
          <View style={estilos.encabezadoTexto}>
            <TituloDestacado tramos={[titulo[0], { texto: titulo[1] }]} testID="titulo-resenar" />
            <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
              {cita.barberia.nombre}
            </Text>
            <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
              {t.subtitulo(cita.servicio.nombre, cita.barbero.nombreVisible)}
            </Text>
          </View>
        </Entrada>

        {esSoloLectura ? (
          <Aviso tipo="informacion" mensaje={t.soloLecturaAviso} testID="aviso-solo-lectura" />
        ) : null}

        {errorGeneral ? <Aviso mensaje={errorGeneral} testID="error-general-resena" /> : null}

        <Entrada indice={1}>
          <View style={estilos.seccion}>
            <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
              {t.calificacionEtiqueta}
            </Text>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={t.calificacionEtiqueta}
              style={estilos.estrellas}
              testID="selector-estrellas"
            >
              {ESTRELLAS.map((n) => {
                const activa = n <= calificacion;
                return (
                  <Pressable
                    key={n}
                    accessibilityRole="radio"
                    accessibilityLabel={t.estrellaEtiqueta(n)}
                    accessibilityState={{ selected: calificacion === n, disabled: esSoloLectura }}
                    disabled={esSoloLectura}
                    onPress={() => {
                      haptica.toque();
                      setCalificacion(n);
                      setErrorCalificacion(null);
                    }}
                    style={estilos.botonEstrella}
                    testID={`estrella-${n}`}
                  >
                    <Icono
                      nombre="estrella"
                      tamano={TAMANO_ESTRELLA_ICONO}
                      color={activa ? colores.colorAcentoTexto : colores.colorTextoSecundario}
                      relleno={activa ? colores.colorAcentoTexto : 'none'}
                    />
                  </Pressable>
                );
              })}
            </View>
            {errorCalificacion ? (
              <Text
                accessibilityRole="alert"
                style={[tipografia.ayuda, { color: colores.colorError }]}
                testID="error-calificacion"
              >
                {errorCalificacion}
              </Text>
            ) : null}
          </View>
        </Entrada>

        <Entrada indice={2}>
          {esSoloLectura ? (
            <View
              style={[
                estilos.tarjetaComentario,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID="comentario-solo-lectura"
            >
              <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
                {t.comentarioEtiqueta}
              </Text>
              <Text
                style={[
                  tipografia.cuerpo,
                  { color: resena?.comentario ? colores.colorTinta : colores.colorTextoSecundario },
                ]}
              >
                {resena?.comentario || t.sinComentario}
              </Text>
            </View>
          ) : (
            <View style={estilos.seccion}>
              <CampoTexto
                etiqueta={t.comentarioEtiqueta}
                placeholder={t.comentarioPista}
                value={comentario}
                onChangeText={(texto) => {
                  setComentario(texto);
                  if (errorComentario) setErrorComentario(null);
                }}
                error={errorComentario ?? undefined}
                multiline
                numberOfLines={4}
                maxLength={MAXIMO_COMENTARIO_RESENA}
                textAlignVertical="top"
                testID="campo-comentario"
              />
              <Text
                accessibilityLabel={t.etiquetaContador(comentario.length, MAXIMO_COMENTARIO_RESENA)}
                style={[
                  tipografia.ayuda,
                  estilos.contador,
                  { color: colores.colorTextoSecundario },
                ]}
                testID="contador-comentario"
              >
                {t.contador(comentario.length, MAXIMO_COMENTARIO_RESENA)}
              </Text>
            </View>
          )}
        </Entrada>
      </KeyboardAwareScrollView>

      <KeyboardStickyView offset={{ closed: 0, opened: margenes.bottom }}>
        <BarraInferior>
          <View style={estilos.acciones}>
            {!esSoloLectura ? (
              <Boton
                etiqueta={resena ? t.guardarCambios : t.publicar}
                cargando={guardando}
                etiquetaEnCurso={resena ? textos.enCurso.guardando : textos.enCurso.publicando}
                alPresionar={alEnviar}
                testID="boton-guardar-resena"
              />
            ) : null}
            {resena ? (
              <Boton
                etiqueta={t.borrarResena}
                tipo="peligro"
                cargando={eliminar.isPending}
                etiquetaEnCurso={textos.enCurso.borrando}
                alPresionar={() => setHojaBorrarAbierta(true)}
                testID="boton-borrar-resena"
              />
            ) : null}
          </View>
        </BarraInferior>
      </KeyboardStickyView>

      <HojaConfirmar
        visible={hojaBorrarAbierta}
        titulo={t.hojaBorrar.titulo}
        texto={t.hojaBorrar.advertencia}
        etiquetaConfirmar={t.hojaBorrar.confirmar}
        etiquetaCancelar={t.hojaBorrar.cancelar}
        destructiva
        cargando={eliminar.isPending}
        etiquetaEnCurso={textos.enCurso.borrando}
        error={errorBorrar}
        alConfirmar={confirmarBorrado}
        alCerrar={() => {
          setErrorBorrar(null);
          setHojaBorrarAbierta(false);
        }}
        testID="hoja-borrar-resena"
        ids={{
          texto: 'advertencia-borrar-resena',
          confirmar: 'boton-confirmar-borrado',
          cancelar: 'boton-cancelar-borrado',
        }}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  marco: { flex: 1, gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  contenido: {
    flexGrow: 1,
    gap: espacios.espacio5,
    paddingHorizontal: espacios.espacio5,
    paddingBottom: espacios.espacio5,
  },
  atras: {
    alignItems: 'center',
    borderRadius: TAMANO_ATRAS / 2,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    width: TAMANO_ATRAS,
  },
  encabezadoTexto: { gap: espacios.espacio1 },
  seccion: { gap: espacios.espacio2 },
  estrellas: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'flex-start',
  },
  botonEstrella: {
    alignItems: 'center',
    height: TAMANO_ESTRELLA_BOTON,
    justifyContent: 'center',
    width: TAMANO_ESTRELLA_BOTON,
  },
  contador: { alignSelf: 'flex-end', fontVariant: ['tabular-nums'] },
  tarjetaComentario: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio2,
    padding: espacios.espacio4,
  },
  acciones: { gap: espacios.espacio2 },
  hojaContenido: { gap: espacios.espacio4 },
});
