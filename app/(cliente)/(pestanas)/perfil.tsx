// Perfil Premium (E4D.AF, D-114; Figma 75:745; AUT-03, AUT-05, AUT-08, AUT-09, IA-01, NOT-07,
// RNF-22, D-55, D-56, D-105, D-109, D-113).
// Compartido entre (cliente)/(pestanas)/perfil y (barbero)/agenda/(pestanas)/perfil (§10.5).
// Nota: la foto de perfil es privada del propio usuario (URL temporal); no incluye historial IA-08.
import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { type Href, useRouter, useSegments } from 'expo-router';
import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useFreno } from '@/utilidades/freno';
import { useMetodosAcceso } from '@/api/metodos-acceso';
import { useCambiarConsentimientoIa } from '@/api/asesor';
import { useUltimaVisita } from '@/api/citas';
import { useMisInvitaciones } from '@/api/invitaciones';
import { Aviso } from '@/componentes/aviso';
import { BotonCircular } from '@/componentes/boton-circular';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FilaOpcion } from '@/componentes/fila-opcion';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { useMargenNavFlotante } from '@/componentes/marco-nav-flotante';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { Presionable, TonoPresion, usePresion } from '@/componentes/presion';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { Tarjeta } from '@/componentes/tarjeta';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { usePermisoAvisos } from '@/notificaciones/usar-permiso-avisos';
import { AccesosCliente } from '@/perfil/accesos-cliente';
import { AvatarPerfil } from '@/perfil/avatar-perfil';
import { type AccesoPerfil, CuadriculaAccesos } from '@/perfil/cuadricula-accesos';
import { FilaPanelWeb, muestraFilaPanelWeb } from '@/perfil/fila-panel-web';
import { partirNombrePerfil } from '@/perfil/nombre-perfil';
import {
  ESPACIADO_NOMBRE,
  INTERLINEADO_NOMBRE,
  LADO_AVATAR_CABECERA,
  LADO_BOTON_CABECERA,
  tamanoNombre,
} from '@/perfil/tamano-nombre';
import { TarjetaRol } from '@/perfil/tarjeta-rol';
import { TarjetaUltimaVisita } from '@/perfil/tarjeta-ultima-visita';
import { useRefrescoAlVolver } from '@/perfil/usar-refresco-al-volver';
import { membresiasElegibles, ofreceCambio } from '@/sesion/barberia-activa';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, type PreferenciaTema, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { abrirEnlacePanel, urlPanel } from '@/utilidades/panel-web';

const t = textos.perfil;
const ANCHO_VALOR_PENDIENTE = 56;
const ALTO_VALOR_PENDIENTE = 12;
const tHoja = textos.perfil.hojaRetirar;
const tSalir = textos.perfil.hojaSalir;

const TAMANO_ICONO_HOJA = 20;

