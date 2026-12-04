// Iconos de la App 2.0 (Figma 53:5): Lucide con trazo de 1,75 (diseno-movil). El color sale
// siempre de un token del tema.
import {
  Bell,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
  ImageIcon,
  ListFilter,
  Lock,
  type LucideIcon,
  Mail,
  MapPin,
  Phone,
  Plus,
  Scissors,
  Search,
  Shield,
  Sparkles,
  Star,
  Store,
  SwitchCamera,
  TriangleAlert,
  User,
} from 'lucide-react-native';

const ICONOS = {
  abajo: ChevronDown,
  alerta: TriangleAlert,
  arriba: ChevronUp,
  atras: ChevronLeft,
  brujula: Compass,
  buscar: Search,
  calendario: Calendar,
  camara: Camera,
  campana: Bell,
  candado: Lock,
  check: Check,
  copiar: Copy,
  corazon: Heart,
  correo: Mail,
  destello: Sparkles,
  enlaceExterno: ExternalLink,
  escudo: Shield,
  estrella: Star,
  filtro: ListFilter,
  girarCamara: SwitchCamera,
  imagen: ImageIcon,
  mas: Plus,
  ojo: Eye,
  ojoCerrado: EyeOff,
  reloj: Clock,
  siguiente: ChevronRight,
  telefono: Phone,
  tienda: Store,
  tijera: Scissors,
  ubicacion: MapPin,
  usuario: User,
} satisfies Record<string, LucideIcon>;

export type NombreIcono = keyof typeof ICONOS;

export const TRAZO_ICONO = 1.75;

interface PropiedadesIcono {
  nombre: NombreIcono;
  color: string;
  tamano?: number;
  testID?: string;
}

export function Icono({ nombre, color, tamano = 24, testID }: PropiedadesIcono) {
  const Componente = ICONOS[nombre];
  return (
    // Icono decorativo: aria-hidden lo oculta al lector de pantalla en iOS, Android y web.
    // accessible={false} no sirve aqui: react-native-svg lo pasa tal cual al <svg> del DOM.
    <Componente
      aria-hidden
      color={color}
      size={tamano}
      strokeWidth={TRAZO_ICONO}
      testID={testID ?? `icono-${nombre}`}
    />
  );
}
