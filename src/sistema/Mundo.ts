import * as THREE from "three";
import { sinTarjeta } from "@/lib/device";
import { Astro, Sol, cargarTexturas, type Texturas } from "./astros";
import { Cielo, mulberry } from "./cielo";
import { PLANETAS, type Id } from "./datos";
import { Nave } from "./nave";
import { POLVO_FRAG, POLVO_VERT } from "./shaders";

const FOV = 42;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const TAU = Math.PI * 2;
const Y = new THREE.Vector3(0, 1, 0);

export type Avisos = {
  /** La nave llegó; se puede abrir el panel. */
  alLlegar: (id: Id | null) => void;
  alElegir: (id: Id) => void;
  alElegirVideo: (i: number) => void;
};

/** `ox`, `oy`: corrimiento del encuadre en píxeles. `giro`: ladeo de la cámara. */
type Pose = { pos: THREE.Vector3; mira: THREE.Vector3; ox: number; oy: number; giro: number };
const pose = (): Pose => ({ pos: new THREE.Vector3(), mira: new THREE.Vector3(), ox: 0, oy: 0, giro: 0 });

const suave = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const paso = THREE.MathUtils.smoothstep;
const bezier = (o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, t: number) =>
  o.set(0, 0, 0).addScaledVector(a, (1 - t) ** 2).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(c, t * t);

/**
 * La escena completa, sin React. Recibe el lienzo, avisa cuando llega la nave
 * y mueve las etiquetas de los planetas, que son botones HTML de verdad.
 */
export class Mundo {
  private render: THREE.WebGLRenderer;
  private escena = new THREE.Scene();
  private camara = new THREE.PerspectiveCamera(FOV, 1, 0.1, 900);
  private sol: Sol;
  private astros: Astro[];
  private nave = new Nave();
  private cielo: Cielo;
  private cinturon = new THREE.Group();
  private polvo!: THREE.ShaderMaterial;
  private aniso: number;

  private ancho = 1;
  private alto = 1;
  private vertical = false;
  private margen = { derecha: 0, abajo: 0, arriba: 0 };

  private destino: Id | null = null;
  private k = 1;
  private dura = 1;
  private desde = pose();
  private hacia = pose();
  private giroDesde = new THREE.Quaternion();
  private naveDesde = new THREE.Vector3();
  private naveEscala = 1.2;
  private naveEscalaDesde = 1.2;
  private ox = 0;
  private oy = 0;

  // Lo que el visitante mueve con el dedo o el ratón.
  private yaw = 0;
  private pitch = 0;
  private zoom = 1;
  private yawM = 0;
  private pitchM = 0;
  private zoomM = 1;

  private t = 0;
  private ritmo = 1;
  private resaltado: Id | null = null;
  private halo = 1;
  private antes = 0;
  private cuadro = 0;
  private pausa = false;
  private px: number;
  private medida = { n: 0, ms: 0 };
  private tam = new Map<Id, number>();
  private etiquetas = new Map<Id, { el: HTMLElement; w: number; h: number; y: number }>();
  private soltar: (() => void)[] = [];

  static async crear(lienzo: HTMLCanvasElement, op: { bajo: boolean; quieto: boolean }, avisos: Avisos, alCargar: (p: number) => void) {
    const render = new THREE.WebGLRenderer({ canvas: lienzo, antialias: !op.bajo, powerPreference: "high-performance" });
    const tx = await cargarTexturas(Math.min(op.bajo ? 4 : 8, render.capabilities.getMaxAnisotropy()), op.bajo, alCargar);
    return new Mundo(lienzo, render, tx, op, avisos);
  }

