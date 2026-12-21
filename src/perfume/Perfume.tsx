import { useEffect } from "react";
import { Recorrido } from "./Recorrido";

/** La historia del perfume, como página propia dentro del sitio. */
export default function Perfume() {
  useEffect(() => {
    window.scrollTo(0, 0);
    // Estas letras solo se descargan si alguien entra aquí.
    const id = "letras-perfume";
    if (!document.getElementById(id)) {
      const l = document.createElement("link");
      l.id = id;
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Poppins:wght@400;500;600&display=swap";
      document.head.append(l);
    }
  }, []);

  return (
    <main className="perfume">
      <h1 className="solo-lector">La historia de un perfume</h1>
      <a className="perfume-volver" href="#venus">Volver a Venus</a>
      <Recorrido />
    </main>
  );
}
