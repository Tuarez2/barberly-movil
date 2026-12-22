// Perfil Premium (E4D.AF, D-114; Figma 75:745; AUT-03, AUT-05, AUT-08, AUT-09, IA-01, NOT-07,
// RNF-22, D-55, D-56, D-105, D-109, D-113).
// Compartido entre (cliente)/(pestanas)/perfil y (barbero)/agenda/(pestanas)/perfil (§10.5).
// Nota: la foto de perfil es privada del propio usuario (URL temporal); no incluye historial IA-08.
import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { type Href, useRouter, useSegments } from 'expo-router';
import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useCambiarConsentimientoIa } from '@/api/asesor';
import { useMisInvitaciones } from '@/api/invitaciones';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampanaNotificaciones } from '@/componentes/campana-notificaciones';
import { Entrada } from '@/componentes/entrada';
import { FilaOpcion } from '@/componentes/fila-opcion';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import type { NombreIcono } from '@/componentes/icono';
import { useMargenNavFlotante } from '@/componentes/marco-nav-flotante';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PresionableAnimado, TonoPresion, usePresion } from '@/componentes/presion';
import { Segmentado } from '@/componentes/segmentado';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { Tarjeta } from '@/componentes/tarjeta';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { tieneProveedorCorreo } from '@/firebase/acceso';
import { AvatarPerfil } from '@/perfil/avatar-perfil';
import { type AccesoPerfil, CuadriculaAccesos } from '@/perfil/cuadricula-accesos';
import { FilaPanelWeb, muestraFilaPanelWeb } from '@/perfil/fila-panel-web';
import { partirNombrePerfil } from '@/perfil/nombre-perfil';
import { TarjetaRol } from '@/perfil/tarjeta-rol';
import { membresiasElegibles, ofreceCambio } from '@/sesion/barberia-activa';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, type PreferenciaTema, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { abrirEnlacePanel, urlPanel } from '@/utilidades/panel-web';
import { formatearTelefono } from '@/utilidades/telefono';

const t = textos.perfil;
const tHoja = textos.perfil.hojaRetirar;
const tSalir = textos.perfil.hojaSalir;

const TAMANO_AVATAR = 80;
const ALTO_MINIMO_BOTON_EDITAR = 44;

// Cada ruta repetida entre grupos se enlaza con su grupo (docs/pantallas.md).
const RUTAS = {
  '(cliente)': {
    bandeja: '/(cliente)/notificaciones',
    editar: '/(cliente)/perfil/editar',
    cambiarClave: '/(cliente)/perfil/cambiar-clave',
    notificaciones: '/(cliente)/perfil/notificaciones',
    invitaciones: '/(cliente)/perfil/invitaciones',
    cambiarRol: '/(cliente)/perfil/cambiar-rol',
    ayuda: '/(cliente)/perfil/ayuda',
    eliminarCuenta: '/(cliente)/perfil/eliminar-cuenta',
  },
  '(barbero)': {
    bandeja: '/(barbero)/agenda/notificaciones',
    editar: '/(barbero)/agenda/perfil/editar',
    cambiarClave: '/(barbero)/agenda/perfil/cambiar-clave',
    notificaciones: '/(barbero)/agenda/perfil/notificaciones',
    invitaciones: '/(barbero)/agenda/perfil/invitaciones',
    cambiarRol: '/(barbero)/agenda/perfil/cambiar-rol',
    ayuda: '/(barbero)/agenda/perfil/ayuda',
    eliminarCuenta: '/(barbero)/agenda/perfil/eliminar-cuenta',
  },
} as const;

const OPCIONES_TEMA: readonly {
  valor: PreferenciaTema;
  etiqueta: string;
  icono: NombreIcono;
}[] = [
  { valor: 'claro', etiqueta: t.apariencia.claro, icono: 'sol' },
  { valor: 'oscuro', etiqueta: t.apariencia.oscuro, icono: 'luna' },
  { valor: 'sistema', etiqueta: t.apariencia.sistema, icono: 'sistema' },
];

function SelectorApariencia() {
  const { preferencia, cambiarPreferencia } = useTema();
  return (
    <View style={estilos.selectorTema}>
      <Segmentado
        opciones={OPCIONES_TEMA.map((opcion) => ({
          clave: opcion.valor,
          etiqueta: opcion.etiqueta,
          icono: opcion.icono,
          testID: `tema-${opcion.valor}`,
        }))}
        activa={preferencia}
        alElegir={cambiarPreferencia}
        etiquetaAccesible={t.apariencia.etiqueta}
        rolGrupo="radiogroup"
        anchoCompleto
        testID="selector-apariencia"
      />
    </View>
  );
}

