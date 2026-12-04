import { filtrarPalabras } from '../../../shared-kernel/public-api';

/** Lo más largo que puede escribir el niño en un mensaje al asistente. */
export const MAX_CARACTERES_MENSAJE = 300;

export type MotivoModeracion = 'DATOS_PERSONALES' | 'INAPROPIADO' | null;

/** Una cifra, en número o en palabra ("nueve", "8"), para los teléfonos dictados con letras. */
const CIFRA = String.raw`(?:\b(?:cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b|\d)`;
/** Lo que no puede ser un apodo después de "me dicen" ("me dicen que lea", "me dicen la verdad"). */
const NO_ES_APODO = String.raw`(?!(?:que|a|al|lo|le|les|la|el|los|las|un|una|eso|esto|cosas|siempre|nada|todo|muy|mucho|si|no|por|para|cuando|porque|de|del|en|con|y|o)(?!\p{L}))`;
/** Frases con las que el niño dice dónde vive, aunque no use "en" ("vivo por el mercado", "al costado de la plaza"). */
const LUGAR = String.raw`(?:en|por|cerca del?|al costado del?|al lado del?|frente al?|detr[aá]s del?)`;

/** Cada patrón de dato personal y con qué se reemplaza (RN-02, RN-16: el asistente no los guarda ni los usa). */
const DATOS_PERSONALES: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo]'],
  // El correo a medias ("ana@gmail") o dictado ("ana arroba gmail punto com").
  [/[\w.+-]+@[\w-]+/g, '[correo]'],
  [/[\w.+-]+\s+arroba\s+[\w-]+(?:\s*(?:\bpunto\b|\.)\s*[\w-]+)*/gi, '[correo]'],
  [/\b(?:https?:\/\/|www\.)\S+/gi, '[enlace]'],
  // Teléfonos, DNI y otros números largos (6 cifras o más, con espacios o guiones), también dictados con letras.
  [new RegExp(String.raw`\+?${CIFRA}(?:[\s,.-]*${CIFRA}){5,}`, 'gi'), '[número] '],
  [/(?:\+?\d[\s-]?){6,}/g, '[número] '],
  // Usuarios de redes: "@anita_123" y "mi tiktok es anita_123" (no una @ suelta).
  [/(^|[^\w@])@[A-Za-z0-9_][\w.]*[A-Za-z0-9_]/g, '$1[enlace]'],
  [/\b(mi (?:facebook|face|fb|tiktok|instagram|insta|youtube|whatsapp|wasap|wsp|usuario)(?: es| se llama|:))\s+(?!\[)[^\s,;!?]+/gi, '$1 [enlace]'],
  // "Me llamo ana quispe", "mi mamá se llama Rosa": el nombre aunque esté en minúsculas (hasta 4 palabras, sin cruzar "y", "pero"…).
  [
    /\b(me llamo|mi nombre es|mi nombre completo es|mi apellido es|mis apellidos son|mi (?:pap[aá]|mam[aá]|herman[oa]|abuel[oa]|t[ií][oa]|prim[oa]|profe|profesora|profesor|amig[oa]) se llama)\s+\p{L}+(?:\s+(?!(?:y|e|o|pero|porque|que|con|en|tengo|soy|estoy|vivo|me|mi|no)(?!\p{L}))\p{L}+){0,3}/giu,
    '$1 [nombre]',
  ],
  // "Soy Ana Quispe", pero no "soy feliz": solo si sigue un nombre con mayúscula.
  [/\b([Ss]oy)\s+[A-ZÁÉÍÓÚÑ]\p{L}+(?:\s+[A-ZÁÉÍÓÚÑ]\p{L}+){0,3}/gu, '$1 [nombre]'],
  // Apodos: "me dicen Pepito", "me apodan la Chiqui"; el artículo solo cuenta si sigue una mayúscula.
  [new RegExp(String.raw`\b([Mm]e dicen|[Mm]e apodan|[Mm]i apodo es|[Mm]i chapa es)\s+(?:(?:la|el)\s+(?=\p{Lu}))?${NO_ES_APODO}\p{L}+`, 'gu'), '$1 [nombre]'],
  [new RegExp(String.raw`\b(vivo ${LUGAR}|mi casa (?:queda|est[aá]) ${LUGAR}|mi direcci[oó]n es)\s+[^.,;!?\n]+`, 'gi'), '$1 [dirección]'],
  [/\b(calle|avenida|av\.?|jir[oó]n|jr\.?|pasaje|psje\.?|urbanizaci[oó]n|urb\.?|mz\.?)\s+[^.,;!?\n]*\d+[^.,;!?\n]*/gi, '[dirección]'],
  [
    /\b(mi (?:colegio|escuela) (?:es|se llama)|estudio en el colegio|estudio en la escuela|estudio en la I\.?\s?E\.?|voy al colegio|instituci[oó]n educativa)\s+[^.,;!?\n]+/gi,
    '$1 [colegio]',
  ],
  // El número de la escuela suelto: "I.E. N° 38145", "IE 38001".
  [/\bI\.?\s?E\.?\s*(?:N\s*[°º.]\s*)?\d{3,6}\b/g, '[colegio]'],
];

/** "Urb.", "Jr.", "Av.": sin el punto, para que una dirección no se corte ahí. */
const ABREVIATURAS = /\b(urb|av|jr|psje|mz|lt|nro|dpto)\./gi;

/**
 * RF-073 (moderación de entrada): quita los datos personales que el niño escriba y tapa las groserías
 * antes de guardar o usar el mensaje. Lo que quede es lo único que se conserva (30 días).
 */
export function moderarEntrada(mensaje: string): { texto: string; motivo: MotivoModeracion } {
  let texto = mensaje.replace(/\s+/g, ' ').trim().slice(0, MAX_CARACTERES_MENSAJE).replace(ABREVIATURAS, '$1');
  let personales = false;
  for (const [patron, reemplazo] of DATOS_PERSONALES) {
    const nuevo = texto.replace(patron, reemplazo);
    if (nuevo !== texto) personales = true;
    texto = nuevo;
  }
  const { texto: limpio, filtrado } = filtrarPalabras(texto.replace(/\s+/g, ' ').trim());
  return { texto: limpio, motivo: personales ? 'DATOS_PERSONALES' : filtrado ? 'INAPROPIADO' : null };
}
