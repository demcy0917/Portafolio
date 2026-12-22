import { useEffect, useState } from "react";

/**
 * Detección de capacidades del dispositivo.
 *
 * La escena 3D es lo más caro del sitio, así que antes de montarla hay que
 * saber si el navegador puede con ella y con cuánta calidad.
 */

export type Calidad = "alta" | "baja" | "ninguna";

let cacheWebGL: boolean | null = null;
let porSoftware = false;

/** ¿El navegador puede crear un contexto WebGL2 o WebGL? */
export function soportaWebGL(): boolean {
  if (cacheWebGL !== null) return cacheWebGL;
  try {
    const canvas = document.createElement("canvas");
    const ctx =
      canvas.getContext("webgl2") ??
      canvas.getContext("webgl") ??
      canvas.getContext("experimental-webgl");
    cacheWebGL = Boolean(ctx);
    const gl = ctx as WebGLRenderingContext | null, info = gl?.getExtension("WEBGL_debug_renderer_info");
    porSoftware = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ""));
    // Liberar el contexto de prueba: los navegadores limitan cuántos hay vivos.
    const perder = (ctx as WebGLRenderingContext | null)?.getExtension("WEBGL_lose_context");
    perder?.loseContext();
  } catch {
    cacheWebGL = false;
  }
  return cacheWebGL;
}

/** ¿El 3D lo está dibujando el procesador, sin tarjeta gráfica? */
export const sinTarjeta = () => soportaWebGL() && porSoftware;

export function calcularCalidad(): Calidad {
  if (typeof window === "undefined") return "ninguna";
  if (!soportaWebGL()) return "ninguna";

  const finoGrueso = window.matchMedia("(pointer: coarse)").matches;
  const angosto = window.innerWidth < 900;
  const nucleos = navigator.hardwareConcurrency ?? 4;
  const memoria = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;

  // Móviles y equipos flojos: se dibuja igual, pero sin bloom ni antialias
  // y con dpr 1. Prefiero la escena degradada antes que una imagen muerta.
  if (porSoftware || (finoGrueso && angosto) || nucleos <= 4 || memoria <= 4) return "baja";
  return "alta";
}

/** ¿El sistema pide reducir el movimiento? */
export function usePrefiereQuieto(): boolean {
  const [quieto, setQuieto] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const alCambiar = () => setQuieto(mq.matches);
    alCambiar();
    mq.addEventListener("change", alCambiar);
    return () => mq.removeEventListener("change", alCambiar);
  }, []);

  return quieto;
}
