import * as THREE from "three";
import { VIDEOS, type Planeta } from "./datos";
import {
  AIRE_FRAG, ANILLO_FRAG, ANILLO_VERT, AROMA_FRAG, AROMA_VERT, CORONA_FRAG, HOLO_FRAG, LATIGO_FRAG,
  ORBITA_FRAG, ORBITA_VERT, PLANETA_FRAG, PLANETA_VERT, SOL_FRAG, UV_VERT,
} from "./shaders";

export type PlanetaId = Planeta["id"];
const TAU = Math.PI * 2;

type Cfg = {
  radio: number; orbita: number; vel: number; inicio: number; incl: number; giro: number;
  aire: number; aireF: number; halo: number; suave: number; fuerza?: number;
  /** Longitud del rasgo que se gira hacia la cámara al llegar. */
  rasgo: number;
  /** Cuánto espacio pide en pantalla (en radios) y desde qué ángulo se mira. */
  marco: number; angulo: number; alto: number;
  /** A cuántos radios da vueltas la nave. */
  parqueo: number;
};

// Tamaños y distancias están comprimidos: a escala real los planetas no se verían.
export const CFG: Record<PlanetaId, Cfg> = {
  mercurio: { radio: 0.85, orbita: 10.2, vel: 0.07, inicio: 2.5, incl: 0.03, giro: 0.03, aire: 0x9a8f84, aireF: 0.05, halo: 1.02, suave: 0.02, fuerza: 5.5, rasgo: -20, marco: 1.75, angulo: 1.05, alto: 0.22, parqueo: 1.9 },
  venus: { radio: 1.35, orbita: 13.8, vel: 0.052, inicio: 5.35, incl: 0.05, giro: -0.02, aire: 0xffdf9e, aireF: 0.5, halo: 1.07, suave: 0.14, rasgo: 0, marco: 1.75, angulo: 1.35, alto: 0.2, parqueo: 1.8 },
  tierra: { radio: 1.45, orbita: 18, vel: 0.041, inicio: 0.2, incl: 0.41, giro: 0.06, aire: 0x5aa8ff, aireF: 0.85, halo: 1.075, suave: 0.06, fuerza: 2.6, rasgo: -86, marco: 1.6, angulo: 0.95, alto: 0.5, parqueo: 1.5 },
  marte: { radio: 1.12, orbita: 22, vel: 0.033, inicio: 3.75, incl: 0.44, giro: 0.055, aire: 0xffa873, aireF: 0.35, halo: 1.045, suave: 0.04, fuerza: 4.5, rasgo: -66, marco: 1.65, angulo: 1.1, alto: 0.2, parqueo: 1.75 },
  jupiter: { radio: 3, orbita: 30, vel: 0.018, inicio: 5.75, incl: 0.05, giro: 0.05, aire: 0xffdcb4, aireF: 0.24, halo: 1.02, suave: 0.08, rasgo: -62, marco: 2.62, angulo: 1, alto: 0.2, parqueo: 1.32 },
  saturno: { radio: 2.45, orbita: 38.5, vel: 0.0125, inicio: 0.86, incl: 0.46, giro: 0.05, aire: 0xffeec4, aireF: 0.22, halo: 1.02, suave: 0.08, rasgo: 0, marco: 2.35, angulo: 0.95, alto: 0.3, parqueo: 1.17 },
  urano: { radio: 1.75, orbita: 45.5, vel: 0.009, inicio: 4.55, incl: 1.5, giro: 0.04, aire: 0xbdf4f6, aireF: 0.55, halo: 1.05, suave: 0.12, rasgo: 0, marco: 1.95, angulo: 0.9, alto: 0.2, parqueo: 2.05 },
  neptuno: { radio: 1.7, orbita: 52, vel: 0.007, inicio: 2.15, incl: 0.49, giro: 0.045, aire: 0x6ea0ff, aireF: 0.75, halo: 1.06, suave: 0.1, rasgo: -72, marco: 1.75, angulo: 0.95, alto: 0.2, parqueo: 1.45 },
};

export type Texturas = Record<string, THREE.Texture>;

