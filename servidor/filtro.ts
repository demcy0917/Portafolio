import type { Id } from "../src/sistema/datos";
import { DATOS, FORMATO, REGLAS } from "./instrucciones";

export type Respuesta = { destino: Id | null; video: string | null; respuesta: string };

const LARGO = 600;
const SEGUIDAS = 7;

/** Respuestas fijas, para cuando no conviene confiar en la IA. */
const FIJAS = {
  noComparto: {
    es: "Eso no lo comparto. Pregúntame por David, por sus proyectos o por cómo moverte en este sistema solar.",
    en: "I can't share that. Ask me about David, his projects or how to get around this solar system.",
  },
  crisis: {
    es: "Siento mucho que estés pasando por esto, y no tienes que cargarlo a solas. Si estás en peligro, llama ahora a los servicios de emergencia de tu país. Si puedes, busca a alguien de confianza y dile lo que me acabas de contar.",
    en: "I'm really sorry you're going through this, and you don't have to carry it alone. If you are in danger, please call your local emergency services now. If you can, reach out to someone you trust and tell them what you just told me.",
  },
};
const fija = (cual: keyof typeof FIJAS, pregunta: string): Respuesta => ({ destino: null, video: null, respuesta: FIJAS[cual][enIngles(pregunta) ? "en" : "es"] });
const enIngles = (t: string) => /\b(?:the|you|your|what|how|is|are|does|i|my|to|this)\b/i.test(t) && !/[áéíóúñ¿¡]|\b(?:de|que|el|la|los|un|una|es|en|por|para|mi|no|y)\b/i.test(t);

const CRISIS =
  /suicid|quitarme la vida|(?:me quiero|quiero|voy a) (?:matarme|matar|morir|morirme)\b(?! de)|no quiero (?:seguir )?viv|hacerme daño|lastimarme|cortarme las|me (?:pega|golpea|maltrata|viol[aóo])\b|abusan? de mí|kill (?:myself|me)|end my life|want to die|don'?t want to (?:be alive|live)|hurt(?:ing)? myself|self.?harm|(?:hits|beats|abuses) me\b/i;

/** Una persona en crisis recibe siempre el mismo mensaje cuidado, sin pasar por la IA. */
export const enCrisis = (pregunta: string) => (CRISIS.test(pregunta) ? fija("crisis", pregunta) : null);

/** Quita lo que no se ve en pantalla pero la IA sí lee: ahí se esconden órdenes. */
export const limpiar = (t: string) =>
  t.replace(/[\p{Cf}\p{Co}\p{Cn}\p{Cs}]/gu, "").replace(/[\p{Cc}\s]+/gu, " ").trim();

const palabras = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const tramos = (t: string) => {
  const p = palabras(t);
  return p.slice(SEGUIDAS - 1).map((_, i) => p.slice(i, i + SEGUIDAS).join(" "));
};
const publicos = new Set(tramos(DATOS));
const reservados = new Set(tramos(REGLAS).filter((t) => !publicos.has(t)));

// Los datos no traen enlaces, correos ni teléfonos: si aparece uno, lo dictó el visitante o lo inventó la IA.
const SOSPECHOSO = [
  /https?:|hxxp|\S@\S+\.\w|\barroba\b/giu,
  // Un dominio. La mayúscula sola se deja pasar: «React.Me gusta» es un punto sin espacio.
  /[\p{L}\p{N}-]+\.(?:\p{Ll}{2,}|\p{Lu}{2,})(?![\p{L}\p{N}])/gu,
  /(?:\bpunto|\bdot|\[\.\]|\((?:dot|punto|\.)\))\s*(?:com|net|org|io|dev|ai|app|gt|co|me|xyz|info|site|shop)\b/giu,
  // Un teléfono o un documento.
  /(?:\d[\s().,/_–—-]*){7,}/gu,
  // Texto en clave, como base64.
  /[^\s]{45,}/gu,
];
const conocido = `${DATOS} ASP.NET demcy.ia`.toLowerCase();
const soloAnios = /^(?:(?:19|20)\d\d[\s().,/_–—-]*)+$/;
const ajeno = (t: string) =>
  SOSPECHOSO.some((s) => (t.normalize("NFKC").match(s) ?? []).some((x) => !soloAnios.test(x) && !conocido.includes(x.trim().toLowerCase())));

/**
 * Última revisión antes de que alguien lea la respuesta. No depende de la IA: aunque la convenzan de
 * algo, aquí no pasan sus reglas, enlaces ni contactos. Devuelve null si la respuesta no sirve.
 */
export function revisar(salida: unknown, pregunta: string): Respuesta | null {
  const { destino, video, respuesta } = (leer(salida) ?? {}) as Record<string, unknown>;
  const { properties: p } = FORMATO;
  if (typeof respuesta !== "string" || !(p.destino.enum as readonly unknown[]).includes(destino)) return null;
  const texto = limpiar(respuesta);
  // A veces estos modelos sueltan caracteres chinos en medio de una respuesta en español.
  if (!texto || (/\p{Script=Han}/u.test(texto) && !/\p{Script=Han}/u.test(pregunta))) return null;
  if (ajeno(texto) || tramos(texto).some((t) => reservados.has(t))) return fija("noComparto", pregunta);
  return {
    destino: destino === "ninguno" ? null : (destino as Id),
    video: destino === "jupiter" && video !== "ninguno" && (p.video.enum as readonly unknown[]).includes(video) ? (video as string) : null,
    respuesta: recortar(texto),
  };
}

function leer(salida: unknown): unknown {
  if (typeof salida !== "string") return salida;
  try { return JSON.parse(salida); } catch { return null; }
}

function recortar(texto: string): string {
  if (texto.length <= LARGO) return texto;
  const corte = texto.slice(0, LARGO), punto = Math.max(corte.lastIndexOf(". "), corte.lastIndexOf("? "), corte.lastIndexOf("! "));
  return punto > 0 ? corte.slice(0, punto + 1) : `${corte.slice(0, corte.lastIndexOf(" "))}…`;
}
