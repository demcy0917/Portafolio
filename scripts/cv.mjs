/**
 * Convierte cv/cv.html en el PDF que se descarga del sitio y en la hoja que se ve en #cv
 * (imagen y posición de sus enlaces). Uso: npm run cv
 */
import { execFileSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 2.25 });
await p.goto(new URL("../cv/cv.html", import.meta.url).href, { waitUntil: "load" });
// Cada columna debe caber completa en la hoja, con un margen abajo.
const libre = await p.evaluate(() => {
  const hoja = document.querySelector(".hoja").getBoundingClientRect().bottom;
  return [".lado", ".cuerpo"].map((c) => Math.round(hoja - document.querySelector(c).lastElementChild.getBoundingClientRect().bottom));
});
const falta = 26 - Math.min(...libre);
if (falta > 0) throw new Error(`El texto no cabe en una hoja: sobran ${falta} px en la columna ${libre[0] < libre[1] ? "izquierda" : "derecha"}. Acorta algo en cv/cv.html.`);
await p.pdf({ path: "public/cv.pdf", preferCSSPageSize: true, printBackground: true, tagged: true });

// La misma hoja, como imagen, porque los celulares no muestran un PDF incrustado.
await p.emulateMedia({ media: "print" });
const png = join(tmpdir(), `cv-${process.pid}.png`), aqui = (r) => new URL(`../${r}`, import.meta.url).pathname;
writeFileSync(png, await p.locator(".hoja").screenshot());
execFileSync("cwebp", ["-quiet", "-m", "6", "-q", "88", "-sharp_yuv", png, "-o", aqui("public/media/perfil/cv.webp")]);
rmSync(png);
const hoja = await p.evaluate(() => {
  const h = document.querySelector(".hoja").getBoundingClientRect(), pct = (n, d) => +((100 * n) / d).toFixed(2);
  return {
    ancho: Math.round(h.width), alto: Math.round(h.height),
    enlaces: [...document.querySelectorAll(".hoja a[href]")].map((a) => {
      const r = a.getBoundingClientRect();
      return { href: a.href, texto: a.textContent.trim(), x: pct(r.left - h.left, h.width), y: pct(r.top - h.top, h.height), w: pct(r.width, h.width), h: pct(r.height, h.height) };
    }),
  };
});
writeFileSync(aqui("src/sistema/cv.json"), JSON.stringify(hoja, null, 2) + "\n");
await b.close();
console.log(`public/cv.pdf listo. Espacio libre abajo: ${libre[0]} px a la izquierda y ${libre[1]} px a la derecha.`);
