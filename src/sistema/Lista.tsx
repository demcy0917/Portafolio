import { useState } from "react";
import { Contactame } from "./Contactame";
import { DAVID, PLANETAS } from "./datos";
import { Bitacora, Enlace, Previa, SobreDavid, colores } from "./Panel";

/** Todo el contenido sin 3D: para quien tiene prisa o un equipo sin WebGL. */
export function Lista({ sin3d = false }: { sin3d?: boolean }) {
  const [video, setVideo] = useState(0);
  return (
    <main className="lista">
      <header>
        <h1>Portafolio de {DAVID.nombre}</h1>
        {sin3d ? <p>Tu navegador no pudo abrir el sistema solar en 3D. Aquí está todo el contenido.</p> : <a className="lista-volver" href="#">Volver al sistema solar</a>}
        <div><Contactame className="boton" /></div>
      </header>
      <section className="lista-david" style={colores({ papel: "#ffe7b3", tinta: "#3b1a02", acento: "#a83c08" })}>
        <h2>{DAVID.titulo}</h2>
        <SobreDavid alIr={(id) => document.getElementById(`lista-${id}`)?.scrollIntoView()} />
      </section>
      <h2>Proyectos</h2>
      <ol>
        {PLANETAS.map((p) => {
          const foto = `/media/planetas/${p.id}.webp`, tiene = p.imagen || p.clips || p.id === "jupiter";
          return (
            <li key={p.id} id={`lista-${p.id}`} style={colores(p)}>
              <div className="lista-titulo">
                {tiene && <img src={foto} alt="" width="88" height="88" loading="lazy" />}
                <h3>{p.nombre}</h3>
              </div>
              <div className="lista-previa">
                {/* Sin captura propia, el proyecto se presenta con su planeta. */}
                {tiene ? <Previa p={p} activo video={video} alVideo={setVideo} /> : <img className="panel-imagen" src={foto} alt={`${p.planeta} en el sistema solar`} loading="lazy" />}
              </div>
              <div className="lista-texto">
                <p>{p.resumen}</p>
                {p.enlace && p.id !== "jupiter" && <Enlace {...p.enlace} />}
                <Bitacora p={p} />
              </div>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