export function cargarTexturas(maxAniso: number, alAvanzar: (p: number) => void): Promise<Texturas> {
  const nombres = ["sol", "mercurio", "mercurio-relieve", "venus", "tierra", "tierra-relieve", "nubes", "luces", "marte", "marte-relieve", "jupiter", "saturno", "urano", "neptuno", "galaxia"];
  const datos = new Set(["sol", "nubes", "mercurio-relieve", "tierra-relieve", "marte-relieve"]);
  const cargador = new THREE.TextureLoader();
  let listas = 0;
  return Promise.all(
    nombres.map(async (n) => {
      const t = await cargador.loadAsync(`/planetas/${n}.webp`);
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = maxAniso;
      t.colorSpace = datos.has(n) ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      alAvanzar(++listas / nombres.length);
      return [n, t] as const;
    }),
  ).then(Object.fromEntries);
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

function anilloSaturno() {
  return texturaAnillo(1024, (x) => {
    const n = ondas(x, 3.1); let a: number, l: number;
    if (x < 0.2) { a = 0.06 + x * 0.6 + n * 0.04; l = 0.45; }             // anillo C, tenue
    else if (x < 0.62) { a = 0.86 + n * 0.16; l = 0.82 + n * 0.13; }        // anillo B
    else if (x < 0.69) { a = 0.05 + Math.max(0, n) * 0.05; l = 0.4; }       // división de Cassini
    else if (x < 0.95) { a = 0.64 + n * 0.12; l = 0.7 + n * 0.08; if (x > 0.895 && x < 0.905) a = 0.04; }
    else { a = 0.1 * (1 - (x - 0.95) / 0.05); l = 0.5; }
    return [l * 0.98, l * 0.88, l * 0.72, a];
  });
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
  private extras: ((t: number, dt: number, foco: number) => void)[] = [];
  private tiempos: THREE.ShaderMaterial[] = [];

  constructor(readonly id: PlanetaId, tx: Texturas, bajo: boolean) {
    const c = (this.cfg = CFG[id]);
    this.ang = c.inicio;
    this.distancia = c.orbita;
    this.raiz.add(this.eje); this.eje.add(this.giro);
    this.eje.rotation.z = -c.incl;

    const defines: Record<string, string> = {}, u: Record<string, THREE.IUniform> = {
      uMapa: { value: tx[id] }, uAire: { value: new THREE.Color(c.aire) }, uAireF: { value: c.aireF }, uSuave: { value: c.suave }, uRelleno: { value: 0.3 }, uTiempo: { value: 0 },
    };
    if (c.fuerza) { defines.RELIEVE = "1"; u.uRelieve = { value: tx[`${id}-relieve`] }; u.uFuerza = { value: c.fuerza }; }
    if (id === "tierra") { defines.TIERRA = "1"; u.uNubes = { value: tx.nubes }; u.uLuces = { value: tx.luces }; }

    if (id === "saturno" || id === "urano") {
      const radios = id === "saturno" ? [1.26 * c.radio, 2.28 * c.radio] : [1.62 * c.radio, 1.98 * c.radio];
      const tex = id === "saturno" ? anilloSaturno() : texturaAnillo(256, (x) => [0.8, 0.9, 0.95, x > 0.93 ? 0.55 : Math.pow(Math.abs(Math.sin(x * 19)), 40) * 0.3]);
      const mat = new THREE.ShaderMaterial({
        vertexShader: ANILLO_VERT, fragmentShader: ANILLO_FRAG, transparent: true, side: THREE.DoubleSide, depthWrite: false,
        uniforms: { uAnillo: { value: tex }, uRadios: { value: new THREE.Vector2(...radios) }, uCentro: { value: this.raiz.position }, uPlaneta: { value: c.radio }, uTiempo: { value: 0 }, uMensajes: { value: 0 }, uBrillo: { value: 1 } },
      });
      const malla = new THREE.Mesh(new THREE.RingGeometry(radios[0], radios[1], bajo ? 96 : 160, 1), mat);
      malla.rotation.x = -Math.PI / 2; malla.renderOrder = 2; this.eje.add(malla); this.tiempos.push(mat);
      if (id === "saturno") {
        defines.ANILLO = "1"; u.uAnillo = { value: tex }; u.uRadios = { value: new THREE.Vector2(...radios) }; u.uCentro = { value: this.raiz.position };
        u.uEje = { value: new THREE.Vector3(0, 1, 0).applyEuler(this.eje.rotation) };
        this.anillo = { planeta: u.uRadios.value, radios: [radios[0], radios[1]], sombra: mat.uniforms.uPlaneta };
        this.extras.push((_t, _dt, f) => { mat.uniforms.uMensajes.value = 0.35 + f * 0.65; });
      }
    }
    this.mat = new THREE.ShaderMaterial({ vertexShader: PLANETA_VERT, fragmentShader: PLANETA_FRAG, uniforms: u, defines });
    this.tiempos.push(this.mat);
    const seg = bajo ? 48 : 80;
    this.giro.add(new THREE.Mesh(new THREE.SphereGeometry(c.radio, seg, seg / 2), this.mat));
    this.eje.add(new THREE.Mesh(
      new THREE.SphereGeometry(c.radio * c.halo, seg, seg / 2),
      new THREE.ShaderMaterial({ vertexShader: PLANETA_VERT, fragmentShader: AIRE_FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAire: { value: new THREE.Color(c.aire) }, uAireF: { value: Math.min(1, c.aireF * 1.15) }, uLimbo: { value: Math.sqrt(1 - 1 / (c.halo * c.halo)) } } }),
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
    this.mat.uniforms.uRelleno.value = 0.34 - this.foco * 0.27;
    for (const m of this.tiempos) m.uniforms.uTiempo.value = t;
    for (const e of this.extras) e(t, dt, this.foco);
  }

  /** Lo que hace de cada planeta su proyecto y no una esfera cualquiera. */
  private detalles(tx: Texturas, bajo: boolean) {
    const R = this.cfg.radio;
    const luna = (r: number, dist: number, vel: number, color: number, fase: number) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 14), new THREE.ShaderMaterial({ vertexShader: PLANETA_VERT, fragmentShader: PLANETA_FRAG, uniforms: { uMapa: { value: tx.mercurio }, uAire: { value: new THREE.Color(color) }, uAireF: { value: 0.12 }, uSuave: { value: 0.03 }, uRelleno: { value: 0.22 }, uTiempo: { value: 0 } } }));
      this.eje.add(m); this.extras.push((t) => m.position.set(Math.sin(t * vel + fase) * dist, Math.sin(t * vel + fase) * dist * 0.06, Math.cos(t * vel + fase) * dist));
    };

    if (this.id === "mercurio") {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 60; i++) { const k = i / 60, a = k * TAU * 1.45; pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a * 0.69) * 0.5 - 0.1 + k * 0.35, Math.sin(a)).multiplyScalar(R * (1.2 + k * k * 0.55))); }
      const mat = new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: LATIGO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTiempo: { value: 0 }, uAlfa: { value: 0 } } });
      this.eje.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 200, R * 0.014, 6), mat));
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
      luna(0.2, R * 1.85, 0.16, 0xcccccc, 3.4);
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
      const n = 190, mat = new THREE.MeshLambertMaterial({ color: 0xd8cfc4, emissive: 0xff9a52, emissiveIntensity: 0.22 }), m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat, n);
      m.frustumCulled = false;
      const ciudad = new THREE.Group(), dir = enSuperficie(13, -66, 1); ciudad.position.copy(dir).multiplyScalar(R * 0.997); ciudad.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); ciudad.add(m); this.giro.add(ciudad);
      // Manzanas sobre una cuadrícula con calles: más alta al centro, rala en las orillas.
      const sitios: [number, number][] = [];
      for (let x = -11; x <= 11; x++) for (let z = -11; z <= 11; z++) { const r = Math.hypot(x, z); if (r < 11 && x % 4 !== 0 && z % 4 !== 0 && Math.random() > (r / 11) ** 2 * 0.75) sitios.push([x, z]); }
      sitios.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
      m.count = Math.min(n, sitios.length);
      const obras = sitios.slice(0, n).map(([i, j]) => { const x = i * 0.021, z = j * 0.021, r = Math.hypot(x, z); return { x: x * R, z: z * R, y: -(r * r * R) / 2, b: (0.011 + Math.random() * 0.005) * R, h: (0.008 + Math.random() ** 2 * 0.11 * Math.exp(-r * 9)) * R, f: Math.random() }; });
      const drones = [0, 1, 2].map((i) => { const s = destello([0x8fd0ff, 0xffd27a, 0xff9a7a][i], R * 0.07); ciudad.add(s); return s; });
      const q = new THREE.Matrix4();
      this.extras.push((t, _dt, f) => {
        obras.forEach((o, i) => { const k = THREE.MathUtils.smoothstep(Math.sin(t * 0.32 + o.f * TAU) * 0.5 + 0.62, 0, 0.75); q.makeScale(o.b, Math.max(o.h * k, 0.0005), o.b).setPosition(o.x, o.y, o.z); m.setMatrixAt(i, q); });
        m.instanceMatrix.needsUpdate = true;
        drones.forEach((s, i) => { const a = t * (0.5 + i * 0.17) + i * 2.1; s.position.set(Math.cos(a) * R * 0.2, R * (0.19 + 0.05 * Math.sin(t * 1.3 + i)), Math.sin(a * 1.3) * R * 0.2); s.material.opacity = 0.3 + f * 0.7; });
      });
    }

    if (this.id === "jupiter") {
      ([[0.17, 1.55, 0.3, 0xe8d27a], [0.15, 1.85, 0.21, 0xd9d4c8], [0.24, 2.25, 0.15, 0xa89a88], [0.22, 2.7, 0.1, 0x8a7d70]] as const).forEach(([r, d, v, c], i) => luna(r, R * d, v, c, i * 1.9));
      this.pantallas = new Pantallas(R); this.eje.add(this.pantallas.grupo);
    }

    if (this.id === "urano") {
      // Ondas de señal: la conversación que sale hacia Telegram.
      const ondas = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), new THREE.MeshBasicMaterial({ color: 0xa8f3f5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; this.raiz.add(m); return m; });
      this.extras.push((t, _dt, f) => ondas.forEach((m, i) => { const k = (t * 0.11 + i / 4) % 1; m.scale.setScalar(R * (1.05 + k * 1.5)); m.material.opacity = Math.sin(k * Math.PI) * (1 - k) * (0.15 + f * 0.75); }));
    }

    if (this.id === "neptuno") {
      const mat = new THREE.ShaderMaterial({ vertexShader: PLANETA_VERT, fragmentShader: HOLO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTiempo: { value: 0 }, uAlfa: { value: 0 } } });
      this.eje.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.14, 48, 24), mat)); this.tiempos.push(mat);
      this.extras.push((_t, _dt, f) => { mat.uniforms.uAlfa.value = 0.25 + f * 0.65; });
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
  private mats: THREE.ShaderMaterial[];
  private corona: THREE.Mesh;
  private brillo = destello(0xff9a3d, Sol.RADIO * 13, 0.2);

  constructor(tx: Texturas) {
    const R = Sol.RADIO, lado = R * 4.6;
    const sol = new THREE.ShaderMaterial({ vertexShader: PLANETA_VERT, fragmentShader: SOL_FRAG, uniforms: { uMapa: { value: tx.sol }, uTiempo: { value: 0 } } });
    const cor = new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: CORONA_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uMapa: { value: tx.sol }, uTiempo: { value: 0 }, uRadio: { value: 1 / 4.6 }, uAlfa: { value: 1 } } });
    this.corona = new THREE.Mesh(new THREE.PlaneGeometry(lado * 2, lado * 2), cor);
    this.raiz.add(new THREE.Mesh(new THREE.SphereGeometry(R, 72, 40), sol), this.corona, this.brillo);
    this.mats = [sol, cor];
  }
  actualizar(t: number, cam: THREE.Camera, halo: number) {
    for (const m of this.mats) m.uniforms.uTiempo.value = t;
    this.mats[1].uniforms.uAlfa.value = halo;
    this.brillo.material.opacity = 0.2 * halo;
    this.corona.quaternion.copy(cam.quaternion);
  }
}