  private constructor(
    private lienzo: HTMLCanvasElement,
    render: THREE.WebGLRenderer,
    private tx: Texturas,
    private op: { bajo: boolean; quieto: boolean },
    private avisos: Avisos,
  ) {
    this.render = render;
    this.aniso = Math.min(op.bajo ? 4 : 16, render.capabilities.getMaxAnisotropy());
    render.setClearColor(0x020308);
    this.px = sinTarjeta() ? 0.6 : Math.min(window.devicePixelRatio || 1, op.bajo ? 1.5 : 2);

    this.cielo = new Cielo(tx, op.bajo);
    this.cielo.agujero.fijo = sinTarjeta();
    this.sol = new Sol(tx, op.bajo);
    this.astros = PLANETAS.map((p) => new Astro(p.id, tx, op.bajo));
    const luz = new THREE.PointLight(0xfff0d8, 3.2, 0, 0);
    this.escena.add(this.cielo.raiz, this.cinturon, this.sol.raiz, luz, new THREE.HemisphereLight(0x9db4d8, 0x3a2c28, 0.9), this.nave.raiz);
    for (const a of this.astros) this.escena.add(a.raiz, a.orbita);
    this.asteroides();

    this.escuchar();
    this.medir();
    this.calcular(null, this.hacia);
    this.nave.saltar(this.estacion(null, vA));

    // Entrada: la cámara baja hacia el sistema.
    if (!op.quieto) {
      this.desde.pos.copy(this.hacia.pos).multiplyScalar(1.5).add(vA.set(0, 46, 0));
      this.desde.ox = this.hacia.ox; this.desde.oy = this.hacia.oy;
      this.camara.position.copy(this.desde.pos); this.camara.lookAt(0, 0, 0);
      this.giroDesde.copy(this.camara.quaternion);
      this.k = 0; this.dura = 2.6;
    }
    this.cuadro = requestAnimationFrame(this.tic);
  }

  // ── Lo que usa la interfaz ────────────────────────────────────────────────

  irA(id: Id | null) {
    if (id === this.destino) return;
    this.desde.pos.copy(this.camara.position);
    this.desde.ox = this.ox; this.desde.oy = this.oy;
    this.giroDesde.copy(this.camara.quaternion);
    this.naveDesde.copy(this.nave.raiz.position);
    this.naveEscalaDesde = this.naveEscala;
    this.destino = id;
    this.yawM = this.pitchM = 0; this.zoomM = 1;
    this.calcular(id, this.hacia);
    const lejos = this.desde.pos.distanceTo(this.hacia.pos);
    this.dura = this.op.quieto ? 0.001 : THREE.MathUtils.clamp(1.5 + lejos / 60, 1.7, 2.7);
    this.k = 0;
    if (id === "jupiter") this.astro(id).pantallas?.pedir();
    this.afinar(id);
  }

  /** Cuánto de la pantalla tapa la interfaz, para encuadrar en lo que queda libre. */
  encuadrar(m: { derecha: number; abajo: number; arriba: number }) { this.margen = m; if (!this.destino) this.situarAgujero(); }
  resaltar(id: Id | null) { this.resaltado = id; }
  videoActivo(i: number) { this.astro("jupiter").pantallas?.activar(i); }
  etiqueta(id: Id, el: HTMLElement | null) {
    if (el) this.etiquetas.set(id, { el, w: el.offsetWidth, h: el.offsetHeight, y: NaN });
    else this.etiquetas.delete(id);
  }

