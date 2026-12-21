/** Convierte cv/cv.html en el PDF que se descarga del sitio. Uso: npm run cv */
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage();
await p.goto(new URL("../cv/cv.html", import.meta.url).href, { waitUntil: "networkidle" });
await p.evaluate(() => document.fonts.ready);
const sobra = await p.evaluate(() => {
  const hoja = document.querySelector(".hoja"), fin = hoja.lastElementChild.getBoundingClientRect().bottom;
  return { libre: Math.round(hoja.getBoundingClientRect().bottom - fin), letra: document.fonts.check('16px "Bricolage Grotesque"') };
});
if (sobra.libre < 30) throw new Error(`El texto no cabe en una hoja: sobran ${30 - sobra.libre} px. Acorta algo en cv/cv.html.`);
if (!sobra.letra) throw new Error("No cargó la letra; revisa la conexión a internet.");
await p.pdf({ path: "public/cv.pdf", preferCSSPageSize: true, printBackground: true, tagged: true });
await b.close();
console.log(`public/cv.pdf listo. Espacio libre al final de la hoja: ${sobra.libre} px.`);
