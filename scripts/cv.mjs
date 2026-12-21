/** Convierte cv/cv.html en el PDF que se descarga del sitio. Uso: npm run cv */
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage();
await p.goto(new URL("../cv/cv.html", import.meta.url).href, { waitUntil: "load" });
// Cada columna debe caber completa en la hoja, con un margen abajo.
const libre = await p.evaluate(() => {
  const hoja = document.querySelector(".hoja").getBoundingClientRect().bottom;
  return [".lado", ".cuerpo"].map((c) => Math.round(hoja - document.querySelector(c).lastElementChild.getBoundingClientRect().bottom));
});
const falta = 26 - Math.min(...libre);
if (falta > 0) throw new Error(`El texto no cabe en una hoja: sobran ${falta} px en la columna ${libre[0] < libre[1] ? "izquierda" : "derecha"}. Acorta algo en cv/cv.html.`);
await p.pdf({ path: "public/cv.pdf", preferCSSPageSize: true, printBackground: true, tagged: true });
await b.close();
console.log(`public/cv.pdf listo. Espacio libre abajo: ${libre[0]} px a la izquierda y ${libre[1]} px a la derecha.`);
