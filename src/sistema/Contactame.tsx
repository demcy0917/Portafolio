import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DAVID } from "./datos";

const linea = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const ICONOS: Record<string, React.ReactNode> = {
  WhatsApp: <g {...linea}><path d="M3 21l1.5-5A9 9 0 1 1 8 19.6z" /><path d="M9 8.2c-.7 3.4 3.2 7.4 6.8 6.8l.5-1.7-2-1.1-1 .9a5 5 0 0 1-2.3-2.3l.9-1-1.1-2z" /></g>,
  Correo: <path {...linea} d="M2.5 5h19v14h-19zM3 5.5l9 7.5 9-7.5" />,
  Teléfono: <path {...linea} d="M7.6 2.9 3.6 4C3.1 12.7 11.3 20.9 20 20.4l1.1-4-4.8-2.5-2.2 2.1a13.5 13.5 0 0 1-6-6l2.1-2.2z" />,
  LinkedIn: <><path {...linea} d="M5 2.5h14A2.5 2.5 0 0 1 21.5 5v14a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 19V5A2.5 2.5 0 0 1 5 2.5z" /><path {...linea} d="M7.3 11v6M11.3 17v-6M11.3 13.7c0-3.5 5.4-3.7 5.4 0V17" /><circle cx="7.3" cy="7.5" r="1.3" fill="currentColor" /></>,
  GitHub: <path fill="currentColor" d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />,
  Instagram: <><rect {...linea} x="2.5" y="2.5" width="19" height="19" rx="5.5" /><circle {...linea} cx="12" cy="12" r="4.3" /><circle cx="17.4" cy="6.6" r="1.3" fill="currentColor" /></>,
};

/** El botón "Contáctame" y la ventana con todos los medios de contacto. */
export function Contactame({ className }: { className: string }) {
  const ventana = useRef<HTMLDialogElement>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const copiar = (texto: string, valor: string) =>
    navigator.clipboard.writeText(valor).then(() => { setCopiado(texto); setTimeout(() => setCopiado(null), 2000); }, () => {});

  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={() => ventana.current!.showModal()}>Contáctame</button>
      {/* Va en el body para no heredar los estilos de la barra. Un clic en el fondo llega con la ventana misma como destino. */}
      {createPortal(<dialog ref={ventana} className="contactame" aria-labelledby="contactame-titulo" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div>
          <header>
            <h2 id="contactame-titulo">Contáctame</h2>
            <button type="button" onClick={() => ventana.current!.close()}>Cerrar</button>
          </header>
          <ul>
            {DAVID.contacto.map((c) => (
              <li key={c.texto}>
                <a href={c.href} {...(c.href.startsWith("http") && { target: "_blank", rel: "noreferrer" })}>
                  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">{ICONOS[c.texto]}</svg>
                  <span><strong>{c.accion}</strong>{c.valor}</span>
                </a>
                {c.copiar && <button type="button" onClick={() => copiar(c.texto, c.valor)} aria-label={`Copiar ${c.valor}`}>{copiado === c.texto ? "Copiado" : "Copiar"}</button>}
              </li>
            ))}
          </ul>
          <p className="oculto" role="status">{copiado && `${copiado} copiado`}</p>
        </div>
      </dialog>, document.body)}
    </>
  );
}
