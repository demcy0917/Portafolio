import { useEffect, useRef, useState, type CSSProperties } from "react";
import { DAVID, INSTAGRAM, PLANETAS, VIDEOS, type Id, type Planeta } from "./datos";

const ORDEN: Id[] = ["sol", ...PLANETAS.map((p) => p.id)];
export const vecino = (id: Id, d: number): Id => ORDEN[(ORDEN.indexOf(id) + d + ORDEN.length) % ORDEN.length];
export const nombreDe = (id: Id) => (id === "sol" ? "David" : PLANETAS.find((p) => p.id === id)!.nombre);
export const cortoDe = (id: Id) => PLANETAS.find((p) => p.id === id)?.corto ?? nombreDe(id);
export const colores = (p: Pick<Planeta, "papel" | "tinta" | "acento">) => ({ "--papel": p.papel, "--tinta": p.tinta, "--acento": p.acento }) as CSSProperties;
const SOL = { papel: "#ffe7b3", tinta: "#3b1a02", acento: "#a83c08" };

type Props = {
  id: Id;
  abierto: boolean;
  /** Por qué el copiloto te trajo aquí. En pantallas anchas ya se lee junto a la nave. */
  nota?: string;
  video: number;
  alVideo: (i: number) => void;
};

export function Panel({ id, abierto, nota, video, alVideo }: Props) {
  const titulo = useRef<HTMLHeadingElement>(null);
  const caja = useRef<HTMLElement>(null);
  const planeta = PLANETAS.find((p) => p.id === id);

  useEffect(() => {
    if (!abierto) return;
    caja.current?.scrollTo(0, 0);
    // Si está escribiéndole al copiloto, no le quita el cursor.
    if (!(document.activeElement instanceof HTMLInputElement)) titulo.current?.focus({ preventScroll: true });
  }, [abierto, id]);

  return (
    <section ref={caja} className="panel" data-abierto={abierto} inert={!abierto} style={colores(planeta ?? SOL)} aria-labelledby="panel-titulo">
      <div className="panel-barra">
        <a className="redondo" href={`#${vecino(id, -1)}`} aria-label={`Anterior: ${nombreDe(vecino(id, -1))}`}><Flecha /></a>
        <span>{planeta?.planeta ?? "Sol"}</span>
        <a className="redondo" href={`#${vecino(id, 1)}`} aria-label={`Siguiente: ${nombreDe(vecino(id, 1))}`}><Flecha derecha /></a>
        <a className="panel-cerrar" href="#">Ver todo el sistema</a>
      </div>
      <h2 id="panel-titulo" ref={titulo} tabIndex={-1}>{planeta?.nombre ?? DAVID.titulo}</h2>
      {nota && <p className="panel-nota">{nota}</p>}
      {planeta ? <Proyecto p={planeta} activo={abierto} video={video} alVideo={alVideo} /> : <SobreDavid />}
    </section>
  );
}

function Proyecto({ p, activo, video, alVideo }: { p: Planeta; activo: boolean; video: number; alVideo: (i: number) => void }) {
  return (
    <>
      <p className="panel-resumen">{p.resumen}</p>
      <Previa p={p} activo={activo} video={video} alVideo={alVideo} />
      {p.enlace && p.id !== "jupiter" && <Enlace {...p.enlace} />}
      <Bitacora p={p} />
    </>
  );
}

/** Lo que se ve de cada proyecto: su imagen, su clip o la colección de videos. La usan el panel y la lista. */
export function Previa({ p, activo, video, alVideo }: { p: Planeta; activo: boolean; video: number; alVideo: (i: number) => void }) {
  if (p.id === "jupiter") return <Videos activo={activo} video={video} alVideo={alVideo} />;
  if (p.clips) return activo ? <Clips clips={p.clips} /> : null;
  return p.imagen ? <img className="panel-imagen" src={p.imagen.src} alt={p.imagen.alt} loading="lazy" /> : null;
}

/** Clips cortos con su título. Solo uno suena a la vez. */
function Clips({ clips }: { clips: NonNullable<Planeta["clips"]> }) {
  const [suena, setSuena] = useState<string | null>(null);
  return clips.map((c) => <Clip key={c.src} {...c} suena={suena === c.src} alSonar={(si) => setSuena(si ? c.src : null)} />);
}

/** Corre solo y sin sonido mientras está a la vista; el visitante decide si lo escucha. */
function Clip({ titulo, detalle, src, poster, alt, suena, alSonar }: NonNullable<Planeta["clips"]>[number] & { suena: boolean; alSonar: (si: boolean) => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (quieto) return;
    const v = ref.current!;
    const ojo = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.25 });
    ojo.observe(v);
    return () => ojo.disconnect();
  }, [quieto]);
  useEffect(() => { if (!quieto) ref.current!.muted = !suena; }, [suena, quieto]);
  const sonar = () => {
    const v = ref.current!;
    // El sonido se activa dentro del clic: Safari no lo permite de otra forma.
    v.muted = suena;
    if (!suena) { v.currentTime = 0; void v.play(); }
    alSonar(!suena);
  };
  return (
    <div className="corto">
      <h3>{titulo}</h3>
      <p>{detalle}</p>
      <video ref={ref} className="panel-imagen" src={src} poster={poster} width="1600" height="900" aria-label={alt} controls={quieto} preload="none" muted loop playsInline />
      {!quieto && <button type="button" onClick={sonar} aria-label={`${suena ? "Quitar el sonido" : "Escuchar los aplausos"} de ${titulo}`}>{suena ? "Quitar el sonido" : "Escuchar los aplausos"}</button>}
    </div>
  );
}

