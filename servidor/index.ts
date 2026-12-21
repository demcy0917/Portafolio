import { enCrisis, limpiar, revisar, type Respuesta } from "./filtro";
import { FORMATO, INSTRUCCIONES } from "./instrucciones";
import { video } from "./video";

export { Contador } from "./contador";

const LARGO_PREGUNTA = 400;
const LARGO_RESPUESTA = 700;
/** Cuántas preguntas anteriores recuerda. */
const MEMORIA = 3;

/** Una pregunta ya respondida. La firma prueba que la respuesta salió de aquí y nadie la cambió. */
type Vuelta = { pregunta: string; respuesta: string; firma: string };
type Modelo = { id: string; hasta: number; reserva: number };
type Mensaje = { role: "system" | "user" | "assistant"; content: string };

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith(".mp4")) return video(request, env);
    if (pathname !== "/api/copiloto") return error(404, "no-existe");
    if (request.method !== "POST") return error(405, "metodo");
    return responder(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;

async function responder(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  // Exigir JSON obliga al navegador a pedir permiso antes de llamar desde otro sitio, y aquí nadie lo da.
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) return error(415, "formato");
  if (!(Number(request.headers.get("Content-Length") ?? NaN) <= 16_000)) return error(413, "largo");
  const charla = leer(await request.json().catch(() => null));
  if (!charla) return error(400, "formato");

  // El día cambia a medianoche UTC, igual que lo gratis de Cloudflare.
  const hoy = new Date().toISOString().slice(0, 10);
  const cuenta = env.CONTADOR.getByName(hoy);
  const bytes = await cuenta.anotar(await huella(request.headers.get("CF-Connecting-IP") ?? "local", hoy), env.PREGUNTAS_POR_PERSONA);
  if (!bytes) return error(429, "limite");
  const llave = await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

  const mensajes: Mensaje[] = [{ role: "system", content: INSTRUCCIONES }];
  for (const v of charla.antes)
    if (await esNuestra(llave, v)) mensajes.push({ role: "user", content: envolver(v.pregunta) }, { role: "assistant", content: v.respuesta });
  mensajes.push({ role: "user", content: envolver(charla.pregunta, charla.tactil ? "táctil" : "con mouse") });

  const contestar = async (r: Respuesta) => Response.json({ ...r, firma: await firmar(llave, charla.pregunta, r) });
  const crisis = enCrisis(charla.pregunta);
  if (crisis) return contestar(crisis);

  let intentos = 0;
  for (const modelo of env.MODELOS as Modelo[]) {
    const vale = await cuenta.apartar(modelo.reserva, modelo.hasta);
    if (vale === null) continue;
    intentos++;
    const { salida, neuronas } = await pensar(env, modelo.id, mensajes);
    if (neuronas !== undefined) ctx.waitUntil(cuenta.cobrar(vale, neuronas));
    const r = revisar(salida, charla.pregunta);
    console.log({ evento: "copiloto", modelo: modelo.id, neuronas, destino: r?.destino, sirve: r !== null });
    if (r) return contestar(r);
  }
  return intentos ? error(502, "sin-respuesta") : error(429, "limite");
}

/** Le pregunta a un modelo. Si no se sabe cuánto gastó, `neuronas` va vacío y se queda contado lo apartado. */
async function pensar(env: Env, modelo: string, messages: Mensaje[]): Promise<{ salida?: unknown; neuronas?: number }> {
  try {
    const r = (await env.AI.run(
      modelo,
      {
        messages,
        max_completion_tokens: 700,
        reasoning_effort: "low",
        response_format: { type: "json_schema", json_schema: { name: "respuesta", strict: true, schema: FORMATO } },
      },
      // Todas las preguntas comparten las instrucciones: mandarlas a la misma máquina las cobra más baratas.
      { extraHeaders: { "x-session-affinity": "copiloto" }, signal: AbortSignal.timeout(15_000) },
    )) as { choices?: { message?: { content?: unknown } }[]; usage?: { neurons?: number } };
    return { salida: r.choices?.[0]?.message?.content, neuronas: r.usage?.neurons };
  } catch (e) {
    const { name, message } = e instanceof Error ? e : new Error(String(e));
    console.error({ evento: "copiloto-error", modelo, nombre: name, mensaje: message });
    return {};
  }
}

/** Deja las letras raras como letras normales: «ｉｇｎｏｒａ» se lee igual que «ignora». */
const normal = (t: string) => limpiar(t.normalize("NFKC"));
const envolver = (pregunta: string, pantalla?: string) => `<visitante${pantalla ? ` pantalla="${pantalla}"` : ""}>${pregunta.replace(/[<>]/g, " ")}</visitante>`;

function leer(cuerpo: unknown): { pregunta: string; antes: Vuelta[]; tactil: boolean } | null {
  const { pregunta, antes = [], tactil } = (cuerpo ?? {}) as { pregunta?: unknown; antes?: unknown; tactil?: unknown };
  if (typeof pregunta !== "string" || pregunta.length > LARGO_PREGUNTA || !Array.isArray(antes)) return null;
  const limpia = normal(pregunta);
  if (!limpia || limpia.length > LARGO_PREGUNTA) return null;
  const vueltas = antes.slice(-MEMORIA).filter(
    (v): v is Vuelta =>
      typeof v?.pregunta === "string" && typeof v.respuesta === "string" && typeof v.firma === "string" &&
      v.pregunta.length <= LARGO_PREGUNTA && v.respuesta.length <= LARGO_RESPUESTA && /^[0-9a-f]{64}$/.test(v.firma),
  );
  return { pregunta: limpia, tactil: tactil === true, antes: vueltas.map((v) => ({ ...v, pregunta: normal(v.pregunta) })) };
}

const sellado = (pregunta: string, respuesta: string) => new TextEncoder().encode(JSON.stringify([pregunta, respuesta]));
const firmar = async (llave: CryptoKey, pregunta: string, r: Respuesta) => hex(await crypto.subtle.sign("HMAC", llave, sellado(pregunta, r.respuesta)));
const esNuestra = (llave: CryptoKey, v: Vuelta) =>
  crypto.subtle.verify("HMAC", llave, Uint8Array.from(v.firma.match(/../g)!, (h) => parseInt(h, 16)), sellado(v.pregunta, v.respuesta));

/** Cuenta por conexión sin guardar la dirección IP. En IPv6 cuenta la red completa de la casa. */
async function huella(ip: string, dia: string): Promise<string> {
  const [inicio, fin] = ip.split("::").map((x) => x.split(":").filter(Boolean));
  const partes = fin ? [...inicio, ...Array<string>(Math.max(0, 8 - inicio.length - fin.length)).fill("0"), ...fin] : inicio;
  const red = ip.includes(":") ? partes.slice(0, 4).join(":") : ip;
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${dia} ${red}`))).slice(0, 24);
}

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const error = (status: number, codigo: string) => Response.json({ error: codigo }, { status });
