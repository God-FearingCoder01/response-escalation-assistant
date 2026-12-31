import {
  Zap, ShieldCheck, ChartColumn, ListChecks, Trash2, Building2, Lightbulb, CalendarDays,
  MessageSquare, Clipboard, Clock, ScanText, Pencil, Mail, Download, Star, Flame, Folder,
  Languages, CircleCheck, Upload, LockKeyhole, Moon, LogOut, FileText, Pause, UserRound,
  CircleAlert, RefreshCw, Send, Save, Search, Signature, Sparkles, Sun, Tag, FlaskConical,
  Check, LockKeyholeOpen, ImageUp, TriangleAlert, Menu, X, Archive, Sunset, Link2, Ban, Info,
  CircleX, Ellipsis, ChevronRight, ChevronDown, Plus, Minus, ArrowLeft, ExternalLink, StickyNote
} from "lucide-react";

// Legacy paths remain valid for toast payloads and existing controls.
const icons = {
  Lightning: Zap, admin: ShieldCheck, bar_chart: ChartColumn, batch: ListChecks, bin: Trash2,
  building: Building2, bulb: Lightbulb, calendar: CalendarDays, chat: MessageSquare,
  clipboard: Clipboard, clock: Clock, dart: ScanText, edit: Pencil, email: Mail, export: Download,
  favorites: Star, fire: Flame, folder: Folder, globe: Languages, green_circle: CircleCheck,
  import: Upload, lock: LockKeyhole, locked: LockKeyhole, moon: Moon, out: LogOut,
  "out-light": LogOut, page: FileText, pause: Pause, person: UserRound, red_circle: CircleAlert,
  refresh: RefreshCw, rocket: Send, save: Save, search: Search, signed: Signature, sparkling: Sparkles,
  star: Star, sun: Sun, tag: Tag, test_tube: FlaskConical, tick: Check, unlocked: LockKeyholeOpen,
  unsigned: FileText, upload_picture: ImageUp, warning: TriangleAlert, menu: Menu, close: X,
  archive: Archive, sunset: Sunset, link: Link2, ban: Ban, info: Info, error: CircleX,
  external: ExternalLink, note: StickyNote, more: Ellipsis, right: ChevronRight, down: ChevronDown, plus: Plus, minus: Minus, back: ArrowLeft,
};

export default function Icon({ src, name, fallback, className = "h-4 w-4", alt, style, ...props }) {
  const key = name || src?.replace(/^\//, "").replace(/\.png$/, "");
  const Glyph = icons[key] || Info;
  const selected = key === "favorites" && fallback !== "☆";
  return <Glyph size={16} strokeWidth={1.85} fill={selected ? "currentColor" : "none"}
    aria-hidden={alt ? undefined : true} aria-label={alt || undefined} role={alt ? "img" : undefined}
    className={`inline-block shrink-0 align-[-0.15em] ${className}`} style={style} {...props}/>;
}
