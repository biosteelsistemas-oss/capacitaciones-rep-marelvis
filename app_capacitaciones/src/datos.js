import formulariosBase from './data/formularios.publico.json';
import catalogos from './data/catalogos.json';
export { calificar, esCalificable, aplicarClaves } from './calificacion.js';
import { esCalificable } from './calificacion.js';
import {
  Siren, Apple, ClipboardCheck, Star, Bone, Receipt, Bot, HeartPulse, ShieldCheck, HardHat, Wrench,
  Stethoscope, CalendarCheck, Landmark, Wallet, Package, UserSearch, Brain, BadgeDollarSign,
  MessagesSquare, Bike, ChartLine, Target, BookOpen,
} from 'lucide-react';

/* ---------- Categorías e íconos ---------- */
const REGLAS = [
  [/comando-de-incidentes/, Siren, 'Seguridad y salud'],
  [/alimentacion/, Apple, 'Bienestar'],
  [/control-de-asistencia/, ClipboardCheck, 'Formatos GH'],
  [/^evaluacion-de-capacitaciones/, Star, 'Formatos GH'],
  [/verificacion-de-la-eficacia/, Target, 'Formatos GH'],
  [/abumac|maxilo|anatomia/, Bone, 'Producto y técnica'],
  [/facturacion/, Receipt, 'Financiera'],
  [/inteligencia-artificial|ia-aplica/, Bot, 'Tecnología'],
  [/primeros-auxilios/, HeartPulse, 'Seguridad y salud'],
  [/sg-sst/, ShieldCheck, 'Seguridad y salud'],
  [/peligro/, HardHat, 'Seguridad y salud'],
  [/herramientas-manuales/, Wrench, 'Seguridad y salud'],
  [/incapacidades/, Stethoscope, 'Gestión humana'],
  [/permisos/, CalendarCheck, 'Gestión humana'],
  [/exogena/, Landmark, 'Financiera'],
  [/nomina/, Wallet, 'Gestión humana'],
  [/logistica/, Package, 'Operaciones'],
  [/reclutamiento/, UserSearch, 'Tecnología'],
  [/estres/, Brain, 'Bienestar'],
  [/inexactitudes/, BadgeDollarSign, 'Gestión humana'],
  [/feedback/, MessagesSquare, 'Bienestar'],
  [/motos/, Bike, 'Seguridad y salud'],
  [/financiera/, ChartLine, 'Financiera'],
];

export function iconoDe(id) {
  return (REGLAS.find(([re]) => re.test(id)) || [null, BookOpen])[1];
}
export function categoriaDe(id) {
  return (REGLAS.find(([re]) => re.test(id)) || [null, null, 'Otras'])[2];
}

/* ---------- Títulos legibles ---------- */
const MINUSCULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'en', 'el', 'a', 'por', 'o']);
const SIGLAS = new Set(['SG-SST', 'IA', 'GH', 'SCI']);
export function tituloBonito(t) {
  return t
    .toLowerCase()
    .split(' ')
    .map((w, i) => {
      const up = w.toUpperCase();
      if (SIGLAS.has(up)) return up;
      if (i > 0 && MINUSCULAS.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ')
    .replace(/\(viaje/i, '(Viaje');
}

/* ---------- Firmas de los responsables (formatos GH, Gestión humana y FOR-GH-023) ---------- */
export const FIRMAS = [
  { rol: 'Quien Diligencia', img: '/firma_bastidas.png' },
  { rol: 'Lider del proceso', img: '/firma_buelvas.png' },
];
// Firmas propias de algunos formularios (el líder del proceso cambia)
const FIRMAS_POR_FORM = [
  [/facturacion/, [FIRMAS[0], { rol: 'Lider del proceso', img: '/firma_cequea.png' }]],
];
/** Firmas que lleva la hoja de respuesta de un formulario (null = sin firmas) */
export function firmasDe(f) {
  const propia = FIRMAS_POR_FORM.find(([re]) => re.test(f.id));
  if (propia) return propia[1];
  if (categoriaDe(f.id) === 'Tecnología') return [FIRMAS[0], { rol: 'Lider del proceso', img: '/firma_tecnologia.png' }];
  return ['Formatos GH', 'Gestión humana', 'Seguridad y salud', 'Bienestar'].includes(categoriaDe(f.id)) ? FIRMAS : null;
}

export const ORDEN_CATEGORIAS =['Formatos GH', 'Seguridad y salud', 'Gestión humana', 'Bienestar', 'Producto y técnica', 'Financiera', 'Operaciones', 'Tecnología', 'Otras'];

/** Formularios con catálogos resueltos */
export function construirFormularios() {
  const temas = unir(catalogos.temas, formulariosBase.filter((f) => f.puntosTotal).map((f) => tituloBonito(f.titulo)));
  const cat = { ...catalogos, temas };
  return formulariosBase.map((f) => ({
    ...f,
    tituloBonito: tituloBonito(f.titulo),
    categoria: categoriaDe(f.id),
    preguntas: f.preguntas.map((p) => {
      const q = { ...p };
      if (p.catalogo) q.opciones = cat[p.catalogo] || [];
      return q;
    }),
  }));
}

function unir(...listas) {
  const vistos = new Map();
  for (const l of listas) for (const v of l) {
    const k = v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!vistos.has(k)) vistos.set(k, v);
  }
  return [...vistos.values()].sort((a, b) => a.localeCompare(b, 'es'));
}

export const fmt = (n) => (n == null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

export function fechaCorta(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Nombre de quien respondió (primera pregunta de nombre que exista) */
export function nombreDe(form, respuestas) {
  const p = form.preguntas.find((q) => /nombre y apellido|^colaborador$/i.test(q.texto));
  return (p && respuestas[p.id]) || 'Sin nombre';
}
export function valorDe(form, respuestas, re) {
  const p = form.preguntas.find((q) => re.test(q.texto));
  return (p && respuestas[p.id]) || '';
}
