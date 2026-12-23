// Iconos de la App 2.0 (Figma 53:5): Lucide con trazo de 1,75 (diseno-movil). El color sale
// siempre de un token del tema.
import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  Calendar,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleHelp,
  Clock,
  CloudOff,
  Compass,
  Copy,
  CreditCard,
  ExternalLink,
  Download,
  Ellipsis,
  Eye,
  EyeOff,
  FileText,
  Heart,
  ImageIcon,
  KeyRound,
  ListFilter,
  Lock,
  LogOut,
  type LucideIcon,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  Pencil,
  Phone,
  Plus,
  RotateCw,
  Scissors,
  QrCode,
  Search,
  Settings,
  Share2,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Store,
  Sun,
  Sunrise,
  SwitchCamera,
  Trash2,
  TriangleAlert,
  User,
  Users,
  X,
  Zap,
  ZapOff,
} from 'lucide-react-native';
import { iconosRedesSociales } from './iconos-redes-sociales';

const ICONOS = {
  ...iconosRedesSociales,
  abajo: ChevronDown,
  ajustes: SlidersHorizontal,
  alerta: TriangleAlert,
  amanecer: Sunrise,
  arriba: ChevronUp,
  atras: ChevronLeft,
  ayuda: CircleHelp,
  basura: Trash2,
  brujula: Compass,
  buscar: Search,
  calendario: Calendar,
  camara: Camera,
  campana: Bell,
  candado: Lock,
  cerrar: X,
  check: Check,
  dobleCheck: CheckCheck,
  compartir: Share2,
  copiar: Copy,
  corazon: Heart,
  correo: Mail,
  descargar: Download,
  destello: Sparkles,
  documento: FileText,
  enlaceExterno: ExternalLink,
  escudo: Shield,
  estrella: Star,
  filtro: ListFilter,
  flash: Zap,
  flashApagado: ZapOff,
  flechaDerecha: ArrowRight,
  girarCamara: SwitchCamera,
  imagen: ImageIcon,
  intercambio: ArrowLeftRight,
  lapiz: Pencil,
  llave: KeyRound,
  luna: Moon,
  masOpciones: Ellipsis,
  mas: Plus,
  mensaje: MessageCircle,
  ojo: Eye,
  ojoCerrado: EyeOff,
  qr: QrCode,
  reintentar: RotateCw,
  reloj: Clock,
  salir: LogOut,
  siguiente: ChevronRight,
  sinConexion: CloudOff,
  sistema: Smartphone,
  sol: Sun,
  tarjeta: CreditCard,
  telefono: Phone,
  tienda: Store,
  tijera: Scissors,
  tuerca: Settings,
  ubicacion: MapPin,
  usuario: User,
  usuarios: Users,
} satisfies Record<string, LucideIcon>;

export type NombreIcono = keyof typeof ICONOS;

export const TRAZO_ICONO = 1.75;

interface PropiedadesIcono {
  nombre: NombreIcono;
  color: string;
  tamano?: number;
  relleno?: string;
  testID?: string;
}

export function Icono({ nombre, color, tamano = 24, relleno, testID }: PropiedadesIcono) {
  const Componente = ICONOS[nombre];
  const rellenoPredeterminado =
    nombre === 'facebook' || nombre === 'tiktok' ? 'currentColor' : 'none';
  return (
    // Icono decorativo: aria-hidden lo oculta al lector de pantalla en iOS, Android y web.
    // accessible={false} no sirve aqui: react-native-svg lo pasa tal cual al <svg> del DOM.
    <Componente
      aria-hidden
      color={color}
      fill={relleno ?? rellenoPredeterminado}
      size={tamano}
      strokeWidth={TRAZO_ICONO}
      testID={testID ?? `icono-${nombre}`}
    />
  );
}
