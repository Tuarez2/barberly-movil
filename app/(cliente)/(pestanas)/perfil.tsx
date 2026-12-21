// Perfil 2.0 (Figma 75:745; AUT-03, AUT-05, AUT-08, AUT-09, IA-01, NOT-07, RNF-22, D-55, D-56).
// Compartido entre (cliente)/(pestanas)/perfil y (barbero)/agenda/(pestanas)/perfil (§10.5).
// Nota: la foto de perfil es privada del propio usuario (URL temporal); no incluye historial IA-08.
import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { type Href, useRouter, useSegments } from 'expo-router';
import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useCambiarConsentimientoIa } from '@/api/asesor';
import { useMisInvitaciones } from '@/api/invitaciones';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { FilaOpcion } from '@/componentes/fila-opcion';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { useMargenNavFlotante } from '@/componentes/marco-nav-flotante';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { Segmentado } from '@/componentes/segmentado';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { Tarjeta } from '@/componentes/tarjeta';
import { tieneProveedorCorreo } from '@/firebase/acceso';
import { AvatarPerfil } from '@/perfil/avatar-perfil';
import { ofreceCambio } from '@/sesion/barberia-activa';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { textosRedesSociales } from '@/textos/redes-sociales';
import { espacios, type PreferenciaTema, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { abrirEnlacePanel, urlPanel } from '@/utilidades/panel-web';
import { formatearTelefono } from '@/utilidades/telefono';

const t = textos.perfil;
const tHoja = textos.perfil.hojaRetirar;
const tSalir = textos.perfil.hojaSalir;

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
        style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}
      >
        {titulo}
      </Text>
      <Tarjeta relleno="ninguno">{children}</Tarjeta>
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
            paddingTop: espacios.espacio4,
            paddingBottom: margenNav,
          },
        ]}
      >
        <Entrada indice={0}>
          <View
            style={[
              estilos.cabecera,
              {
                backgroundColor: colores.colorSuperficie,
                borderColor: colores.colorBorde,
              },
            ]}
            testID="cabecera-perfil"
          >
            <View style={estilos.filaCabecera}>
              <AvatarPerfil nombre={perfil.nombre} urlFoto={perfil.urlFoto} tamano={64} />
              <View style={estilos.datosCabecera}>
                <Text
                  accessibilityRole="header"
                  style={[tipografia.titulo, { color: colores.colorTinta }]}
                >
                  {perfil.nombre}
                </Text>
                <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                  {perfil.correo}
                </Text>
                {perfil.telefono ? (
                  <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                    {formatearTelefono(perfil.telefono)}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>
        </Entrada>

        {/* CUENTA: Editar perfil, Cambiar contraseña (si aplica), Notificaciones y Apariencia */}
        <Entrada indice={1}>
          <GrupoPerfil titulo={t.secciones.cuenta} testID="seccion-cuenta">
            <FilaOpcion
              primera
              icono="usuario"
              etiqueta={t.editar}
              alPresionar={() => router.push(rutas.editar)}
              testID="boton-editar-perfil"
            />
            {conCorreo ? (
              <FilaOpcion
                icono="llave"
                etiqueta={t.cambiarClave}
                alPresionar={() => router.push(rutas.cambiarClave)}
                testID="boton-abrir-cambiar-clave"
              />
            ) : null}
            <FilaOpcion
              icono="campana"
              etiqueta={t.preferenciasNotificaciones}
              alPresionar={() => router.push(rutas.notificaciones)}
              testID="boton-abrir-preferencias-notificaciones"
            />
            <View
              style={[estilos.bloqueApariencia, { borderTopColor: colores.colorBorde }]}
              testID="seccion-apariencia"
            >
              <Text style={[tipografia.detalleFuerte, { color: colores.colorTextoSecundario }]}>
                {t.secciones.apariencia}
              </Text>
              <SelectorApariencia />
            </View>
          </GrupoPerfil>
        </Entrada>

        {consentimiento.isSuccess && !perfil.consentimientoIaEn ? (
          <Aviso
            tipo="informacion"
            mensaje={tHoja.retirado}
            testID="aviso-consentimiento-retirado"
          />
        ) : null}

        {/* BARBERÍAS */}
        <Entrada indice={2}>
          <GrupoPerfil titulo={t.secciones.barberias}>
            {esBarbero ? (
              <>
                {/* D-109: el enlace y QR del barbero, de su membresía activa. */}
                {activa?.barberoId ? (
                  <FilaOpcion
                    primera
                    icono="qr"
                    etiqueta={textos.enlaceBarbero.titulo}
                    alPresionar={() => router.push('/(barbero)/agenda/perfil/enlace')}
                    testID="boton-abrir-mi-enlace"
                  />
                ) : null}
                {/* D-113 (T10.143): acceso a Mi disponibilidad desde el perfil del barbero. */}
                <FilaOpcion
                  primera={!activa?.barberoId}
                  icono="calendario"
                  etiqueta={t.miDisponibilidad}
                  alPresionar={() => router.push('/(barbero)/agenda/disponibilidad')}
                  testID="boton-abrir-mi-disponibilidad"
                />
                <FilaOpcion
                  icono="imagen"
                  etiqueta={textos.portafolio.perfilFila}
                  alPresionar={() => router.push('/(barbero)/agenda/perfil/trabajos')}
                  testID="boton-abrir-mis-trabajos"
                />
                <FilaOpcion
                  icono="compartir"
                  etiqueta={textosRedesSociales.titulo}
                  alPresionar={() => router.push('/(barbero)/agenda/perfil/redes')}
                  testID="boton-abrir-mis-redes"
                />
              </>
            ) : (
              <>
                <FilaOpcion
                  primera
                  icono="reloj"
                  etiqueta={t.listaEspera}
                  alPresionar={() => router.push('/(cliente)/perfil/lista-espera')}
                  testID="boton-abrir-lista-espera"
                />
                <FilaOpcion
                  icono="corazon"
                  etiqueta={textos.favoritas.perfilFila}
                  alPresionar={() => router.push('/(cliente)/perfil/favoritas')}
                  testID="boton-abrir-favoritas"
                />
              </>
            )}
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
            {ofreceCambio(perfil) ? (
              <FilaOpcion
                icono="intercambio"
                etiqueta={t.cambiarRol}
                alPresionar={() => router.push(rutas.cambiarRol)}
                testID="boton-abrir-cambiar-rol"
              />
            ) : null}
          </GrupoPerfil>
        </Entrada>

        {/* Resumen de membresías activas si pertenece a alguna barbería */}
        {perfil.membresias.length > 0 ? (
          <Entrada indice={3}>
            <View
              style={[
                estilos.tarjetaMembresias,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
            >
              <Text style={[tipografia.detalleFuerte, { color: colores.colorTextoSecundario }]}>
                {t.barberias}
              </Text>
              {perfil.membresias.map((membresia) => (
                <View key={membresia.id} style={estilos.membresia}>
                  <Text
                    style={[tipografia.cuerpo, estilos.textoFlex, { color: colores.colorTinta }]}
                  >
                    {membresia.barberia.nombre}
                  </Text>
                  <Text style={[tipografia.etiqueta, { color: colores.colorAcentoTexto }]}>
                    {t.rol[membresia.rol]}
                  </Text>
                </View>
              ))}
            </View>
          </Entrada>
        ) : null}

        {/* PRIVACIDAD: Retirar consentimiento (si otorgado), Términos, Privacidad y Eliminar cuenta */}
        <Entrada indice={4}>
          <GrupoPerfil titulo={t.secciones.privacidad} testID="seccion-privacidad">
            {!esBarbero && perfil.consentimientoIaEn ? (
              <FilaOpcion
                primera
                icono="destello"
                etiqueta={t.retirarConsentimiento}
                alPresionar={abrirHoja}
                testID="boton-abrir-retirar-consentimiento"
              />
            ) : null}
            <FilaOpcion
              primera={esBarbero || !perfil.consentimientoIaEn}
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
            <FilaOpcion
              icono="basura"
              peligro
              etiqueta={t.eliminarCuenta}
              alPresionar={() => router.push(rutas.eliminarCuenta)}
              testID="boton-abrir-eliminar-cuenta"
            />
          </GrupoPerfil>
        </Entrada>

        {/* AYUDA */}
        <Entrada indice={5}>
          <GrupoPerfil titulo={t.secciones.ayuda}>
            <FilaOpcion
              primera
              icono="ayuda"
              etiqueta={t.ayuda}
              alPresionar={() => router.push(rutas.ayuda)}
              testID="boton-abrir-ayuda"
            />
          </GrupoPerfil>
        </Entrada>

        {/* Tarjeta "¿Tienes una barbería?" (75:745) */}
        {hayPanel ? (
          <Entrada indice={6}>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${t.tengoBarberiaTitulo} ${t.tengoBarberiaTexto}`}
              accessibilityHint={t.tengoBarberiaPista}
              onPress={() => {
                haptica.toque();
                void abrirEnlacePanel();
              }}
              style={({ pressed }) => [
                estilos.tarjetaPropietario,
                {
                  backgroundColor: colores.colorSuperficie,
                  borderColor: colores.colorAcento,
                },
                pressed && { opacity: 0.9 },
              ]}
              testID="tarjeta-tengo-barberia"
            >
              <Icono nombre="tienda" color={colores.colorAcentoTexto} tamano={22} />
              <View style={estilos.textoFlex}>
                <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                  {t.tengoBarberiaTitulo}
                </Text>
                <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                  {t.tengoBarberiaTexto}
                </Text>
              </View>
              <Icono nombre="enlaceExterno" color={colores.colorAcentoTexto} tamano={18} />
            </Pressable>
          </Entrada>
        ) : null}

        {/* Cerrar sesión */}
        <Entrada indice={7}>
          <Boton
            etiqueta={t.cerrarSesion}
            tipo="texto"
            deshabilitado={cierre.isPending}
            alPresionar={() => {
              cierre.reset();
              setConfirmandoSalida(true);
            }}
            testID="boton-cerrar-sesion"
          />
        </Entrada>

        {/* Versión de la app */}
        <Text
          style={[tipografia.ayuda, estilos.version, { color: colores.colorTextoSecundario }]}
          testID="version-app"
        >
          {t.version(versionApp)}
        </Text>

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
  contenido: { gap: espacios.espacio4, paddingHorizontal: espacios.espacio4 },
  cabecera: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    overflow: 'hidden',
    padding: espacios.espacio5,
  },
  filaCabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio4,
  },
  datosCabecera: { flex: 1, gap: espacios.espacio1 },
  grupo: { gap: espacios.espacio2 },
  bloqueApariencia: {
    borderTopWidth: 1,
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  selectorTema: {
    width: '100%',
  },
  textoFlex: { flex: 1 },
  tarjetaMembresias: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  membresia: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  tarjetaPropietario: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: espacios.espacio7 + espacios.espacio4,
    padding: espacios.espacio4,
  },
  version: { textAlign: 'center' },
  cabeceraHoja: { gap: espacios.espacioIcono },
});
