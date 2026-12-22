import * as THREE from "three";
import { mulberry } from "./cielo";
import { VIDEOS, type Planeta } from "./datos";
import {
  AIRE_FRAG, ANILLO_FRAG, ANILLO_VERT, AROMA_FRAG, AROMA_VERT, CORONA_FRAG, HOLO_FRAG, LATIGO_FRAG,
  ORBITA_FRAG, ORBITA_VERT, PLANETA_FRAG, PLANETA_VERT, SOL_FRAG, UV_VERT,
} from "./shaders";

export type PlanetaId = Planeta["id"];
const TAU = Math.PI * 2;

type Cfg = {
  radio: number; orbita: number; vel: number; inicio: number; incl: number; giro: number;
  /** Color del aire, cuánto se nota, hasta dónde llega (en radios) y de qué color es el atardecer. */
  aire: number; aireF: number; halo: number; ocaso: number; suave: number; fuerza?: number; tipo: "ROCA" | "GAS" | "TIERRA";
  /** Longitud del rasgo que se gira hacia la cámara al llegar. */
  rasgo: number;
  /** Cuánto espacio pide en pantalla (en radios) y desde qué ángulo se mira. */
  marco: number; angulo: number; alto: number;
  /** A cuántos radios da vueltas la nave. */
  parqueo: number;
};

// Tamaños y distancias están comprimidos: a escala real los planetas no se verían.
export const CFG: Record<PlanetaId, Cfg> = {
  mercurio: { radio: 0.85, orbita: 10.2, vel: 0.07, inicio: 2.5, incl: 0.03, giro: 0.03, aire: 0x9a8f84, aireF: 0, halo: 1, ocaso: 0xffffff, suave: 0.01, fuerza: 5.5, tipo: "ROCA", rasgo: -20, marco: 1.75, angulo: 1.05, alto: 0.22, parqueo: 1.9 },
  venus: { radio: 1.35, orbita: 13.8, vel: 0.052, inicio: 5.35, incl: 0.05, giro: -0.02, aire: 0xffe6b0, aireF: 0.55, halo: 1.045, ocaso: 0xffb070, suave: 0.14, tipo: "GAS", rasgo: 0, marco: 1.75, angulo: 1.35, alto: 0.2, parqueo: 1.8 },
  tierra: { radio: 1.45, orbita: 18, vel: 0.041, inicio: 0.2, incl: 0.41, giro: 0.06, aire: 0x58a6ff, aireF: 0.9, halo: 1.05, ocaso: 0xff8a4a, suave: 0.05, fuerza: 2.4, tipo: "TIERRA", rasgo: -86, marco: 1.6, angulo: 0.95, alto: 0.5, parqueo: 1.5 },
  marte: { radio: 1.12, orbita: 22, vel: 0.033, inicio: 3.75, incl: 0.44, giro: 0.055, aire: 0xe9b48c, aireF: 0.42, halo: 1.028, ocaso: 0xb7a9a0, suave: 0.03, fuerza: 7.5, tipo: "ROCA", rasgo: -52, marco: 1.65, angulo: 1.1, alto: 0.2, parqueo: 1.75 },
  jupiter: { radio: 3, orbita: 30, vel: 0.018, inicio: 5.75, incl: 0.05, giro: 0.05, aire: 0xffe2c0, aireF: 0.2, halo: 1.012, ocaso: 0xffb888, suave: 0.06, tipo: "GAS", rasgo: -62, marco: 2.62, angulo: 1, alto: 0.2, parqueo: 1.32 },
  saturno: { radio: 2.45, orbita: 38.5, vel: 0.0125, inicio: 0.86, incl: 0.46, giro: 0.05, aire: 0xffeec4, aireF: 0.2, halo: 1.012, ocaso: 0xffc890, suave: 0.07, tipo: "GAS", rasgo: 0, marco: 2.35, angulo: 0.95, alto: 0.3, parqueo: 1.17 },
  urano: { radio: 1.75, orbita: 45.5, vel: 0.009, inicio: 4.55, incl: 1.5, giro: 0.04, aire: 0xc8f6f8, aireF: 0.5, halo: 1.03, ocaso: 0x9fd8e8, suave: 0.12, tipo: "GAS", rasgo: 0, marco: 1.95, angulo: 0.9, alto: 0.2, parqueo: 2.05 },
  neptuno: { radio: 1.7, orbita: 52, vel: 0.007, inicio: 2.15, incl: 0.49, giro: 0.045, aire: 0x6ea6ff, aireF: 0.65, halo: 1.035, ocaso: 0x8a9cff, suave: 0.1, tipo: "GAS", rasgo: -72, marco: 1.75, angulo: 0.95, alto: 0.2, parqueo: 1.45 },
};