export function Enlace({ href, texto }: { href: string; texto: string }) {
  const fuera = !href.startsWith("#");
  return <a className="boton" href={href} {...(fuera && { target: "_blank", rel: "noreferrer" })}>{texto}</a>;
}

export function Bitacora({ p }: { p: Planeta }) {
  if (!p.bitacora.length) return null;
  return (
    <dl className="bitacora">
      {p.bitacora.map((b) => (
        <div key={b.titulo}><dt>{b.titulo}</dt><dd>{b.texto}</dd></div>
      ))}
    </dl>
  );
}

const minutos = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function Videos({ activo, video, alVideo }: { activo: boolean; video: number; alVideo: (i: number) => void }) {
  const v = VIDEOS[video];
  const filas = useRef<(HTMLButtonElement | null)[]>([]);
  const visor = useRef<HTMLDivElement>(null);
  const previo = useRef(video);
  const [poster, setPoster] = useState(v.slug);

  useEffect(() => {
    setPoster(VIDEOS[video].slug);
    if (previo.current === video) return;
    previo.current = video;
    visor.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [video]);

  return (
    <div className="videos">
      <div className="visor" ref={visor}>
        {v.video && activo
          ? <video key={v.slug} src={v.video} poster={`/media/lunas/${v.slug}.webp`} controls playsInline preload="none" />
          : <img src={`/media/lunas/${poster}.webp`} alt="" />}
        <div>
          <h3>{v.titulo}</h3>
          <p>{v.tema}, {minutos(v.segundos)}</p>
          {v.reel ? <Enlace href={`${INSTAGRAM}reel/${v.reel}/`} texto="Ver en Instagram" /> : <Enlace href={INSTAGRAM} texto="Ver mi Instagram" />}
        </div>
      </div>
      <ul>
        {VIDEOS.map((x, i) => (
          <li key={x.slug}>
            <button ref={(el) => { filas.current[i] = el; }} type="button" aria-pressed={i === video} onClick={() => alVideo(i)}>
              <img src={`/media/lunas/${x.slug}.webp`} alt="" loading="lazy" />
              <span>{x.titulo}</span>
              <small>{x.video ? "Ver" : minutos(x.segundos)}</small>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** `alIr` lo usa la lista, que baja hasta el proyecto en vez de viajar en 3D. */
export function SobreDavid({ alIr }: { alIr?: (id: Planeta["id"]) => void }) {
  return (
    <>
      <div className="quien">
        <img className="retrato" src={DAVID.foto} alt="" width="112" height="112" />
        <p><strong>{DAVID.nombre}</strong>{DAVID.especialidad}</p>
      </div>
      <p className="frase">{DAVID.frase}</p>
      <p className="panel-resumen">{DAVID.presentacion}</p>
      {DAVID.facetas.map((f) => (
        <div className="faceta" key={f.titulo}>
          <h3>{f.titulo}</h3>
          <p className="panel-resumen">
            {f.texto.map((x) => typeof x === "string" ? x : (
              <a key={x.a} href={`#${x.a}`} onClick={alIr && ((e) => { e.preventDefault(); alIr(x.a); })}>{x.texto}</a>
            ))}
          </p>
        </div>
      ))}
      <a className="boton" href="#cv">CV</a>
      <ul className="contacto">
        {DAVID.contacto.map((c) => (
          <li key={c.texto}><a href={c.href} {...(c.href.startsWith("http") && { target: "_blank", rel: "noreferrer" })}>{c.texto}</a></li>
        ))}
      </ul>
      <section className="trayectoria">
        <h3>Trayectoria</h3>
        <ol>
          {DAVID.trayectoria.map((t) => (
            <li key={t.puesto}>
              <p><strong>{t.puesto}</strong><span>{t.fecha}</span></p>
              <p>{t.lugar}</p>
              <p>{t.texto}</p>
              {t.detalles && <dl>{t.detalles.map((d) => <div key={d.titulo}><dt>{d.titulo}</dt><dd>{d.texto}</dd></div>)}</dl>}
            </li>
          ))}
        </ol>
      </section>
      <section className="trayectoria">
        <h3>Estudios</h3>
        <ol>
          {DAVID.estudios.map((e) => (
            <li key={e.titulo}>
              <p><strong>{e.titulo}</strong><span>{e.fecha}</span></p>
              <p>{e.lugar}</p>
            </li>
          ))}
        </ol>
        {DAVID.certificados.map((c) => (
          <a className="certificado" key={c.imagen} href={c.imagen} target="_blank" rel="noreferrer">
            <img className="panel-imagen" src={c.imagen} alt={`${c.alt}. Ver en grande`} width="1600" height="1132" loading="lazy" />
          </a>
        ))}
      </section>
      <section className="trayectoria">
        <h3>Herramientas y lenguajes</h3>
        <div className="herramientas">
          {DAVID.herramientas.map((g) => (
            <div key={g.grupo}>
              <h4>{g.grupo}</h4>
              <ul>
                {g.items.map((h) => (
                  <li key={h.nombre}><img src={`/iconos/${h.icono}`} alt="" width="40" height="40" loading="lazy" />{h.nombre}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function Flecha({ derecha = false }: { derecha?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" style={derecha ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
