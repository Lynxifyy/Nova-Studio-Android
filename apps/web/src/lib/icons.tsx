import type { ComponentType } from 'react';
import {
  AlignCenter, AlignLeft, AlignRight, AppWindow, ArrowLeft, ArrowRight, ArrowUpRight, Badge, BarChart3, Bell, Calendar, Check,
  CheckSquare, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsRight, ChevronsUpDown,
  Circle, CircleDot, Clock, Code, Copy, Download, Eye, EyeOff, File, Folder,
  GalleryHorizontal, GalleryHorizontalEnd, Github, Group, History, Image, Info, Layers,
  LayoutGrid, LayoutPanelTop, List, LoaderCircle, Lock, Mail, MessageSquare, Minus, Monitor, Move,
  MoveVertical, Palette, PanelBottom, PanelBottomOpen, PanelLeft, PanelLeftClose, PanelLeftOpen,
  PanelRight, PanelRightOpen, PanelTop, Play, Plus, RectangleHorizontal, Redo, RotateCcw, Save,
  Search, Settings, Share, SlidersHorizontal, Smartphone, Sparkles, Square, SquareStack, Star,
  Tablet, Tag, TextCursor, TextCursorInput, ToggleRight, Trash, Triangle, Type, Undo, Unlock,
  Upload, UserRound, Users, X, ZoomIn, ZoomOut,
} from 'lucide-react';
import type { LucideProps } from 'lucide-react';

function GoogleIcon({ size = 16, ...rest }: LucideProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...rest}>
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  );
}

function DiscordIcon({ size = 16, ...rest }: LucideProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...rest}>
      <path fill="#5865F2" d="M20.317 4.369a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.099.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.891.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

const ICONS: Record<string, ComponentType<LucideProps>> = {
  aligncenter: AlignCenter,
  alignleft: AlignLeft,
  alignright: AlignRight,
  appwindow: AppWindow,
  arrowleft: ArrowLeft,
  arrowright: ArrowRight,
  arrowupright: ArrowUpRight,
  badge: Badge,
  barchart3: BarChart3,
  bell: Bell,
  calendar: Calendar,
  check: Check,
  checksquare: CheckSquare,
  chevrondown: ChevronDown,
  chevronleft: ChevronLeft,
  chevronright: ChevronRight,
  chevronup: ChevronUp,
  chevronsright: ChevronsRight,
  chevronsupdown: ChevronsUpDown,
  circle: Circle,
  circledot: CircleDot,
  clock: Clock,
  code: Code,
  comment: MessageSquare,
  copy: Copy,
  discord: DiscordIcon,
  download: Download,
  eye: Eye,
  eyeoff: EyeOff,
  file: File,
  folder: Folder,
  galleryhorizontal: GalleryHorizontal,
  galleryhorizontalend: GalleryHorizontalEnd,
  github: Github,
  google: GoogleIcon,
  group: Group,
  history: History,
  image: Image,
  info: Info,
  layers: Layers,
  layoutgrid: LayoutGrid,
  layoutpaneltop: LayoutPanelTop,
  list: List,
  loadercircle: LoaderCircle,
  lock: Lock,
  mail: Mail,
  messagesquare: MessageSquare,
  minus: Minus,
  monitor: Monitor,
  move: Move,
  movevertical: MoveVertical,
  palette: Palette,
  panelbottom: PanelBottom,
  panelbottomopen: PanelBottomOpen,
  panelleft: PanelLeft,
  panelleftclose: PanelLeftClose,
  panelleftopen: PanelLeftOpen,
  panelright: PanelRight,
  panelrightopen: PanelRightOpen,
  paneltop: PanelTop,
  play: Play,
  plus: Plus,
  rectanglehorizontal: RectangleHorizontal,
  redo: Redo,
  rotateccw: RotateCcw,
  save: Save,
  search: Search,
  settings: Settings,
  share: Share,
  slidershorizontal: SlidersHorizontal,
  smartphone: Smartphone,
  sparkles: Sparkles,
  square: Square,
  squarestack: SquareStack,
  star: Star,
  tablet: Tablet,
  tag: Tag,
  textcursor: TextCursor,
  textcursorinput: TextCursorInput,
  toggleright: ToggleRight,
  trash: Trash,
  triangle: Triangle,
  type: Type,
  undo: Undo,
  unlock: Unlock,
  upload: Upload,
  userround: UserRound,
  users: Users,
  x: X,
  zoomin: ZoomIn,
  zoomout: ZoomOut,
};

export function iconComponent(name: string): ComponentType<LucideProps> {
  return ICONS[name.replace(/[-_\s]/g, '').toLowerCase()] ?? Circle;
}

export function Icon({ name, size = 16, strokeWidth = 1.8, ...rest }: { name: string; size?: number; strokeWidth?: number } & Omit<LucideProps, 'size' | 'name'>) {
  const Component = iconComponent(name);
  return <Component size={size} strokeWidth={strokeWidth} {...rest} />;
}