function BotonEditarCabecera({ alPresionar }: { alPresionar: () => void }) {
  const { colores } = useTema();
  const presion = usePresion();

  return (
    <PresionableAnimado
      accessibilityRole="button"
      accessibilityLabel={t.editar}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      style={[estilos.botonEditar, { borderColor: colores.colorTinta }, presion.estilo]}
      testID="boton-editar-perfil"
    >
      <TonoPresion presion={presion} radio={radios.radioTotal} />
      <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>{t.editar}</Text>
    </PresionableAnimado>
  );
}

function GrupoPerfil({
  titulo,
  testID,
  children,
}: {
  titulo: string;
  testID?: string;
  children: ReactNode;
}) {
  const { colores } = useTema();
  return (
    <View style={estilos.grupo} testID={testID}>
      <Text
        accessibilityRole="header"
        style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
      >
        {titulo}
      </Text>
      <Tarjeta relleno="ninguno" estilo={estilos.tarjetaGrupo}>
        {children}
      </Tarjeta>
    </View>
  );
}

export default function Perfil() {
  const { perfil, salir, activa } = useSesion();
  const router = useRouter();
  const segmentos: string[] = useSegments();
  const esBarbero = segmentos[0] === '(barbero)';
  const rutas = RUTAS[esBarbero ? '(barbero)' : '(cliente)'];
  const { colores } = useTema();
  const margenNav = useMargenNavFlotante();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const cierre = useMutation({ mutationFn: salir });
  const consentimiento = useCambiarConsentimientoIa();
  const invitaciones = useMisInvitaciones();
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [confirmandoSalida, setConfirmandoSalida] = useState(false);

  if (!perfil) return <PantallaCarga />;

  const conCorreo = tieneProveedorCorreo();
  const hayPanel = Boolean(urlPanel());
  const invitacionesPendientes = invitaciones.data?.length ?? 0;
  const versionApp = Constants.expoConfig?.version ?? '1.0.0';
  const mostrarCambioRol = ofreceCambio(perfil);
  const nombreBarberiaActiva =
    activa?.barberia.nombre ?? membresiasElegibles(perfil)[0]?.barberia.nombre;

  const accesos: AccesoPerfil[] = esBarbero
    ? [
        {
          clave: 'disponibilidad',
          icono: 'calendario',
          titulo: t.accesos.disponibilidadTitulo,
          subtitulo: t.accesos.disponibilidadSubtitulo,
          alPresionar: () => router.push('/(barbero)/agenda/disponibilidad'),
          testID: 'boton-abrir-mi-disponibilidad',
        },
        ...(activa?.barberoId
          ? [
              {
                clave: 'enlace',
                icono: 'qr' as const,
                titulo: t.accesos.enlaceTitulo,
                subtitulo: t.accesos.enlaceSubtitulo,
                alPresionar: () => router.push('/(barbero)/agenda/perfil/enlace'),
                testID: 'boton-abrir-mi-enlace',
              },
            ]
          : []),
        {
          clave: 'trabajos',
          icono: 'imagen',
          titulo: t.accesos.trabajosTitulo,
          subtitulo: t.accesos.trabajosSubtitulo,
          alPresionar: () => router.push('/(barbero)/agenda/perfil/trabajos'),
          testID: 'boton-abrir-mis-trabajos',
        },
        {
          clave: 'redes',
          icono: 'compartir',
          titulo: t.accesos.redesTitulo,
          subtitulo: t.accesos.redesSubtitulo,
          alPresionar: () => router.push('/(barbero)/agenda/perfil/redes'),
          testID: 'boton-abrir-mis-redes',
        },
      ]
    : [
        {
          clave: 'favoritas',
          icono: 'corazon',
          titulo: t.accesos.favoritasTitulo,
          subtitulo: t.accesos.favoritasSubtitulo,
          alPresionar: () => router.push('/(cliente)/perfil/favoritas'),
          testID: 'boton-abrir-favoritas',
        },
        {
          clave: 'lista-espera',
          icono: 'reloj',
          titulo: t.accesos.listaEsperaTitulo,
          subtitulo: t.accesos.listaEsperaSubtitulo,
          alPresionar: () => router.push('/(cliente)/perfil/lista-espera'),
          testID: 'boton-abrir-lista-espera',
        },
      ];

  const abrirHoja = () => {
    consentimiento.reset();
    setHojaAbierta(true);
  };
  const cerrarHoja = () => {
    if (!consentimiento.isPending) setHojaAbierta(false);
  };
  // RN-28: PUT con false deja consentimientoIaEn en null; el asesor vuelve a pedirlo.
  const retirar = () =>
    consentimiento.mutate(false, {
      onSuccess: () => {
        haptica.exito();
        setHojaAbierta(false);
      },
      onError: () => haptica.error(),
    });

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <SubirAlInicio referencia={scrollRef} />
      <ScrollView
        ref={scrollRef}
        testID="pantalla-perfil"
        style={{ backgroundColor: colores.colorFondo }}
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: espacios.espacio5,
            paddingBottom: margenNav,
          },
        ]}
      >
        {/* Cabecera abierta sin tarjeta (D-114) */}
        <Entrada indice={0}>
          <View style={estilos.cabecera} testID="cabecera-perfil">
            <View style={estilos.filaAvatar}>
              <AvatarPerfil
                nombre={perfil.nombre}
                urlFoto={perfil.urlFoto}
                tamano={TAMANO_AVATAR}
              />
              <CampanaNotificaciones destino={rutas.bandeja} />
            </View>
            <View style={estilos.datosCabecera}>
              <TituloDestacado
                tramos={partirNombrePerfil(perfil.nombre)}
                estilo={tipografia.tituloDetalle}
                testID="nombre-perfil"
              />
              <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
                {perfil.correo}
              </Text>
              {perfil.telefono ? (
                <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
                  {formatearTelefono(perfil.telefono)}
                </Text>
              ) : null}
            </View>
            <BotonEditarCabecera alPresionar={() => router.push(rutas.editar)} />
          </View>
        </Entrada>

        {/* Tarjeta de rol en latón suave si ofreceCambio(perfil), en ambos modos */}
        {mostrarCambioRol ? (
          <Entrada indice={1}>
            {esBarbero && nombreBarberiaActiva ? (
              <TarjetaRol
                esBarbero
                nombreBarberia={nombreBarberiaActiva}
                alCambiar={() => router.push(rutas.cambiarRol)}
              />
            ) : (
              <TarjetaRol esBarbero={false} alCambiar={() => router.push(rutas.cambiarRol)} />
            )}
          </Entrada>
        ) : null}

        {/* Accesos en cuadrícula adaptable */}
        <Entrada indice={2}>
          <CuadriculaAccesos accesos={accesos} testID="cuadricula-accesos-perfil" />
        </Entrada>

        {/* CUENTA: Apariencia, Avisos, Contraseña (si aplica) e Invitaciones */}
        <Entrada indice={3}>
          <GrupoPerfil titulo={t.secciones.cuenta} testID="seccion-cuenta">
            <View style={estilos.bloqueApariencia} testID="seccion-apariencia">
              <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                {t.secciones.apariencia}
              </Text>
              <SelectorApariencia />
            </View>
            <FilaOpcion
              icono="campana"
              etiqueta={t.avisos}
              alPresionar={() => router.push(rutas.notificaciones)}
              testID="boton-abrir-preferencias-notificaciones"
            />
            {conCorreo ? (
              <FilaOpcion
                icono="llave"
                etiqueta={t.contrasena}
                alPresionar={() => router.push(rutas.cambiarClave)}
                testID="boton-abrir-cambiar-clave"
              />
            ) : null}
            <FilaOpcion
              icono="correo"
              etiqueta={t.invitaciones}
              contador={invitacionesPendientes}
              testIDContador="badge-invitaciones"
              etiquetaAccesible={
                invitacionesPendientes > 0
                  ? t.etiquetaInvitacionesPendientes(invitacionesPendientes)
                  : t.invitaciones
              }
              alPresionar={() => router.push(rutas.invitaciones)}
              testID="boton-abrir-invitaciones"
            />
          </GrupoPerfil>
        </Entrada>

        {consentimiento.isSuccess && !perfil.consentimientoIaEn ? (
          <Aviso
            tipo="informacion"
            mensaje={tHoja.retirado}
            testID="aviso-consentimiento-retirado"
          />
        ) : null}

        {/* AYUDA Y PRIVACIDAD: Ayuda, Términos, Política, Retirar consentimiento y Eliminar cuenta */}
        <Entrada indice={4}>
          <GrupoPerfil titulo={t.secciones.ayudaPrivacidad} testID="seccion-privacidad">
            <FilaOpcion
              primera
              icono="ayuda"
              etiqueta={t.ayuda}
              alPresionar={() => router.push(rutas.ayuda)}
              testID="boton-abrir-ayuda"
            />
            <FilaOpcion
              icono="documento"
              etiqueta={t.terminos}
              alPresionar={() => router.push('/legal/terminos' as Href)}
              testID="boton-abrir-terminos"
            />
            <FilaOpcion
              icono="escudo"
              etiqueta={t.privacidad}
              alPresionar={() => router.push('/legal/privacidad' as Href)}
              testID="boton-abrir-privacidad"
            />
            {!esBarbero && perfil.consentimientoIaEn ? (
              <FilaOpcion
                icono="destello"
                etiqueta={t.retirarConsentimiento}
                alPresionar={abrirHoja}
                testID="boton-abrir-retirar-consentimiento"
              />
            ) : null}
            <FilaOpcion
              icono="basura"
              peligro
              etiqueta={t.eliminarCuenta}
              alPresionar={() => router.push(rutas.eliminarCuenta)}
              testID="boton-abrir-eliminar-cuenta"
            />
          </GrupoPerfil>
        </Entrada>

        {/* Fila abierta del panel web (6 casos según rol propietario y URL del panel) */}
        {muestraFilaPanelWeb(perfil.membresias, hayPanel) ? (
          <Entrada indice={5}>
            <FilaPanelWeb
              membresias={perfil.membresias}
              hayPanel={hayPanel}
              alAbrirPanel={() => void abrirEnlacePanel()}
            />
          </Entrada>
        ) : null}

        {/* Cerrar sesión (botón secundario) y versión */}
        <Entrada indice={6}>
          <View style={estilos.pie}>
            <Boton
              etiqueta={t.cerrarSesion}
              tipo="secundario"
              deshabilitado={cierre.isPending}
              alPresionar={() => {
                cierre.reset();
                setConfirmandoSalida(true);
              }}
              testID="boton-cerrar-sesion"
            />
            <Text
              style={[tipografia.ayuda, estilos.version, { color: colores.colorTextoSecundario }]}
              testID="version-app"
            >
              {t.version(versionApp)}
            </Text>
          </View>
        </Entrada>

        <HojaConfirmar
          visible={hojaAbierta}
          titulo={tHoja.titulo}
          texto={tHoja.texto}
          etiquetaConfirmar={tHoja.confirmar}
          etiquetaCancelar={tHoja.mantener}
          destructiva
          cargando={consentimiento.isPending}
          error={consentimiento.isError ? mensajeDeError(consentimiento.error) : null}
          alConfirmar={retirar}
          alCerrar={cerrarHoja}
          testID="hoja-retirar-consentimiento"
          ids={{
            confirmar: 'boton-confirmar-retirar',
            cancelar: 'boton-mantener-consentimiento',
            error: 'aviso-retirar',
          }}
        />

        {/* D-105: cerrar sesión se confirma; el barbero comparte esta pantalla. */}
        <HojaConfirmar
          visible={confirmandoSalida}
          titulo={tSalir.titulo}
          texto={tSalir.texto}
          etiquetaConfirmar={tSalir.confirmar}
          etiquetaCancelar={tSalir.cancelar}
          cargando={cierre.isPending}
          error={cierre.isError ? mensajeDeError(cierre.error) : null}
          alConfirmar={async () => {
            try {
              await cierre.mutateAsync();
              setConfirmandoSalida(false);
            } catch {
              // El error se muestra dentro de la hoja con `cierre.isError`.
            }
          }}
          alCerrar={() => setConfirmandoSalida(false)}
          testID="hoja-cerrar-sesion"
        />
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { gap: espacios.espacio5, paddingHorizontal: espacios.espacio5 },
  cabecera: { gap: espacios.espacio4 },
  filaAvatar: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  datosCabecera: { gap: espacios.espacio1 },
  botonEditar: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: ALTO_MINIMO_BOTON_EDITAR,
    overflow: 'hidden',
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioCompacto,
  },
  grupo: { gap: espacios.espacio3 },
  tarjetaGrupo: { borderRadius: radios.radioOpcion },
  bloqueApariencia: {
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  selectorTema: { width: '100%' },
  pie: { gap: espacios.espacio3 },
  version: { textAlign: 'center' },
});