export type Texturas = Record<string, THREE.Texture>;

/** Las que guardan datos y no color. */
const DATOS = new Set(["sol", "nubes", "mercurio-relieve", "tierra-relieve", "marte-relieve", "luna-relieve"]);
const preparar = (t: THREE.Texture, n: string, aniso: number) => {
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = DATOS.has(n) ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  return t;
};

/** Lo que se necesita para empezar: mapas de 1024 px, suficientes para la vista general. */
export function cargarTexturas(maxAniso: number, bajo: boolean, alAvanzar: (p: number) => void): Promise<Texturas> {
  const nombres = ["sol", "mercurio", "mercurio-relieve", "venus", "tierra", "tierra-relieve", "nubes", "luces", "luna", "luna-relieve", "marte", "marte-relieve", "jupiter", "lunas", "saturno", "urano", "neptuno", "galaxia", "galaxias"];
  const cargador = new THREE.TextureLoader();
  let listas = 0;
  return Promise.all(
    nombres.map(async (n) => {
      const t = preparar(await cargador.loadAsync(`/planetas/${n === "galaxia" ? (bajo ? "2048/" : "4096/") : ""}${n}.webp`), n, maxAniso);
      alAvanzar(++listas / nombres.length);
      return [n, t] as const;
    }),
  ).then(Object.fromEntries);
}

/** Mapas de cerca: qué uniforme los usa y hasta qué tamaño existen. */
const CERCA: Partial<Record<PlanetaId | "sol", [uniforme: string, nombre: string, maximo: 2048 | 4096][]>> = {
  sol: [["uMapa", "sol", 2048]],
  mercurio: [["uMapa", "mercurio", 4096], ["uRelieve", "mercurio-relieve", 4096]],
  venus: [["uMapa", "venus", 2048]],
  tierra: [["uMapa", "tierra", 4096], ["uRelieve", "tierra-relieve", 4096], ["uNubes", "nubes", 4096], ["uLuces", "luces", 2048]],
  marte: [["uMapa", "marte", 4096], ["uRelieve", "marte-relieve", 4096]],
  jupiter: [["uMapa", "jupiter", 4096]],
  saturno: [["uMapa", "saturno", 2048]],
  neptuno: [["uMapa", "neptuno", 2048]],
};

/**
 * Al visitar un planeta se piden sus mapas finos y al irse se sueltan, para no
 * llenar la memoria de la tarjeta gráfica. Mientras llegan se ve el mapa base.
 */
export class Detalle {
  private base: Record<string, THREE.Texture> = {};
  private finas: THREE.Texture[] = [];
  private vuelta = 0;
  constructor(private id: PlanetaId | "sol", private mat: THREE.ShaderMaterial) {}

  async pedir(tope: number, aniso: number, render: THREE.WebGLRenderer) {
    const v = ++this.vuelta;
    for (const [u, nombre, maximo] of CERCA[this.id] ?? []) {
      if (this.base[u]) continue;
      const ancho = Math.min(tope, maximo);
      try {
        const cargador = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" });
        const t = preparar(new THREE.Texture(await cargador.loadAsync(`/planetas/${ancho}/${nombre}.webp`) as unknown as HTMLImageElement), nombre, aniso);
        t.flipY = false; t.needsUpdate = true;
        if (v !== this.vuelta) { t.dispose(); return; }
        render.initTexture(t);
        this.finas.push(t); this.base[u] = this.mat.uniforms[u].value; this.mat.uniforms[u].value = t;
        if (u === "uRelieve") this.mat.uniforms.uPunto.value = 1 / ancho;
      } catch { /* Sin red se queda el mapa base, que también sirve. */ }
    }
  }
  soltar() {
    this.vuelta++;
    for (const u in this.base) this.mat.uniforms[u].value = this.base[u];
    if (this.base.uRelieve) this.mat.uniforms.uPunto.value = 1 / 1024;
    this.base = {};
    for (const t of this.finas) { t.dispose(); (t.image as unknown as ImageBitmap).close?.(); }
    this.finas = [];
  }
}

/** Dirección local de una latitud y longitud, igual que en las imágenes horneadas. */
export function enSuperficie(lat: number, lon: number, r: number): THREE.Vector3 {
  const f = ((lon + 180) / 360) * TAU, t = ((90 - lat) / 180) * Math.PI;
  return new THREE.Vector3(-Math.cos(f) * Math.sin(t), Math.cos(t), Math.sin(f) * Math.sin(t)).multiplyScalar(r);
}

