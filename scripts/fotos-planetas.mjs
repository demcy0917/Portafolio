/**
 * Fotografía cada planeta de la escena para la vista de lista
 * (public/media/planetas). Úsalo cuando cambie el aspecto de los planetas.
 *
 *   npm run dev -- --port 5175      (en otra terminal)
 *   npm run fotos -- http://localhost:5175 [ids]
 */
import { execFileSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [url = "http://localhost:5173", ids = "mercurio,venus,tierra,marte,jupiter,saturno,urano,neptuno"] = process.argv.slice(2);
// Urano y Neptuno no tienen captura propia: su planeta es la imagen grande del proyecto.
const GRANDES = new Set(["urano", "neptuno"]);
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"] });

async function foto(id) {
  const [w, h] = GRANDES.has(id) ? [1000, 600] : [528, 528];
  const p = await b.newPage({ viewport: { width: Math.max(w, 960), height: h }, deviceScaleFactor: 2 });
  await p.goto(`${url}/#${id}`); await p.waitForFunction(() => window.mundo, null, { timeout: 20000 });
  await p.addStyleTag({ content: "body *:not(:has(canvas)):not(canvas){visibility:hidden!important}" });
  // Sin panel: el planeta queda al centro y llena el cuadro.
  await p.evaluate(() => { const m = window.mundo; m.encuadrar({ derecha: 0, abajo: 0, arriba: 0 }); m.encuadrar = () => {}; });
  await p.waitForTimeout(7000);
  const png = join(tmpdir(), `planeta-${id}-${process.pid}.png`), ancho = Math.max(w, 960);
  writeFileSync(png, await p.screenshot({ clip: { x: (ancho - w) / 2, y: 0, width: w, height: h } }));
  execFileSync("cwebp", ["-quiet", "-m", "6", "-q", "82", "-resize", String(GRANDES.has(id) ? 1000 : 264), "0", png, "-o", new URL(`../public/media/planetas/${id}.webp`, import.meta.url).pathname]);
  rmSync(png); await p.close(); console.log(id);
}
const lista = ids.split(",");
for (let i = 0; i < lista.length; i += 4) await Promise.all(lista.slice(i, i + 4).map(foto));
await b.close();
