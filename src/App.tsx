import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { calcularCalidad, usePrefiereQuieto } from "@/lib/device";
import { PLANETAS, type Id } from "@/sistema/datos";
import { Cv } from "@/sistema/Cv";
import { Lista } from "@/sistema/Lista";
import Sistema from "@/sistema/Sistema";

const Perfume = lazy(() => import("@/perfume/Perfume"));
const LUGARES = new Set<string>(["sol", ...PLANETAS.map((p) => p.id)]);

/** Cada lugar tiene su dirección (#jupiter, #sol…), así el botón de atrás funciona. */
function useRuta() {
  const leer = () => decodeURIComponent(window.location.hash.slice(1));
  const [ruta, setRuta] = useState(leer);
  useEffect(() => {
    const cambio = () => setRuta(leer());
    window.addEventListener("hashchange", cambio);
    return () => window.removeEventListener("hashchange", cambio);
  }, []);
  return ruta;
}

export default function App() {
  const ruta = useRuta();
  const quieto = usePrefiereQuieto();
  const [calidad] = useState(calcularCalidad);
  const [fallo, setFallo] = useState(false);
  const alFallar = useCallback(() => setFallo(true), []);

  if (ruta === "perfume") return <Suspense fallback={<div className="perfume" />}><Perfume /></Suspense>;
  if (ruta === "cv") return <Cv />;
  if (ruta === "lista" || calidad === "ninguna" || fallo) return <Lista sin3d={ruta !== "lista"} />;
  return <Sistema destino={LUGARES.has(ruta) ? (ruta as Id) : null} bajo={calidad === "baja"} quieto={quieto} alFallar={alFallar} />;
}
