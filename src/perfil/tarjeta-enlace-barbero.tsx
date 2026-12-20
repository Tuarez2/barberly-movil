// «Mi enlace para reservar» en el Perfil del barbero (E4D.AA, T10.117, D-109, D-72): QR grande,
// copiar el enlace, compartirlo con la hoja nativa y guardar el QR en la galería. Todo es local:
// funciona sin conexión; guardar depende del permiso de la galería. Sin EXPO_PUBLIC_URL_BASE_PUBLICA
// muestra un aviso y no ofrece nada. El permiso de solo escritura se pide al tocar «Guardar QR» y el
// archivo temporal se borra siempre (guardar-galeria.ts). El nombre del QR y del mensaje es el
// nombre público que ve el cliente (GET /barberias/:id/barberos/:perfilId, en la caché de la
// sesión). Sin él (sin conexión y sin caché, o si la consulta falla) la imagen lleva solo el QR y
// la marca y el mensaje no nombra a nadie: nunca se usa el nombre de la cuenta.
import * as Clipboard from 'expo-clipboard';
import { useRef, useState } from 'react';
import { Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type Svg from 'react-native-svg';

import { usePerfilBarberoReserva } from '@/api/barberias';
import { guardarImagenEnGaleria } from '@/asesor/guardar-galeria';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { Esqueleto } from '@/componentes/esqueleto';
import { Icono } from '@/componentes/icono';
import { Tarjeta } from '@/componentes/tarjeta';
import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { urlEnlaceBarbero } from './enlace-barbero';
import { pngDeSvg } from './png-svg';
import { proporcionQr, QrBarbero } from './qr-barbero';

const t = textos.enlaceBarbero;
const ANCHO_MAXIMO_QR = 320;

interface Propiedades {
  barberiaId: string;
  perfilId: string;
}

type Mensaje = { tipo: 'error' | 'informacion'; texto: string } | null;

export function TarjetaEnlaceBarbero({ barberiaId, perfilId }: Propiedades) {
  const { colores } = useTema();
  const { width } = useWindowDimensions();
  const avisoBreve = useAvisoBreve();
  const svgRef = useRef<Svg>(null);
  const guardandoRef = useRef(false);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const enlace = urlEnlaceBarbero(barberiaId, perfilId);
  const publico = usePerfilBarberoReserva(enlace ? barberiaId : '', enlace ? perfilId : null);
  const nombre = publico.data?.nombreVisible ?? null;
  // Con conexión y sin caché se espera el nombre público para no cambiar la imagen al llegar.
  const esperandoNombre = publico.isPending && publico.fetchStatus === 'fetching';
  const anchoQr = Math.min(ANCHO_MAXIMO_QR, Math.max(width - espacios.espacio5 * 4, 160));

  const copiar = async () => {
    if (!enlace) return;
    setMensaje(null);
    try {
      await Clipboard.setStringAsync(enlace);
      haptica.exito();
      avisoBreve.mostrar(t.copiado);
    } catch {
      haptica.error();
      setMensaje({ tipo: 'error', texto: t.errorCopiar });
    }
  };

  const compartir = async () => {
    if (!enlace) return;
    setMensaje(null);
    try {
      const message = nombre
        ? t.mensajeCompartir(nombre, enlace)
        : t.mensajeCompartirSinNombre(enlace);
      await Share.share({ message, title: t.asuntoCompartir });
    } catch {
      setMensaje({ tipo: 'error', texto: t.errorCompartir });
    }
  };

  const guardar = async () => {
    if (!enlace || guardandoRef.current) return;
    guardandoRef.current = true;
    setGuardando(true);
    setMensaje(null);
    try {
      const resultado = await guardarImagenEnGaleria('barlis-qr-barbero', 'image/png', async () => {
        const svg = svgRef.current;
        if (!svg) throw new Error('QR no disponible');
        return pngDeSvg(svg, proporcionQr(enlace, nombre !== null));
      });
      if (resultado === 'sin-permiso') {
        haptica.error();
        setMensaje({ tipo: 'informacion', texto: t.sinPermiso });
        return;
      }
      haptica.exito();
      avisoBreve.mostrar(t.guardado);
    } catch {
      haptica.error();
      setMensaje({ tipo: 'error', texto: t.errorGuardar });
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  };

  return (
    <Tarjeta testID="tarjeta-enlace-barbero">
      <View style={estilos.contenido}>
        <Text
          accessibilityRole="header"
          style={[tipografia.subtitulo, { color: colores.colorTinta }]}
        >
          {t.titulo}
        </Text>
        {enlace && esperandoNombre ? (
          <View testID="cargando-enlace-barbero">
            <Esqueleto alto={anchoQr} />
          </View>
        ) : enlace ? (
          <>
            <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
              {t.descripcion}
            </Text>
            <View style={estilos.qr}>
              <QrBarbero
                enlace={enlace}
                nombre={nombre}
                ancho={anchoQr}
                svgRef={svgRef}
                testID="qr-enlace-barbero"
              />
            </View>
            <View style={estilos.acciones}>
              <Boton
                etiqueta={t.copiar}
                tipo="secundario"
                iconoIzquierdo={<Icono nombre="copiar" tamano={18} color={colores.colorTinta} />}
                alPresionar={() => void copiar()}
                testID="boton-copiar-enlace"
              />
              <Boton
                etiqueta={t.compartir}
                tipo="secundario"
                iconoIzquierdo={<Icono nombre="compartir" tamano={18} color={colores.colorTinta} />}
                alPresionar={() => void compartir()}
                testID="boton-compartir-enlace"
              />
              <Boton
                etiqueta={t.guardar}
                cargando={guardando}
                deshabilitado={guardando}
                alPresionar={() => void guardar()}
                testID="boton-guardar-qr"
              />
            </View>
            {mensaje ? (
              <Aviso tipo={mensaje.tipo} mensaje={mensaje.texto} testID="aviso-enlace-barbero" />
            ) : null}
          </>
        ) : (
          <Aviso tipo="informacion" mensaje={t.sinConfiguracion} testID="aviso-sin-base-publica" />
        )}
      </View>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espacios.espacio3 },
  qr: { alignItems: 'center' },
  acciones: { gap: espacios.espacio2 },
});