// Cada ruta repetida entre grupos se enlaza con su grupo (docs/pantallas.md).
const RUTAS = {
  '(cliente)': {
    editar: '/(cliente)/perfil/editar',
    cambiarClave: '/(cliente)/perfil/cambiar-clave',
    notificaciones: '/(cliente)/perfil/notificaciones',
    invitaciones: '/(cliente)/perfil/invitaciones',
    cambiarRol: '/(cliente)/perfil/cambiar-rol',
    ayuda: '/(cliente)/perfil/ayuda',
    eliminarCuenta: '/(cliente)/perfil/eliminar-cuenta',
  },
  '(barbero)': {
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

// D-138: Apariencia es una fila; aquí se elige y la hoja se cierra.
function HojaApariencia({ visible, alCerrar }: { visible: boolean; alCerrar: () => void }) {
  const { colores, preferencia, cambiarPreferencia } = useTema();
  return (
    <HojaInferior
      visible={visible}
      alCerrar={alCerrar}
      etiquetaCerrar={t.hojaApariencia.cerrar}
      desplazable
      testID="hoja-apariencia"
    >
      <TituloDestacado
        tramos={[t.hojaApariencia.titulo[0], { texto: t.hojaApariencia.titulo[1] }]}
        estilo={tipografia.tituloSeccion}
      />
      <View accessibilityRole="radiogroup" accessibilityLabel={t.apariencia.etiqueta}>
        <Tarjeta relleno="ninguno" estilo={estilos.tarjetaGrupo}>
          {OPCIONES_TEMA.map((opcion, indice) => (
            <OpcionApariencia
              key={opcion.valor}
              {...opcion}
              elegida={preferencia === opcion.valor}
              colorBorde={indice > 0 ? colores.colorBorde : undefined}
              alElegir={() => {
                cambiarPreferencia(opcion.valor);
                alCerrar();
              }}
            />
          ))}
        </Tarjeta>
      </View>
    </HojaInferior>
  );
}

function OpcionApariencia({
  valor,
  etiqueta,
  icono,
  elegida,
  colorBorde,
  alElegir,
}: (typeof OPCIONES_TEMA)[number] & {
  elegida: boolean;
  colorBorde?: string;
  alElegir: () => void;
}) {
  const { colores } = useTema();
  const presion = usePresion();
  return (
    <Presionable
      accessibilityRole="radio"
      accessibilityLabel={etiqueta}
      accessibilityState={{ checked: elegida }}
      onPress={() => {
        haptica.toque();
        alElegir();
      }}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      estilo={[
        estilos.opcionHoja,
        colorBorde ? { borderTopColor: colorBorde, borderTopWidth: 1 } : null,
      ]}
      estiloPresion={presion.estilo}
      testID={`tema-${valor}`}
    >
      <TonoPresion presion={presion} />
      <Icono nombre={icono} color={colores.colorTinta} tamano={TAMANO_ICONO_HOJA} />
      <Text style={[tipografia.cuerpo, estilos.textoOpcion, { color: colores.colorTinta }]}>
        {etiqueta}
      </Text>
      {elegida ? (
        <Icono nombre="check" color={colores.colorTinta} tamano={TAMANO_ICONO_HOJA} />
      ) : null}
    </Presionable>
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
  const frenar = useFreno();
  const segmentos: string[] = useSegments();
  const esBarbero = segmentos[0] === '(barbero)';
  const rutas = RUTAS[esBarbero ? '(barbero)' : '(cliente)'];
  const { colores, preferencia } = useTema();
  const { width, fontScale } = useWindowDimensions();
  const margenNav = useMargenNavFlotante();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const cierre = useMutation({ mutationFn: salir });
  const consentimiento = useCambiarConsentimientoIa();
  const invitaciones = useMisInvitaciones();
  // D-138: visitas y «Tu última visita» son solo del cliente.
  const ultimaVisita = useUltimaVisita({ habilitada: !esBarbero });
  const permisoAvisos = usePermisoAvisos();
  const metodos = useMetodosAcceso();
  useRefrescoAlVolver();
  const [eligiendoTema, setEligiendoTema] = useState(false);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [confirmandoSalida, setConfirmandoSalida] = useState(false);

  if (!perfil) return <PantallaCarga />;

  // D-139: si la consulta falla, «Contraseña» no se esconde: la pantalla ofrece «Reintentar».
  // D-142: la fila ocupa su sitio desde el inicio para que nada se mueva al saberlo.
  const conCorreo = metodos.data ? metodos.data.correo : metodos.isError;
  const sabiendoMetodos = !metodos.data && !metodos.isError;
  const soloGoogle = Boolean(metodos.data && !metodos.data.correo && metodos.data.google);
  const hayPanel = Boolean(urlPanel());
  const invitacionesPendientes = invitaciones.data?.length ?? 0;
  const versionApp = Constants.expoConfig?.version ?? '1.0.0';
  const mostrarCambioRol = ofreceCambio(perfil);
  const nombreBarberiaActiva =
    activa?.barberia.nombre ?? membresiasElegibles(perfil)[0]?.barberia.nombre;
  const visitas = esBarbero ? 0 : (ultimaVisita.data?.total ?? 0);
  const citaReciente = esBarbero ? null : (ultimaVisita.data?.cita ?? null);
  const valorAvisos =
    permisoAvisos.estado === 'concedido'
      ? t.avisosActivados
      : permisoAvisos.estado === 'se-puede-pedir' || permisoAvisos.estado === 'solo-ajustes'
        ? t.avisosDesactivados
        : undefined;
  const temaActual = OPCIONES_TEMA.find((opcion) => opcion.valor === preferencia)!;
  const tamano = tamanoNombre(perfil.nombre, width, fontScale);
  const estiloNombre = {
    ...tipografia.tituloDetalle,
    fontSize: tamano,
    letterSpacing: ESPACIADO_NOMBRE * tamano,
    lineHeight: Math.ceil(INTERLINEADO_NOMBRE * tamano),
  };

  const accesosBarbero: AccesoPerfil[] = [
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
        {/* Cabecera abierta sin tarjeta (D-114, D-138) */}
        <Entrada indice={0}>
          <View style={estilos.cabecera} testID="cabecera-perfil">
            {/* D-140: la foto y el nombre abren lo mismo que el lápiz. Sin ser un elemento propio
                para el lector de pantalla, que ya tiene el botón. */}
            <Pressable
              accessible={false}
              focusable={false}
              onPress={() => {
                haptica.toque();
                frenar(() => router.push(rutas.editar));
              }}
              style={estilos.identidad}
              testID="identidad-perfil"
            >
              <AvatarPerfil
                nombre={perfil.nombre}
                urlFoto={perfil.urlFoto}
                tamano={LADO_AVATAR_CABECERA}
              />
              <View style={estilos.datosCabecera}>
                <TituloDestacado
                  tramos={partirNombrePerfil(perfil.nombre)}
                  estilo={estiloNombre}
                  allowFontScaling={false}
                  testID="nombre-perfil"
                />
                {visitas > 0 ? (
                  <Text
                    style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}
                    testID="visitas-perfil"
                  >
                    {t.visitas(visitas)}
                  </Text>
                ) : null}
              </View>
            </Pressable>
            <BotonCircular
              icono="lapiz"
              etiqueta={t.editar}
              alPresionar={() => frenar(() => router.push(rutas.editar))}
              tamano={LADO_BOTON_CABECERA}
              sobreSuperficie
              testID="boton-editar-perfil"
            />
          </View>
        </Entrada>

        {citaReciente ? (
          <Entrada indice={1}>
            <TarjetaUltimaVisita cita={citaReciente} />
          </Entrada>
        ) : null}

        {/* Tarjeta de rol si ofreceCambio(perfil): latón en el barbero, neutra en el cliente. */}
        {mostrarCambioRol ? (
          <Entrada indice={1}>
            {esBarbero && nombreBarberiaActiva ? (
              <TarjetaRol
                esBarbero
                nombreBarberia={nombreBarberiaActiva}
                alCambiar={() => frenar(() => router.push(rutas.cambiarRol))}
              />
            ) : (
              <TarjetaRol
                esBarbero={false}
                alCambiar={() => frenar(() => router.push(rutas.cambiarRol))}
              />
            )}
          </Entrada>
        ) : null}

        {/* Accesos en cuadrícula adaptable */}
        <Entrada indice={2}>
          {esBarbero ? (
            <CuadriculaAccesos accesos={accesosBarbero} testID="cuadricula-accesos-perfil" />
          ) : (
            <AccesosCliente />
          )}
        </Entrada>

        {/* CUENTA: Avisos, Contraseña (si aplica), Invitaciones (si hay) y Apariencia (D-138) */}
        <Entrada indice={3}>
          <GrupoPerfil titulo={t.secciones.cuenta} testID="seccion-cuenta">
            <FilaOpcion
              primera
              icono="campana"
              etiqueta={t.avisos}
              valor={valorAvisos}
              alPresionar={() => frenar(() => router.push(rutas.notificaciones))}
              testID="boton-abrir-preferencias-notificaciones"
            />
            {sabiendoMetodos ? (
              <FilaOpcion
                icono="llave"
                etiqueta={t.contrasena}
                derecha={<Esqueleto ancho={ANCHO_VALOR_PENDIENTE} alto={ALTO_VALOR_PENDIENTE} />}
                testID="fila-contrasena-pendiente"
              />
            ) : conCorreo ? (
              <FilaOpcion
                icono="llave"
                etiqueta={t.contrasena}
                alPresionar={() => frenar(() => router.push(rutas.cambiarClave))}
                testID="boton-abrir-cambiar-clave"
              />
            ) : soloGoogle ? (
              <FilaOpcion
                icono="llave"
                etiqueta={t.entrasConGoogle}
                testID="fila-entra-con-google"
              />
            ) : null}
            {invitacionesPendientes > 0 ? (
              <FilaOpcion
                icono="correo"
                etiqueta={t.invitaciones}
                valor={t.invitacionesPendientes(invitacionesPendientes)}
                colorValor={colores.colorAviso}
                etiquetaAccesible={t.etiquetaInvitacionesPendientes(invitacionesPendientes)}
                alPresionar={() => frenar(() => router.push(rutas.invitaciones))}
                testID="boton-abrir-invitaciones"
              />
            ) : null}
            <FilaOpcion
              icono={temaActual.icono}
              etiqueta={t.secciones.apariencia}
              valor={temaActual.etiqueta}
              alPresionar={() => setEligiendoTema(true)}
              testID="boton-abrir-apariencia"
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

        {/* AYUDA Y PRIVACIDAD: Ayuda, Términos, Política y Permiso del asesor */}
        <Entrada indice={4}>
          <GrupoPerfil titulo={t.secciones.ayudaPrivacidad} testID="seccion-privacidad">
            <FilaOpcion
              primera
              icono="ayuda"
              etiqueta={t.ayuda}
              alPresionar={() => frenar(() => router.push(rutas.ayuda))}
              testID="boton-abrir-ayuda"
            />
            <FilaOpcion
              icono="documento"
              etiqueta={t.terminos}
              alPresionar={() => frenar(() => router.push('/legal/terminos' as Href))}
              testID="boton-abrir-terminos"
            />
            <FilaOpcion
              icono="escudo"
              etiqueta={t.privacidad}
              alPresionar={() => frenar(() => router.push('/legal/privacidad' as Href))}
              testID="boton-abrir-privacidad"
            />
            {!esBarbero && perfil.consentimientoIaEn ? (
              <FilaOpcion
                icono="destello"
                etiqueta={t.permisoAsesor}
                valor={t.permisoActivado}
                alPresionar={abrirHoja}
                testID="boton-abrir-retirar-consentimiento"
              />
            ) : null}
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

        {/* Bloque final (D-138): cerrar sesión, eliminar cuenta y versión */}
        <Entrada indice={6}>
          <View style={estilos.pie}>
            <Tarjeta relleno="ninguno" estilo={estilos.tarjetaGrupo}>
              <FilaOpcion
                primera
                icono="salir"
                etiqueta={t.cerrarSesion}
                mostrarFlecha={false}
                alPresionar={() => {
                  cierre.reset();
                  setConfirmandoSalida(true);
                }}
                testID="boton-cerrar-sesion"
              />
              <FilaOpcion
                icono="basura"
                peligro
                etiqueta={t.eliminarCuenta}
                alPresionar={() => frenar(() => router.push(rutas.eliminarCuenta))}
                testID="boton-abrir-eliminar-cuenta"
              />
            </Tarjeta>
            <Text
              style={[tipografia.ayuda, estilos.version, { color: colores.colorTextoSecundario }]}
              testID="version-app"
            >
              {t.version(versionApp)}
            </Text>
          </View>
        </Entrada>

        <HojaApariencia visible={eligiendoTema} alCerrar={() => setEligiendoTema(false)} />

        <HojaConfirmar
          visible={hojaAbierta}
          titulo={tHoja.titulo}
          texto={tHoja.texto}
          etiquetaConfirmar={tHoja.confirmar}
          etiquetaCancelar={tHoja.mantener}
          destructiva
          cargando={consentimiento.isPending}
          etiquetaEnCurso={textos.enCurso.retirando}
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
          etiquetaEnCurso={textos.enCurso.cerrandoSesion}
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
  cabecera: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  identidad: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: espacios.espacio3 },
  datosCabecera: { flex: 1, gap: espacios.espacio1, minWidth: 0 },
  grupo: { gap: espacios.espacio3 },
  tarjetaGrupo: { borderRadius: radios.radioOpcion },
  opcionHoja: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: espacios.espacio7,
    overflow: 'hidden',
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  textoOpcion: { flex: 1 },
  pie: { gap: espacios.espacio3 },
  version: { textAlign: 'center' },
});
