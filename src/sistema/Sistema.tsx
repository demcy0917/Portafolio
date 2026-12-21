import { useCallback, useEffect, useRef, useState } from "react";
import { Copiloto, type Respuesta } from "./Copiloto";
import { DAVID, PLANETAS, VIDEOS, WHATSAPP, type Id } from "./datos";
import type { Mundo } from "./Mundo";
import { Panel, cortoDe, vecino } from "./Panel";

const IDS: Id[] = ["sol", ...PLANETAS.map((p) => p.id)];
const ANGOSTO = "(max-width: 859px)";

type Props = { destino: Id | null; bajo: boolean; quieto: boolean; alFallar: () => void };

/** El sistema solar: lienzo 3D, etiquetas y panel. */
export default function Sistema({ destino, bajo, quieto, alFallar }: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const mundo = useRef<Mundo | null>(null);
  const etiquetas = useRef(new Map<Id, HTMLAnchorElement>());
  const esquina = useRef<HTMLDivElement>(null);
  const [carga, setCarga] = useState(0);
  const [listo, setListo] = useState(false);
  const [llegada, setLlegada] = useState<Id | null>(null);
  const [ultimo, setUltimo] = useState<Id>(destino ?? "sol");
  const [video, setVideo] = useState(0);
  const [dicho, setDicho] = useState<{ texto: string; en: Id | null } | null>(null);
  const destinoRef = useRef(destino);
  destinoRef.current = destino;

  const encuadrar = useCallback(() => {
    const abierto = destinoRef.current !== null, angosto = window.matchMedia(ANGOSTO).matches;
    const h = window.innerHeight;
    mundo.current?.encuadrar(
      angosto
        ? { derecha: 0, abajo: abierto ? h * 0.56 : esquina.current!.offsetHeight + 24, arriba: 64 }
        : { derecha: abierto ? 488 : 0, abajo: 0, arriba: abierto ? 0 : 30 },
    );
  }, []);

  useEffect(() => {
    let vivo = true;
    import("./Mundo")
      .then(({ Mundo }) =>
        Mundo.crear(
          lienzo.current!,
          { bajo, quieto },
          {
            alLlegar: (id) => setLlegada(id),
            alElegir: (id) => { location.hash = id; },
            alElegirVideo: setVideo,
          },
          (p) => vivo && setCarga(p),
        ),
      )
      .then((m) => {
        if (!vivo) return m.destruir();
        mundo.current = m;
        if (import.meta.env.DEV) (window as unknown as { mundo: Mundo }).mundo = m;
        etiquetas.current.forEach((el, id) => m.etiqueta(id, el));
        encuadrar();
        m.irA(destinoRef.current);
        setListo(true);
      })
      .catch((e) => { console.error(e); if (vivo) alFallar(); });
    window.addEventListener("resize", encuadrar);
    return () => {
      vivo = false;
      window.removeEventListener("resize", encuadrar);
      mundo.current?.destruir();
      mundo.current = null;
    };
  }, [bajo, quieto, encuadrar, alFallar]);

  useEffect(() => {
    if (destino) setUltimo(destino);
    setDicho((d) => (d?.en === destino ? d : null));
    encuadrar();
    mundo.current?.irA(destino);
  }, [destino, encuadrar]);

  useEffect(() => mundo.current?.videoActivo(destino === "jupiter" ? video : -1), [video, destino, listo]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest("video, input, textarea")) return;
      const d = destinoRef.current;
      if (e.key === "Escape" && d) location.hash = "";
      if (e.key === "ArrowRight") location.hash = d ? vecino(d, 1) : "mercurio";
      if (e.key === "ArrowLeft") location.hash = d ? vecino(d, -1) : "neptuno";
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  const alResponder = useCallback((r: Respuesta) => {
    const aqui = destinoRef.current, a = r.destino ?? aqui;
    setDicho({ texto: r.respuesta, en: a });
    if (r.video) setVideo(Math.max(0, VIDEOS.findIndex((v) => v.slug === r.video)));
    if (a !== aqui) location.hash = a ?? "";
  }, []);

  const general = destino === null, abierto = destino !== null && llegada === destino;
  return (
    <div className="sistema" data-listo={listo}>
      <canvas ref={lienzo} aria-hidden="true" />

      <header className="cabecera">
        <a href="#sol">David Melgar</a>
        <nav aria-label="Principal">
          <a href={DAVID.cv.href} download={DAVID.cv.archivo} aria-label="Descargar CV"><span className="solo-ancho">Descargar CV</span><span className="solo-angosto">CV</span></a>
          <a href="#lista" aria-label="Ver como lista"><span className="solo-ancho">Ver como lista</span><span className="solo-angosto">Lista</span></a>
          <a className="cabecera-contacto" href={WHATSAPP} target="_blank" rel="noreferrer">Escríbeme</a>
        </nav>
      </header>

      <main>
        <div className="esquina" ref={esquina}>
          <div className="portada" data-ver={general} inert={!general}>
            <h1>Construyo con inteligencia artificial. Cada planeta es un proyecto.</h1>
            <p aria-live="polite">{listo ? "Toca uno y la nave te lleva. El sol soy yo." : `Cargando planetas, ${Math.round(carga * 100)} %`}</p>
          </div>
          <Copiloto dicho={dicho?.texto ?? null} viajando={!general} oculto={abierto} alResponder={alResponder} />
        </div>

        <nav className="etiquetas" data-ver={general && listo} inert={!general || !listo} aria-label="Planetas">
          {IDS.map((id) => (
            <a
              key={id}
              href={`#${id}`}
              ref={(el) => { if (el) etiquetas.current.set(id, el); else etiquetas.current.delete(id); }}
              onPointerEnter={() => mundo.current?.resaltar(id)}
              onPointerLeave={() => mundo.current?.resaltar(null)}
              onFocus={() => mundo.current?.resaltar(id)}
              onBlur={() => mundo.current?.resaltar(null)}
            >
              {cortoDe(id)}
            </a>
          ))}
        </nav>

        <Panel id={destino ?? ultimo} abierto={abierto} nota={dicho?.texto} video={video} alVideo={setVideo} />
      </main>
    </div>
  );
}
