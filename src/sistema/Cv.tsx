import { useEffect } from "react";
import hoja from "./cv.json";
import { DAVID } from "./datos";

/**
 * El CV a la vista, con su descarga arriba. Las hojas son imágenes del PDF: los
 * celulares no muestran un PDF incrustado. Hoja y enlaces salen de `npm run cv`.
 */
export function Cv() {
  useEffect(() => {
    window.scrollTo(0, 0);
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") location.hash = ""; };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  return (
    <main className="cv">
      <header>
        <a href="#">Volver al sistema solar</a>
        <h1>CV</h1>
        <a className="boton" href={DAVID.cv.href} download={DAVID.cv.archivo}>Descargar CV</a>
      </header>
      <p className="cv-pista">Toca la hoja para verla en grande.</p>
      <div className="cv-hoja">
        <a href={DAVID.cv.href} target="_blank" rel="noreferrer">
          <img src={DAVID.cv.hoja} alt={`CV de ${DAVID.nombre}, ${DAVID.titulo} y ${DAVID.especialidad}: experiencia, proyectos, formación y habilidades técnicas. Abrir el PDF`} width={hoja.ancho} height={hoja.alto} />
        </a>
        {hoja.enlaces.map((e) => (
          <a key={e.href} href={e.href} target="_blank" rel="noreferrer" aria-label={e.texto} style={{ left: `${e.x}%`, top: `${e.y}%`, width: `${e.w}%`, height: `${e.h}%` }} />
        ))}
      </div>
      {DAVID.certificados.map((c) => (
        <div className="cv-hoja" key={c.imagen}>
          <img src={c.imagen} alt={c.alt} width="1600" height="1132" loading="lazy" />
        </div>
      ))}
    </main>
  );
}
