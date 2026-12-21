import { useId, useRef, useState, type FormEvent } from "react";
import { WHATSAPP, type Id } from "./datos";

export type Respuesta = { destino: Id | null; video: string | null; respuesta: string };
/** La firma la pone el servidor y se devuelve igual: sin ella, el copiloto no recuerda esa respuesta. */
type Vuelta = { pregunta: string; respuesta: string; firma: string };

async function preguntar(pregunta: string, antes: Vuelta[]): Promise<Respuesta & { firma: string }> {
  const r = await fetch("/api/copiloto", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pregunta, antes, tactil: window.matchMedia("(pointer: coarse)").matches }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!r.ok) throw new Error(r.status === 429 ? "limite" : "fallo");
  return r.json();
}

type Props = {
  /** Lo último que dijo, mientras siga teniendo que ver con el lugar donde está la nave. */
  dicho: string | null;
  viajando: boolean;
  oculto: boolean;
  alResponder: (r: Respuesta) => void;
};

/** Preguntas por David, sus proyectos o el sitio; responde y la nave te lleva a donde se ve mejor. */
export function Copiloto({ dicho, viajando, oculto, alResponder }: Props) {
  const campo = useId();
  const charla = useRef<Vuelta[]>([]);
  const [texto, setTexto] = useState("");
  const [estado, setEstado] = useState<"listo" | "pensando" | "limite" | "fallo">("listo");

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const pregunta = texto.trim();
    if (!pregunta || estado === "pensando") return;
    setEstado("pensando");
    try {
      const { firma, ...r } = await preguntar(pregunta, charla.current);
      charla.current = [...charla.current, { pregunta, respuesta: r.respuesta, firma }].slice(-3);
      setTexto("");
      setEstado("listo");
      alResponder(r);
    } catch (error) {
      setEstado(error instanceof Error && error.message === "limite" ? "limite" : "fallo");
    }
  };

  return (
    <section className="copiloto" data-oculto={oculto} aria-label="Copiloto">
      <div aria-live="polite">
        {estado === "pensando" && <p className="copiloto-dice">Pensando…</p>}
        {estado === "listo" && dicho && <p className="copiloto-dice">{dicho}</p>}
        {(estado === "limite" || estado === "fallo") && (
          <p className="copiloto-dice">
            {estado === "limite" ? "Por hoy ya respondí todas las preguntas que puedo. " : "No pude responder esta vez. Prueba de nuevo o "}
            <a href={WHATSAPP} target="_blank" rel="noreferrer">{estado === "limite" ? "Escríbele a David por WhatsApp" : "escríbele a David por WhatsApp"}</a>.
          </p>
        )}
      </div>
      <form onSubmit={enviar}>
        <label htmlFor={campo} className={viajando ? "solo-lector" : undefined}>O pregúntale a mi copiloto de IA lo que quieras saber de mí o de este sitio.</label>
        <div className="copiloto-campo">
          <input
            id={campo}
            aria-label="Pregúntale al copiloto"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={viajando || dicho ? "Pregúntale algo más" : "¿Cómo me muevo por aquí?"}
            maxLength={400}
            autoComplete="off"
            enterKeyHint="send"
          />
          <button type="submit" aria-label="Preguntar" disabled={!texto.trim() || estado === "pensando"}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 16V4.5M4.8 9.6 10 4.4l5.2 5.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </form>
    </section>
  );
}
