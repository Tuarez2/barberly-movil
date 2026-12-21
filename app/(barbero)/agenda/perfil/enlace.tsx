// Perfil del barbero → «Mi enlace para reservar» (E4D.AA, T10.117, D-109): QR, nombre público,
// copiar, compartir y guardar. Solo con perfil de barbero en la membresía activa.
import { Aviso } from '@/componentes/aviso';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { TarjetaEnlaceBarbero } from '@/perfil/tarjeta-enlace-barbero';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';

const t = textos.enlaceBarbero;

export default function EnlaceBarbero() {
  const { activa } = useSesion();
  return (
    <PantallaFormulario
      encabezado="premium"
      titulo={t.tituloPantalla}
      subtitulo={t.descripcion}
      respaldoVolver="/(barbero)/agenda/(pestanas)/perfil"
    >
      {activa?.barberoId ? (
        <TarjetaEnlaceBarbero barberiaId={activa.barberia.id} perfilId={activa.barberoId} />
      ) : (
        <Aviso tipo="informacion" mensaje={t.sinPerfil} testID="aviso-sin-perfil-barbero" />
      )}
    </PantallaFormulario>
  );
}