let brillo: THREE.Texture | null = null;
export function texturaBrillo(): THREE.Texture {
  if (brillo) return brillo;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!, d = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  d.addColorStop(0, "rgba(255,255,255,1)"); d.addColorStop(0.18, "rgba(255,255,255,.62)"); d.addColorStop(0.5, "rgba(255,255,255,.13)"); d.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = d; g.fillRect(0, 0, 128, 128);
  return (brillo = new THREE.CanvasTexture(c));
}
export const destello = (color: number, tam: number, alfa = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaBrillo(), color, transparent: true, opacity: alfa, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(tam);
  return s;
};

/** Franjas de un anillo, de adentro hacia afuera, como textura de una fila. */
function texturaAnillo(ancho: number, color: (x: number) => [number, number, number, number]) {
  const d = new Uint8Array(ancho * 4);
  for (let i = 0; i < ancho; i++) color(i / (ancho - 1)).forEach((v, k) => (d[i * 4 + k] = Math.max(0, Math.min(255, v * 255))));
  const t = new THREE.DataTexture(d, ancho, 1); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
const ondas = (x: number, s: number) => { let v = 0, a = 0.5, f = 9; for (let i = 0; i < 6; i++) { v += a * Math.sin(x * f + s * (i + 1) * 1.7 + Math.sin(x * f * 0.37 + s) * 2); f *= 2.13; a *= 0.66; } return v; };

/** Radios reales de los anillos, en radios de Saturno. */
const SATURNO_ANILLOS = [1.235, 2.34] as const;
function anilloSaturno() {
  const azar = mulberry(5), fino = Float32Array.from({ length: 2048 }, () => azar() - 0.5), [a0, a1] = SATURNO_ANILLOS;
  const borde = (r: number, a: number, b: number, s = 0.004) => THREE.MathUtils.smoothstep(r, a - s, a + s) * (1 - THREE.MathUtils.smoothstep(r, b - s, b + s));
  return texturaAnillo(2048, (x) => {
    const r = a0 + x * (a1 - a0), n = ondas(x, 3.1), f = fino[(x * 2047) | 0], g = ondas(x * 3.7, 8.2);
    const C = borde(r, 1.239, 1.526), B = borde(r, 1.526, 1.95), cas = borde(r, 1.95, 2.027), A = borde(r, 2.027, 2.269), F = Math.exp(-(((r - 2.326) / 0.0035) ** 2));
    let a = C * (0.1 + (r - 1.239) * 0.42 + Math.max(0, g) * 0.16 + f * 0.05) + B * (0.8 + (r - 1.526) * 0.36 + n * 0.14 + f * 0.13) + cas * (0.07 + Math.max(0, n) * 0.08) + A * (0.62 + n * 0.09 + f * 0.09) + F * 0.42;
    // Encke y Keeler: los huecos que barren dos lunas chicas.
    a *= 1 - 0.97 * borde(r, 2.2115, 2.2165, 0.0008); a *= 1 - 0.9 * borde(r, 2.2612, 2.2626, 0.0005);
    const l = C * 0.44 + B * (0.8 + n * 0.12 + f * 0.1) + cas * 0.42 + A * (0.67 + n * 0.06 + f * 0.06) + F * 0.7, k = B * 0.05 + C * 0.02;
    return [l * 0.99, l * (0.9 - k), l * (0.76 - k * 1.6), a];
  });
}
/** Urano: trece hilos oscuros y muy finos; el de afuera es el único que resalta. */
const URANO_ANILLOS = [1.62, 2.02] as const;
function anilloUrano() {
  const hilos: [number, number, number][] = [[1.637, 0.0016, 0.3], [1.652, 0.0016, 0.3], [1.666, 0.0016, 0.3], [1.75, 0.0022, 0.42], [1.786, 0.0022, 0.42], [1.834, 0.0016, 0.3], [1.863, 0.0018, 0.34], [1.9, 0.0018, 0.36], [2.0, 0.0046, 0.85]];
  return texturaAnillo(2048, (x) => { const r = URANO_ANILLOS[0] + x * (URANO_ANILLOS[1] - URANO_ANILLOS[0]); let a = 0.012; for (const [c, w, f] of hilos) a += f * Math.exp(-(((r - c) / w) ** 2)); return [0.66, 0.7, 0.72, a]; });
}

export class Astro {
  readonly cfg: Cfg;
  /** Centro del planeta en su órbita. */
  readonly raiz = new THREE.Group();
  readonly eje = new THREE.Group();
  readonly giro = new THREE.Group();
  readonly mat: THREE.ShaderMaterial;
  readonly orbita: THREE.LineLoop<THREE.BufferGeometry, THREE.ShaderMaterial>;
  ang: number;
  /** Distancia real al sol; en pantallas verticales las órbitas se juntan. */
  distancia: number;
  private anillo: { planeta: THREE.Vector2; radios: [number, number]; sombra: THREE.IUniform } | null = null;
  /** 0 = lejos, 1 = la cámara está aquí. Enciende los detalles propios del proyecto. */
  foco = 0;
  pantallas: Pantallas | null = null;
  readonly detalle: Detalle;
  private extras: ((t: number, dt: number, foco: number) => void)[] = [];
  private tiempos: THREE.ShaderMaterial[] = [];

  constructor(readonly id: PlanetaId, tx: Texturas, bajo: boolean) {
    const c = (this.cfg = CFG[id]);
    this.ang = c.inicio;
    this.distancia = c.orbita;
    this.raiz.add(this.eje); this.eje.add(this.giro);
    this.eje.rotation.z = -c.incl;

    const defines: Record<string, string> = {}, u: Record<string, THREE.IUniform> = {
      uMapa: { value: tx[id] }, uAire: { value: new THREE.Color(c.aire) }, uAireF: { value: c.aireF }, uOcaso: { value: new THREE.Color(c.ocaso) }, uSuave: { value: c.suave }, uRelleno: { value: 0.3 }, uTiempo: { value: 0 },
    };
    defines[c.tipo] = "1";
    if (c.fuerza) { defines.RELIEVE = "1"; u.uRelieve = { value: tx[`${id}-relieve`] }; u.uFuerza = { value: c.fuerza }; u.uPunto = { value: 1 / 1024 }; }
    if (id === "tierra") { u.uNubes = { value: tx.nubes }; u.uLuces = { value: tx.luces }; }

    if (id === "jupiter") { defines.LUNAS = "1"; u.uLunas = { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 1e4, 0, 1)) }; }

    if (id === "saturno" || id === "urano") {
      const radios = (id === "saturno" ? SATURNO_ANILLOS : URANO_ANILLOS).map((x) => x * c.radio) as [number, number];
      const tex = id === "saturno" ? anilloSaturno() : anilloUrano();
      const mat = new THREE.ShaderMaterial({
        vertexShader: ANILLO_VERT, fragmentShader: ANILLO_FRAG, transparent: true, side: THREE.DoubleSide, depthWrite: false,
        uniforms: { uAnillo: { value: tex }, uRadios: { value: new THREE.Vector2(...radios) }, uCentro: { value: this.raiz.position }, uPlaneta: { value: c.radio }, uTiempo: { value: 0 }, uMensajes: { value: 0 }, uBrillo: { value: 1 } },
      });
      const malla = new THREE.Mesh(new THREE.RingGeometry(radios[0], radios[1], bajo ? 120 : 256, 1), mat);
      malla.rotation.x = -Math.PI / 2; malla.renderOrder = 2; this.eje.add(malla); this.tiempos.push(mat);
      if (id === "saturno") {
        defines.ANILLO = "1"; u.uAnillo = { value: tex }; u.uRadios = { value: new THREE.Vector2(...radios) }; u.uCentro = { value: this.raiz.position };
        u.uEje = { value: new THREE.Vector3(0, 1, 0).applyEuler(this.eje.rotation) };
        this.anillo = { planeta: u.uRadios.value, radios: [radios[0], radios[1]], sombra: mat.uniforms.uPlaneta };
        this.extras.push((_t, _dt, f) => { mat.uniforms.uMensajes.value = 0.15 + f * 0.7; });
      }
    }
    this.mat = new THREE.ShaderMaterial({ vertexShader: PLANETA_VERT, fragmentShader: PLANETA_FRAG, uniforms: u, defines });
    this.tiempos.push(this.mat); this.detalle = new Detalle(id, this.mat);
    const seg = bajo ? 56 : 128;
    this.giro.add(new THREE.Mesh(new THREE.SphereGeometry(c.radio, seg, seg / 2), this.mat));
    if (c.aireF) this.eje.add(new THREE.Mesh(
      new THREE.SphereGeometry(c.radio * c.halo, seg, seg / 2),
      new THREE.ShaderMaterial({ vertexShader: PLANETA_VERT, fragmentShader: AIRE_FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAire: { value: new THREE.Color(c.aire) }, uOcaso: { value: new THREE.Color(c.ocaso) }, uAireF: { value: Math.min(1, c.aireF * 1.1) }, uHalo: { value: c.halo } } }),
    ));


    const n = 256, pos = new Float32Array(n * 3), an = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pos.set([Math.sin(a) * c.orbita, 0, Math.cos(a) * c.orbita], i * 3); an[i] = a; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("ang", new THREE.BufferAttribute(an, 1));
    this.orbita = new THREE.LineLoop(g, new THREE.ShaderMaterial({ vertexShader: ORBITA_VERT, fragmentShader: ORBITA_FRAG, transparent: true, depthWrite: false, uniforms: { uAng: { value: 0 }, uAlfa: { value: 0.5 }, uColor: { value: new THREE.Color(0xc9d6ee) } } }));

    this.detalles(tx, bajo);
    this.mover(0);
  }

  mover(dAng: number) {
    this.ang += dAng;
    this.raiz.position.set(Math.sin(this.ang) * this.distancia, 0, Math.cos(this.ang) * this.distancia);
    this.orbita.material.uniforms.uAng.value = ((this.ang % TAU) + TAU) % TAU;
  }

  /** 1 = distancias normales; menos que eso junta las órbitas de afuera. */
  acercar(f: number) {
    const base = CFG.mercurio.orbita;
    this.distancia = base + (this.cfg.orbita - base) * f;
    this.orbita.scale.setScalar(this.distancia / this.cfg.orbita);
  }

  escalar(s: number) {
    this.raiz.scale.setScalar(s);
    if (this.anillo) {
      this.anillo.planeta.set(this.anillo.radios[0] * s, this.anillo.radios[1] * s);
      this.anillo.sombra.value = this.cfg.radio * s;
    }
  }

  /** `yawCam`: hacia dónde está la cámara, para mostrarle el lado interesante. */
  actualizar(t: number, dt: number, esDestino: boolean, yawCam: number) {
    this.foco += ((esDestino ? 1 : 0) - this.foco) * Math.min(1, dt * 2.6);
    if (esDestino) {
      const f = ((this.cfg.rasgo + 180) / 360) * TAU, meta = yawCam - Math.atan2(-Math.cos(f), Math.sin(f)) + Math.sin(t * 0.13) * 0.16 - 0.12;
      const d = THREE.MathUtils.euclideanModulo(meta - this.giro.rotation.y + Math.PI, TAU) - Math.PI;
      this.giro.rotation.y += d * Math.min(1, dt * 1.8);
    } else this.giro.rotation.y += this.cfg.giro * dt;
    this.mat.uniforms.uRelleno.value = 0.44 - this.foco * 0.422;
    for (const m of this.tiempos) m.uniforms.uTiempo.value = t;
    for (const e of this.extras) e(t, dt, this.foco);
  }

  /** Lo que hace de cada planeta su proyecto y no una esfera cualquiera. */
  private detalles(tx: Texturas, bajo: boolean) {
    const R = this.cfg.radio;
    /** `casilla`: lugar en la lámina de lunas de Júpiter; sin ella es nuestra Luna. Siempre dan la misma cara al planeta. */
    const luna = (r: number, dist: number, vel: number, fase: number, casilla = -1, incl = 0.06) => {
      const suya = casilla < 0, u: Record<string, THREE.IUniform> = { uMapa: { value: suya ? tx.luna : tx.lunas }, uAire: { value: new THREE.Color(0) }, uOcaso: { value: new THREE.Color(0xffffff) }, uAireF: { value: 0 }, uSuave: { value: 0.01 }, uRelleno: { value: 0.1 }, uTiempo: { value: 0 } }, defines: Record<string, string> = { ROCA: "1" };
      if (suya) { defines.RELIEVE = "1"; u.uRelieve = { value: tx["luna-relieve"] }; u.uFuerza = { value: 3.2 }; u.uPunto = { value: 1 / 1024 }; } else { defines.CASILLA = "1"; u.uCasilla = { value: casilla }; }
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, bajo ? 28 : 56, bajo ? 14 : 28), new THREE.ShaderMaterial({ vertexShader: PLANETA_VERT, fragmentShader: PLANETA_FRAG, uniforms: u, defines }));
      this.eje.add(m); this.extras.push((t) => { const a = t * vel + fase; m.position.set(Math.sin(a) * dist, Math.sin(a) * dist * incl, Math.cos(a) * dist); m.rotation.y = a + Math.PI / 2; });
      return m;
    };

    if (this.id === "mercurio") {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 60; i++) { const k = i / 60, a = k * TAU * 1.45; pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a * 0.69) * 0.5 - 0.1 + k * 0.35, Math.sin(a)).multiplyScalar(R * (1.2 + k * k * 0.55))); }
      const mat = new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: LATIGO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTiempo: { value: 0 }, uAlfa: { value: 0 } } });
      this.eje.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 200, R * 0.009, 6), mat));
      const golpe = destello(0xffc07a, 0.01); golpe.position.copy(pts[60]); this.eje.add(golpe); this.tiempos.push(mat);
      this.extras.push((t, _dt, f) => { mat.uniforms.uAlfa.value = 0.45 + f * 0.55; const c = ((t * 0.42) % 1) * 1.5 - 1; golpe.scale.setScalar(R * 1.5 * Math.exp(-((c - 0.03) ** 2) * 220) * (0.4 + f * 0.6) + 0.001); });
    }

    if (this.id === "venus") {
      const n = bajo ? 240 : 520, d = new Float32Array(n * 4); for (let i = 0; i < d.length; i++) d[i] = Math.random();
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("dato", new THREE.BufferAttribute(d, 4));
      const mat = new THREE.ShaderMaterial({ vertexShader: AROMA_VERT, fragmentShader: AROMA_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTiempo: { value: 0 }, uAlfa: { value: 0 }, uPx: { value: 2 }, uR: { value: R } } });
      const p = new THREE.Points(g, mat); p.frustumCulled = false; this.eje.add(p); this.tiempos.push(mat);
      this.extras.push((_t, _dt, f) => { mat.uniforms.uAlfa.value = 0.22 + f * 0.6; mat.uniforms.uPx.value = window.innerHeight / 480; });
    }

    if (this.id === "tierra") {
      luna(0.17 * R, R * 2.15, 0.09, 2.5, -1, 0.09);
      // Jutiapa, Guatemala: 14.29° N, 89.90° O.
      const base = enSuperficie(14.29, -89.9, R), dir = base.clone().normalize();
      const rayo = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.003, R * 0.003, R * 0.2, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xff9ec4, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      rayo.position.copy(base).addScaledVector(dir, R * 0.1); rayo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const punta = destello(0xff8fbc, 0.1); punta.position.copy(base).addScaledVector(dir, R * 0.2);
      const onda = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffb3d1, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      onda.position.copy(base).multiplyScalar(1.006); onda.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      this.giro.add(rayo, punta, onda);
      this.extras.push((t, _dt, f) => { rayo.material.opacity = f * 0.9; punta.scale.setScalar(R * (0.02 + f * (0.13 + 0.02 * Math.sin(t * 3)))); const k = (t * 0.5) % 1; onda.scale.setScalar(R * 0.17 * k + 0.001); onda.material.opacity = (1 - k) * f * 0.9; });
    }

    if (this.id === "marte") {
      // Una colonia que se arma y se desarma, como las obras de las mascotas.
      const n = 190, mat = new THREE.MeshLambertMaterial({ color: 0xd9c8b6, emissive: 0xffa860, emissiveIntensity: 0.1 }), m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat, n);
      m.frustumCulled = false;
      const ciudad = new THREE.Group(), dir = enSuperficie(13, -66, 1); ciudad.position.copy(dir).multiplyScalar(R * 0.997); ciudad.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); ciudad.scale.setScalar(0.36); ciudad.add(m); this.giro.add(ciudad);
      // Manzanas sobre una cuadrícula con calles: más alta al centro, rala en las orillas.
      const sitios: [number, number][] = [];
      for (let x = -11; x <= 11; x++) for (let z = -11; z <= 11; z++) { const r = Math.hypot(x, z); if (r < 11 && x % 4 !== 0 && z % 4 !== 0 && Math.random() > (r / 11) ** 2 * 0.75) sitios.push([x, z]); }
      sitios.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
      m.count = Math.min(n, sitios.length);
      const obras = sitios.slice(0, n).map(([i, j]) => { const x = i * 0.021, z = j * 0.021, r = Math.hypot(x, z); return { x: x * R, z: z * R, y: -(r * r * R) / 2, b: (0.011 + Math.random() * 0.005) * R, h: (0.008 + Math.random() ** 2 * 0.11 * Math.exp(-r * 9)) * R, f: Math.random() }; });
      const drones = [0, 1, 2].map((i) => { const s = destello([0x8fd0ff, 0xffd27a, 0xff9a7a][i], R * 0.05); ciudad.add(s); return s; });
      const q = new THREE.Matrix4();
      this.extras.push((t, _dt, f) => {
        obras.forEach((o, i) => { const k = THREE.MathUtils.smoothstep(Math.sin(t * 0.32 + o.f * TAU) * 0.5 + 0.62, 0, 0.75); q.makeScale(o.b, Math.max(o.h * k, 0.0005), o.b).setPosition(o.x, o.y, o.z); m.setMatrixAt(i, q); });
        m.instanceMatrix.needsUpdate = true;
        drones.forEach((s, i) => { const a = t * (0.5 + i * 0.17) + i * 2.1; s.position.set(Math.cos(a) * R * 0.2, R * (0.19 + 0.05 * Math.sin(t * 1.3 + i)), Math.sin(a * 1.3) * R * 0.2); s.material.opacity = 0.3 + f * 0.7; });
      });
    }

    if (this.id === "jupiter") {
// Io, Europa, Ganimedes y Calisto, con su tamaño relativo. Su sombra cae sobre las nubes.
      const suyas = ([[0.155, 1.5, 0.3, 1.9], [0.135, 1.85, 0.21, 3.6], [0.225, 2.3, 0.15, 5.2], [0.205, 2.8, 0.1, 0.4]] as const).map(([r, d, v, f], i) => ({ r, m: luna(r, R * d, v, f, i, 0.012) }));
      this.extras.push(() => suyas.forEach(({ r, m }, i) => { const e = this.raiz.scale.x; this.mat.uniforms.uLunas.value[i].set(0, 0, 0, r * e); const p = this.mat.uniforms.uLunas.value[i], w = m.getWorldPosition(punto); p.x = w.x; p.y = w.y; p.z = w.z; }));
      this.pantallas = new Pantallas(R); this.eje.add(this.pantallas.grupo);
    }

    if (this.id === "urano") {
      // Ondas de señal: la conversación que sale hacia Telegram.
      const ondas = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.994, 1, 160), new THREE.MeshBasicMaterial({ color: 0xa8f3f5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; this.raiz.add(m); return m; });
      this.extras.push((t, _dt, f) => ondas.forEach((m, i) => { const k = (t * 0.11 + i / 4) % 1; m.scale.setScalar(R * (1.05 + k * 1.5)); m.material.opacity = Math.sin(k * Math.PI) * (1 - k) * (0.05 + f * 0.3); }));
    }

    if (this.id === "neptuno") {
      const mat = new THREE.ShaderMaterial({ vertexShader: PLANETA_VERT, fragmentShader: HOLO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTiempo: { value: 0 }, uAlfa: { value: 0 } } });
      this.eje.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.06, 64, 32), mat)); this.tiempos.push(mat);
      this.extras.push((_t, _dt, f) => { mat.uniforms.uAlfa.value = 0.1 + f * 0.6; });
    }
  }
}