  destruir() {
    cancelAnimationFrame(this.cuadro);
    this.soltar.forEach((f) => f());
    this.escena.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) x.dispose();
    });
    Object.values(this.tx).forEach((t) => t.dispose());
    this.cielo.soltar(); this.sol.detalle.soltar(); for (const a of this.astros) a.detalle.soltar();
    this.render.dispose();
  }

  // ── Encuadres ─────────────────────────────────────────────────────────────

  private astro(id: Id) { return this.astros.find((a) => a.id === id)!; }

  /** Pide los mapas finos del lugar que se visita y suelta los del anterior. */
  private afinar(id: Id | null) {
    const tope = this.op.bajo ? 2048 : this.render.capabilities.maxTextureSize >= 4096 ? 4096 : 2048;
    for (const d of [this.sol, ...this.astros]) if ((d instanceof Sol ? "sol" : d.id) !== id) d.detalle.soltar();
    if (id) void (id === "sol" ? this.sol : this.astro(id)).detalle.pedir(tope, this.aniso, this.render);
  }

  /** El agujero negro cuelga del cielo, en un hueco libre de la vista general según la forma de la pantalla. */
  private situarAgujero() {
    const p = pose(), antes = [this.yaw, this.pitch, this.zoom] as const;
    this.yaw = this.pitch = 0; this.zoom = 1; this.calcular(null, p); [this.yaw, this.pitch, this.zoom] = antes;
    const [x, y] = this.vertical ? [0.2, 0.185] : [0.888, 0.84], c = new THREE.PerspectiveCamera(FOV, this.ancho / this.alto, 0.1, 900);
    c.position.copy(p.pos); c.lookAt(p.mira); c.rotateZ(p.giro); c.setViewOffset(this.ancho, this.alto, p.ox, p.oy, this.ancho, this.alto); c.updateMatrixWorld();
    const dir = new THREE.Vector3(x * 2 - 1, 1 - y * 2, 0.5).unproject(c).sub(c.position).normalize();
    // El tamaño se da en píxeles para que nunca compita con los planetas.
    const lado = this.vertical ? this.ancho * 0.42 : Math.min(250, this.alto * 0.28);
    this.cielo.agujero.colocar(dir, new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion), THREE.MathUtils.radToDeg(2 * Math.atan((lado / this.alto) * TAN)));
  }

  private calcular(id: Id | null, o: Pose) {
    const { derecha, abajo, arriba } = this.margen;
    const w = Math.max(160, this.ancho - derecha), h = Math.max(160, this.alto - abajo - arriba);
    o.ox = derecha / 2; o.oy = (abajo - arriba) / 2; o.giro = 0;
    if (!id) {
      const el = (this.vertical ? 0.62 : 0.46) + this.pitch, yaw = 0.35 + this.yaw;
      o.giro = this.vertical ? -1.12 : 0;
      const d = this.encajar(el, o.giro, w * 0.95, h * 0.9, o) * this.zoom;
      o.mira.set(0, 0, 0);
      o.pos.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)).multiplyScalar(d);
      return;
    }
    const lado = Math.min(w, h * 1.12) / this.alto;
    if (id === "sol") {
      o.mira.set(0, 0, 0);
      o.pos.set(Math.sin(0.5 + this.yaw), 0.16 + this.pitch, Math.cos(0.5 + this.yaw)).normalize().multiplyScalar((Sol.RADIO * 1.75 * this.zoom) / (TAN * lado));
      return;
    }
    const a = this.astro(id), c = a.cfg;
    // Del lado del sol, para ver la cara iluminada.
    vB.copy(a.raiz.position).negate().setY(0).normalize().applyAxisAngle(Y, c.angulo + this.yaw);
    vB.y = Math.tan(THREE.MathUtils.clamp(c.alto + this.pitch, -1.2, 1.2));
    o.mira.copy(a.raiz.position);
    o.pos.copy(a.raiz.position).addScaledVector(vB.normalize(), (c.marco * c.radio * this.zoom) / (TAN * lado));
  }

  /**
   * Distancia a la que la órbita más lejana cabe en `w` × `h`. La mitad cercana
   * se ve más grande que la lejana, así que también se corre el centro.
   */
  private encajar(el: number, giro: number, w: number, h: number, o: Pose): number {
    const R = this.astros[7].distancia + 2.4, se = Math.sin(el), ce = Math.cos(el), sg = Math.sin(giro), cg = Math.cos(giro), px = this.alto / 2 / TAN;
    let cerca = R * ce + 6, lejos = 900, x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    for (let i = 0; i < 16; i++) {
      const d = (cerca + lejos) / 2;
      x0 = y0 = Infinity; x1 = y1 = -Infinity;
      for (let a = 0; a < TAU; a += TAU / 28) {
        const f = px / (d - R * Math.cos(a) * ce), x = R * Math.sin(a) * f, y = -R * Math.cos(a) * se * f;
        const X = x * cg + y * sg, Y2 = y * cg - x * sg;
        x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y2); y1 = Math.max(y1, Y2);
      }
      if (x1 - x0 > w || y1 - y0 > h) cerca = d; else lejos = d;
    }
    const k = 1 - paso(1 / this.zoom, 1.2, 2.2);
    o.ox += ((x0 + x1) / 2) * k; o.oy -= ((y0 + y1) / 2) * k * 0.9;
    return lejos;
  }

  /** Dónde espera la nave en cada lugar. */
  private estacion(id: Id | null, o: THREE.Vector3): THREE.Vector3 {
    if (!id) {
      const a = this.t * 0.055 + 2.2, r = this.astros[4].distancia * (0.86 + 0.1 * Math.sin(this.t * 0.09));
      return o.set(Math.sin(a) * r, 2.4 + Math.sin(this.t * 0.21) * 1.6, Math.cos(a) * r);
    }
    const a = this.t * 0.34 + 0.6;
    if (id === "sol") return o.set(Math.sin(a) * 7.2, Math.sin(a + 1) * 1.5, Math.cos(a) * 7.2);
    const s = this.astro(id), r = s.cfg.radio * s.cfg.parqueo;
    return o.set(Math.sin(a) * r, Math.sin(a + 0.9) * r * 0.3, Math.cos(a) * r).add(s.raiz.position);
  }

  private escalaNave(id: Id | null) {
    return id === null ? (this.vertical ? 1.7 : 0.95) : id === "sol" ? 0.42 : 0.05 + this.astro(id).cfg.radio * 0.085;
  }

  // ── Cada cuadro ───────────────────────────────────────────────────────────

  private tic = (ahora: number) => {
    this.cuadro = requestAnimationFrame(this.tic);
    if (this.pausa) return;
    const ms = this.antes ? ahora - this.antes : 16;
    this.antes = ahora;
    const dt = Math.min(0.05, ms / 1000);
    this.cuidarFluidez(ms);

    const meta = this.op.quieto ? 0 : this.destino && this.destino !== "sol" ? 0 : this.resaltado ? 0.12 : 1;
    this.ritmo += (meta - this.ritmo) * Math.min(1, dt * 3);
    if (!this.op.quieto) this.t += dt;
    const t = this.t, q = Math.min(1, dt * 7);
    this.yaw += (this.yawM - this.yaw) * q; this.pitch += (this.pitchM - this.pitch) * q; this.zoom += (this.zoomM - this.zoom) * q;

    for (const a of this.astros) a.mover(a.cfg.vel * 0.55 * this.ritmo * dt);
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt / this.dura);
      if (this.k === 1) this.avisos.alLlegar(this.destino);
    }
    this.moverCamara(dt, t);

    const c = this.camara;
    for (const a of this.astros) {
      const aqui = a.id === this.destino;
      const yawBase = Math.atan2(-a.raiz.position.x, -a.raiz.position.z) + a.cfg.angulo;
      a.actualizar(t, dt, aqui && this.k > 0.25, yawBase);
      // Un planeta vecino no debe atravesarse entre la cámara y el destino.
      const cerca = aqui || !this.destino ? 1 : paso(c.position.distanceTo(a.raiz.position), a.cfg.radio * 2.5, a.cfg.radio * 5 + 2);
      // En la vista general se agrandan un poco; de visita, los demás quedan como fondo.
      const grande = this.destino ? 0.5 : this.vertical ? 1.55 : 1.18;
      this.tam.set(a.id, (this.tam.get(a.id) ?? grande) + ((aqui ? 1 : grande) - (this.tam.get(a.id) ?? grande)) * Math.min(1, dt * 2.4));
      a.escalar(Math.max(0.001, cerca * this.tam.get(a.id)!));
      a.pantallas?.actualizar(t, dt, a.foco, c, this.op.quieto);
      const u = a.orbita.material.uniforms.uAlfa;
      const brillo = this.destino ? 0.13 : this.resaltado === a.id ? 1 : 0.46;
      u.value += (brillo - u.value) * Math.min(1, dt * 5);
    }
    // De visita en un planeta cercano, el resplandor del sol no debe velar la vista.
    this.halo += ((this.destino && this.destino !== "sol" ? paso(c.position.length(), 18, 60) : 1) - this.halo) * Math.min(1, dt * 3);
    this.sol.actualizar(t, c, this.halo);
    this.cinturon.rotation.y = t * 0.006;
    this.cielo.actualizar(t, dt, c, this.render, this.op.quieto);
    this.render.render(this.escena, c);
    this.moverEtiquetas(dt);
  };

  private moverCamara(dt: number, t: number) {
    const c = this.camara, h = this.hacia;
    this.calcular(this.destino, h);
    const k = this.k, e = suave(k);
    this.estacion(this.destino, vNave);
    const escala = this.escalaNave(this.destino);

    if (k >= 1) {
      const q = Math.min(1, dt * 5);
      c.position.copy(h.pos);
      c.up.copy(Y); c.lookAt(h.mira); c.rotateZ(h.giro);
      this.ox += (h.ox - this.ox) * q; this.oy += (h.oy - this.oy) * q;
      this.naveEscala += (escala - this.naveEscala) * q;
      this.nave.empuje += (0.22 - this.nave.empuje) * q;
      c.fov = FOV;
    } else {
      const largo = this.desde.pos.distanceTo(h.pos);
      // El arco sube un poco y rodea al sol si el camino recto lo atraviesa.
      vC.copy(this.desde.pos).add(h.pos).multiplyScalar(0.5);
      const r = Math.hypot(vC.x, vC.z), libre = 15;
      if (r < libre) { vB.set(vC.x, 0, vC.z); if (r < 0.5) vB.set(h.pos.z, 0, -h.pos.x); vC.addScaledVector(vB.normalize(), (libre - r) * 1.6); }
      vC.y += largo * 0.14;
      bezier(c.position, this.desde.pos, vC, h.pos, e);
      c.up.copy(Y); c.lookAt(h.mira); c.rotateZ(h.giro);
      c.quaternion.copy(qA.copy(this.giroDesde).slerp(c.quaternion, paso(k, 0, 0.62)));
      this.ox = THREE.MathUtils.lerp(this.desde.ox, h.ox, e); this.oy = THREE.MathUtils.lerp(this.desde.oy, h.oy, e);
      c.fov = FOV + (this.destino || largo > 60 ? 15 : 8) * Math.sin(Math.PI * k) ** 2;

      // A medio camino la nave va delante de la cámara.
      if (this.t > 2.7 || this.destino) {
        const enCuadro = paso(k, 0.02, 0.3) * (1 - paso(k, 0.62, 0.97));
        const d = 8;
        vA.set(Math.sin(t * 1.3) * 0.25, -1.35 + Math.sin(t * 1.9) * 0.12, -d).applyQuaternion(c.quaternion).add(c.position);
        bezier(vB, this.naveDesde, vC, vNave, e);
        vNave.copy(vB.lerp(vA, enCuadro));
        this.naveEscala = THREE.MathUtils.lerp(THREE.MathUtils.lerp(this.naveEscalaDesde, escala, e), 0.72, enCuadro);
        this.nave.empuje = 0.25 + 0.95 * Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 0.7;
      }
    }
    this.nave.raiz.scale.setScalar(this.naveEscala);
    if (dt > 0) this.nave.mover(vNave, dt, t);
    c.setViewOffset(this.ancho, this.alto, this.ox, this.oy, this.ancho, this.alto);
    c.updateMatrixWorld();
  }

  private moverEtiquetas(dt: number) {
    if (this.destino) return;
    const ver = paso(this.k, 0.8, 1), lista: { e: { el: HTMLElement; w: number; h: number; y: number }; x: number; y: number; z: number }[] = [];
    for (const [id, e] of this.etiquetas) {
      const p = id === "sol" ? vA.set(0, 0, 0) : vA.copy(this.astro(id).raiz.position);
      const z = p.distanceTo(this.camara.position);
      const r = id === "sol" ? Sol.RADIO : this.astro(id).cfg.radio * (this.vertical ? 1.55 : 1.18) * (id === "saturno" ? 1.25 : 1);
      p.project(this.camara);
      const rpx = (r / (z * TAN)) * (this.alto / 2);
      const x = THREE.MathUtils.clamp((p.x * 0.5 + 0.5) * this.ancho, e.w / 2 + 8, this.ancho - e.w / 2 - 8);
      lista.push({ e, x, y: (-p.y * 0.5 + 0.5) * this.alto + rpx + 4, z });
    }
    // Si dos nombres chocan, el de abajo se corre.
    lista.sort((a, b) => a.y - b.y);
    for (let i = 1; i < lista.length; i++) for (let j = 0; j < i; j++) {
      const a = lista[j], b = lista[i];
      if (Math.abs(a.x - b.x) < (a.e.w + b.e.w) / 2 + 4 && b.y < a.y + a.e.h && b.y + b.e.h > a.y) b.y = a.y + a.e.h;
    }
    for (const { e, x, y } of lista) {
      e.y = Number.isNaN(e.y) || this.k < 1 ? y : e.y + (y - e.y) * Math.min(1, dt * 10);
      e.el.style.transform = `translate3d(${(x - e.w / 2).toFixed(1)}px,${e.y.toFixed(1)}px,0)`;
      e.el.style.opacity = ver.toFixed(2);
    }
  }

  /** Si la computadora no da, se baja la resolución hasta que el movimiento sea fluido. */
  private cuidarFluidez(ms: number) {
    if (ms > 1500) return;
    const m = this.medida;
    m.n++; m.ms += ms;
    if (m.n < 45 && m.ms < 2200) return;
    const prom = m.ms / m.n, minimo = prom > 60 ? 0.45 : 0.6;
    m.n = m.ms = 0;
    // Con menos de 20 cuadros por segundo se apaga también lo que se mueve solo de adorno.
    if (prom > 50) this.cielo.agujero.fijo = true;
    if (prom > 25 && this.px > minimo) { this.px = Math.max(minimo, this.px * (prom > 45 ? 0.6 : 0.82)); this.medir(); }
  }

  // ── Entorno y controles ───────────────────────────────────────────────────

  /** Cinturón de asteroides, entre Marte y Júpiter: rocas de verdad y, entre ellas, polvo. */
  private asteroides() {
    const azar = mulberry(7), a = this.astros[3].cfg.orbita, b = this.astros[4].cfg.orbita, medio = (a + b) / 2, col = new THREE.Color();
    const sitio = (o: THREE.Vector3) => { const g = azar() * TAU, r = medio + (azar() + azar() + azar() - 1.5) * 2; return o.set(Math.cos(g) * r, (azar() + azar() - 1) * 0.55, Math.sin(g) * r); };
    const n = this.op.bajo ? 900 : 3200, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { sitio(vA).toArray(p, i * 3); col.setHSL(0.07 + azar() * 0.03, 0.14, 0.24 + azar() * 0.26).toArray(c, i * 3); s[i] = 0.4 + azar() ** 3 * 1.3; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.setAttribute("tam", new THREE.BufferAttribute(s, 1));
    this.polvo = new THREE.ShaderMaterial({ vertexShader: POLVO_VERT, fragmentShader: POLVO_FRAG, transparent: true, depthWrite: false, uniforms: { uPx: { value: 1 } } });
    this.cinturon.add(new THREE.Points(g, this.polvo));

    const roca = new THREE.IcosahedronGeometry(1, 2), v = roca.attributes.position, bulto = new Map<string, number>();
    for (let i = 0; i < v.count; i++) {
      vA.fromBufferAttribute(v, i); const k = vA.toArray().map((x) => x.toFixed(3)).join();
      if (!bulto.has(k)) bulto.set(k, 0.86 + 0.16 * Math.sin(vA.x * 3.1 + 1) * Math.sin(vA.y * 2.7) + 0.1 * Math.sin(vA.z * 5.3 + vA.x * 4) + azar() * 0.07);
      vA.multiplyScalar(bulto.get(k)!); v.setXYZ(i, vA.x, vA.y, vA.z);
    }
    roca.computeVertexNormals();
    const m = this.op.bajo ? 70 : 420, malla = new THREE.InstancedMesh(roca, new THREE.MeshLambertMaterial({ color: 0xffffff }), m), giro = new THREE.Quaternion(), mat = new THREE.Matrix4();
    for (let i = 0; i < m; i++) {
      const t = 0.022 + azar() ** 4 * 0.11;
      giro.set(azar() - 0.5, azar() - 0.5, azar() - 0.5, azar() - 0.5).normalize();
      malla.setMatrixAt(i, mat.compose(sitio(vA), giro, vB.set(t, t * (0.6 + azar() * 0.4), t * (0.55 + azar() * 0.45)))); malla.setColorAt(i, col.setHSL(0.06 + azar() * 0.03, 0.12, 0.2 + azar() * 0.16));
    }
    malla.frustumCulled = false; this.cinturon.add(malla);
  }

  private medir = () => {
    const w = this.lienzo.clientWidth || window.innerWidth, h = this.lienzo.clientHeight || window.innerHeight;
    this.ancho = w; this.alto = h; this.vertical = w / h < 0.85;
    this.render.setPixelRatio(this.px); this.render.setSize(w, h, false);
    this.camara.aspect = w / h; this.camara.updateProjectionMatrix();
    for (const a of this.astros) a.acercar(this.vertical ? 0.6 : 0.86);
    this.cinturon.scale.setScalar(this.vertical ? 0.72 : 0.91);
    this.polvo.uniforms.uPx.value = this.px; this.cielo.medir(this.px);
    if (!this.destino) this.situarAgujero();
    for (const e of this.etiquetas.values()) { e.w = e.el.offsetWidth; e.h = e.el.offsetHeight; e.y = NaN; }
  };

  private escuchar() {
    const l = this.lienzo, en = <K extends keyof HTMLElementEventMap>(ev: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { l.addEventListener(ev, f, o); this.soltar.push(() => l.removeEventListener(ev, f, o)); };
    const dedos = new Map<number, { x: number; y: number }>();
    let arrastre = 0, pinza = 0;
    en("pointerdown", (e) => { dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); arrastre = 0; pinza = 0; l.setPointerCapture(e.pointerId); });
    en("pointermove", (e) => {
      const d = dedos.get(e.pointerId);
      if (!d) { if (e.pointerType === "mouse") { const x = this.tocar(e.clientX, e.clientY); this.resaltado = x && "id" in x ? x.id : null; l.style.cursor = x ? "pointer" : "grab"; } return; }
      const mx = e.clientX - d.x, my = e.clientY - d.y, cg = Math.cos(this.hacia.giro), sg = Math.sin(this.hacia.giro);
      const dx = mx * cg + my * sg, dy = my * cg - mx * sg;
      d.x = e.clientX; d.y = e.clientY; arrastre += Math.abs(dx) + Math.abs(dy);
      if (dedos.size === 2) { const [a, b] = [...dedos.values()], s = Math.hypot(a.x - b.x, a.y - b.y); if (pinza) this.acercar(pinza / s); pinza = s; return; }
      if (arrastre < 7) return;
      l.style.cursor = "grabbing";
      this.yawM -= dx * 0.005; this.pitchM = THREE.MathUtils.clamp(this.pitchM + dy * 0.004, this.destino ? -0.6 : -0.36, this.destino ? 0.9 : 0.55);
    });
    const fin = (e: PointerEvent) => {
      const uno = dedos.size === 1; dedos.delete(e.pointerId); pinza = 0; l.style.cursor = "grab";
      if (e.type !== "pointerup" || !uno || arrastre >= 7) return;
      const x = this.tocar(e.clientX, e.clientY);
      if (!x) return;
      if ("id" in x) this.avisos.alElegir(x.id); else this.avisos.alElegirVideo(x.video);
    };
    en("pointerup", fin); en("pointercancel", fin);
    en("wheel", (e) => { e.preventDefault(); this.acercar(Math.exp(THREE.MathUtils.clamp(e.deltaY, -60, 60) * 0.002)); }, { passive: false });

    const visible = () => { this.pausa = document.hidden; this.antes = 0; };
    const obs = new ResizeObserver(this.medir); obs.observe(l);
    document.addEventListener("visibilitychange", visible);
    this.soltar.push(() => obs.disconnect(), () => document.removeEventListener("visibilitychange", visible));
  }

  private acercar(f: number) { this.zoomM = THREE.MathUtils.clamp(this.zoomM * f, this.destino ? 0.7 : 0.45, this.destino ? 1.5 : 1.15); }

  /** Qué hay bajo el dedo. Los planetas chicos tienen un área de toque más generosa. */
  private tocar(x: number, y: number): { id: Id } | { video: number } | null {
    if (this.k < 1) return null;
    const caja = this.lienzo.getBoundingClientRect(), px = x - caja.left, py = y - caja.top;
    if (this.destino === "jupiter") {
      const p = this.astro("jupiter").pantallas!;
      rayo.setFromCamera(ndc.set((px / this.ancho) * 2 - 1, 1 - (py / this.alto) * 2), this.camara);
      const bola = esfera.set(this.astro("jupiter").raiz.position, this.astro("jupiter").cfg.radio), tapa = rayo.ray.intersectSphere(bola, vB);
      const g = rayo.intersectObjects(p.items.map((i) => i.malla), false)[0];
      if (!g || (tapa && tapa.distanceTo(this.camara.position) < g.distance)) return null;
      return { video: p.items.findIndex((i) => i.malla === g.object) };
    }
    if (this.destino) return null;
    let mejor: Id | null = null, cerca = Infinity;
    for (const id of ["sol", ...this.astros.map((a) => a.id)] as Id[]) {
      const p = id === "sol" ? vA.set(0, 0, 0) : vA.copy(this.astro(id).raiz.position), z = p.distanceTo(this.camara.position);
      const r = ((id === "sol" ? Sol.RADIO : this.astro(id).cfg.radio * (this.vertical ? 1.55 : 1.18)) / (z * TAN)) * (this.alto / 2);
      p.project(this.camara);
      const d = Math.hypot((p.x * 0.5 + 0.5) * this.ancho - px, (-p.y * 0.5 + 0.5) * this.alto - py) / Math.max(r * 1.1, 22);
      if (d < 1 && d < cerca) { cerca = d; mejor = id; }
    }
    return mejor && { id: mejor };
  }
}

const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vNave = new THREE.Vector3();
const qA = new THREE.Quaternion(), ndc = new THREE.Vector2(), rayo = new THREE.Raycaster(), esfera = new THREE.Sphere();