/** Las pantallas con los videos que giran alrededor de Júpiter. */
export class Pantallas {
  readonly grupo = new THREE.Group();
  readonly items: { malla: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; marco: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; r: number; a: number; v: number; y: number; esc: number }[] = [];
  activa = -1;
  private trayendo = false;
  readonly alto: number;
  private pedidas = false;

  constructor(R: number) {
    this.alto = R * 0.5;
    const geo = new THREE.PlaneGeometry(this.alto * 0.563, this.alto), forma = this.rectangulo("#ffffff");
    VIDEOS.forEach((_, i) => {
      const cerca = i < 6, k = cerca ? i / 6 : (i - 6) / 10;
      const malla = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: forma, color: 0x2a211b, transparent: true, side: THREE.DoubleSide, alphaTest: 0.35 }));
      const marco = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: forma, color: 0xfff3df, transparent: true, opacity: 0.5, side: THREE.DoubleSide, alphaTest: 0.2 }));
      marco.scale.set(1.07, 1.04, 1); marco.position.z = -0.012; malla.add(marco); this.grupo.add(malla);
      this.items.push({ malla, marco, r: R * (cerca ? 1.72 : 2.3), a: k * TAU + (cerca ? 0.25 : 0), v: cerca ? 0.075 : -0.048, y: Math.sin(i * 2.4) * R * (cerca ? 0.12 : 0.2), esc: 1 });
    });
    this.grupo.visible = false;
  }

  private rectangulo(relleno: string | HTMLImageElement) {
    const c = document.createElement("canvas"); c.width = 288; c.height = 512; const g = c.getContext("2d")!;
    g.beginPath(); g.roundRect(2, 2, 284, 508, 26); g.clip();
    if (typeof relleno === "string") { g.fillStyle = relleno; g.fillRect(0, 0, 288, 512); } else g.drawImage(relleno, 0, 0, 288, 512);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  /** Las imágenes se piden hasta que alguien viaja a Júpiter. */
  pedir() {
    if (this.pedidas) return; this.pedidas = true;
    VIDEOS.forEach((v, i) => { const im = new Image(); im.onload = () => { const m = this.items[i].malla.material; m.map = this.rectangulo(im); m.color.set(0xffffff); m.needsUpdate = true; }; im.src = `/media/lunas/${v.slug}.webp`; });
  }

  /** Marca la pantalla del video elegido y gira su anillo hasta dejarla frente a la cámara. */
  activar(i: number) {
    if (i === this.activa) return;
    this.activa = i; this.trayendo = i >= 0;
  }

  private traer(t: number, dt: number, foco: number, cam: THREE.Camera, quieto: boolean) {
    const p = this.items[this.activa], c = this.grupo.worldToLocal(cam.getWorldPosition(punto));
    // Queda un poco antes del centro, para que al seguir girando pase por enfrente.
    const d = Math.atan2(c.x, c.z) - Math.sign(p.v) * 0.3 - p.a - (quieto ? 0 : t * p.v), falta = Math.atan2(Math.sin(d), Math.cos(d));
    const paso = quieto ? falta : falta * Math.min(1, dt * 4);
    this.items.forEach((q) => { if (q.r === p.r) q.a += paso; });
    if (foco > 0.98 && Math.abs(falta) < 0.04) this.trayendo = false;
  }

  actualizar(t: number, dt: number, foco: number, cam: THREE.Camera, quieto: boolean) {
    this.grupo.visible = foco > 0.02; if (!this.grupo.visible) return;
    if (this.trayendo) this.traer(t, dt, foco, cam, quieto);
    this.items.forEach((p, i) => {
      // La elegida crece y se adelanta a los dos anillos, para que ninguna otra la tape.
      const a = p.a + (quieto ? 0 : t * p.v), r = THREE.MathUtils.lerp(p.r, this.alto * 5, (p.esc - 1) / 0.42); p.malla.position.set(Math.sin(a) * r, p.y, Math.cos(a) * r); p.malla.quaternion.copy(cam.quaternion);
      p.malla.quaternion.premultiply(inversa.copy(this.grupo.getWorldQuaternion(inversa)).invert());
      const on = i === this.activa; p.esc += ((on ? 1.42 : 1) - p.esc) * Math.min(1, dt * 8); p.malla.scale.setScalar(Math.max(0.001, p.esc * foco));
      p.marco.material.opacity = on ? 1 : 0.5; p.marco.material.color.set(on ? 0xffc46b : 0xfff3df);
    });
  }
}
const inversa = new THREE.Quaternion(), punto = new THREE.Vector3();

export class Sol {
  readonly raiz = new THREE.Group();
  static readonly RADIO = 4.6;
  readonly detalle: Detalle;
  private mats: THREE.ShaderMaterial[];
  private corona: THREE.Mesh;
  private brillos = [destello(0xff8a30, Sol.RADIO * 15, 0.2), destello(0xffd9a0, Sol.RADIO * 5.4, 0.3)];

  constructor(tx: Texturas, bajo: boolean) {
    const R = Sol.RADIO, lado = R * 5;
    const sol = new THREE.ShaderMaterial({ vertexShader: PLANETA_VERT, fragmentShader: SOL_FRAG, uniforms: { uMapa: { value: tx.sol }, uTiempo: { value: 0 } } });
    const cor = new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: CORONA_FRAG, defines: { OCT: bajo ? 2 : 4 }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTiempo: { value: 0 }, uRadio: { value: 1 / 5 }, uAlfa: { value: 1 } } });
    this.corona = new THREE.Mesh(new THREE.PlaneGeometry(lado * 2, lado * 2), cor);
    this.raiz.add(new THREE.Mesh(new THREE.SphereGeometry(R, bajo ? 72 : 128, bajo ? 40 : 64), sol), this.corona, ...this.brillos);
    this.mats = [sol, cor]; this.detalle = new Detalle("sol", sol);
  }
  actualizar(t: number, cam: THREE.Camera, halo: number) {
    for (const m of this.mats) m.uniforms.uTiempo.value = t;
    this.mats[1].uniforms.uAlfa.value = halo;
    this.brillos[0].material.opacity = 0.2 * halo; this.brillos[1].material.opacity = 0.3 * halo;
    this.corona.quaternion.copy(cam.quaternion);
  }
}
