import * as THREE from "three";
import type { Texturas } from "./astros";
import { AGUJERO_FRAG, AGUJERO_VER_FRAG, ESTRELLA_FRAG, ESTRELLA_VERT, FONDO_FRAG, GALAXIA_FRAG, GALAXIA_VERT, UV_VERT } from "./shaders";

const TAU = Math.PI * 2, GRADO = Math.PI / 180;
/** Plano de la Vía Láctea: los mismos valores con los que se horneó `galaxia.webp`. */
const POLO = new THREE.Vector3(0.4243, 0.7787, -0.4621), CENTRO = new THREE.Vector3(-0.6261, -0.1842, -0.7577);

/** Azar con semilla: el cielo es el mismo en cada visita. */
export function mulberry(a: number) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Color de una estrella según su temperatura, de roja (3 000 K) a azul (20 000 K). */
function temperatura(k: number, o: THREE.Color) {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332, g = t <= 66 ? 99.47 * Math.log(t) - 161.1 : 288.1 * (t - 60) ** -0.0755, b = t >= 66 ? 255 : 138.5 * Math.log(t - 10) - 305;
  const f = (x: number) => THREE.MathUtils.clamp(x, 0, 255) / 255;
  return o.setRGB(f(r), f(g), f(b), THREE.SRGBColorSpace);
}

/** Dirección de un punto de la pantalla de inicio, medido en una ventana de 1440 × 900. */
function enPantalla(x: number, y: number) {
  const yaw = 0.35, el = 0.46, tan = Math.tan(21 * GRADO);
  const f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(el), -Math.sin(el), -Math.cos(yaw) * Math.cos(el));
  const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, f);
  return f.addScaledVector(r, ((x - 720) / 450) * tan).addScaledVector(u, ((450 - (y + 128)) / 450) * tan).normalize();
}

/** Todo lo que está "en el infinito": Vía Láctea, estrellas y galaxias. Sigue a la cámara. */
export class Cielo {
  readonly raiz = new THREE.Group();
  readonly agujero: AgujeroNegro;
  private estrellas: THREE.ShaderMaterial;

  constructor(tx: Texturas, bajo: boolean) {
    const fondo = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: FONDO_FRAG, uniforms: { uMapa: { value: tx.galaxia } }, side: THREE.BackSide, depthWrite: false }));
    this.estrellas = this.sembrar(bajo ? 18000 : 38000);
    this.agujero = new AgujeroNegro(tx.galaxia, bajo);
    this.raiz.add(fondo, this.galaxias(tx.galaxias, bajo ? 34 : 80), this.agujero.malla);
  }

  private sembrar(n: number) {
    const azar = mulberry(7), p = new Float32Array(n * 3), c = new Float32Array(n * 3), b = new Float32Array(n), v = new THREE.Vector3(), col = new THREE.Color();
    const lado = new THREE.Vector3().crossVectors(POLO, CENTRO).normalize(), campana = () => Math.sqrt(-2 * Math.log(azar() + 1e-9)) * Math.cos(TAU * azar());
    for (let i = 0; i < n; i++) {
      if (azar() < 0.56) { const y = azar() * 2 - 1, a = azar() * TAU, r = Math.sqrt(1 - y * y); v.set(Math.cos(a) * r, y, Math.sin(a) * r); }
      else {
        // Más de la mitad se amontona en la franja de la Vía Láctea, sobre todo hacia el centro.
        const l = azar() < 0.42 ? campana() * 0.75 : azar() * TAU, lat = campana() * (0.13 + 0.1 * Math.exp(-l * l));
        v.set(0, 0, 0).addScaledVector(CENTRO, Math.cos(l) * Math.cos(lat)).addScaledVector(lado, Math.sin(l) * Math.cos(lat)).addScaledVector(POLO, Math.sin(lat));
      }
      v.multiplyScalar(560).toArray(p, i * 3);
      const z = azar(); temperatura(z < 0.2 ? 3400 + azar() * 1200 : z < 0.62 ? 4800 + azar() * 2200 : 7000 + azar() ** 2 * 13000, col).toArray(c, i * 3);
      // Muchas débiles y muy pocas brillantes, como en el cielo real.
      b[i] = Math.min(9, 0.17 * (1 - azar() * 0.99985) ** -0.6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.setAttribute("brillo", new THREE.BufferAttribute(b, 1));
    const m = new THREE.ShaderMaterial({ vertexShader: ESTRELLA_VERT, fragmentShader: ESTRELLA_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: 1 }, uTiempo: { value: 0 } } });
    const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = -9; this.raiz.add(o);
    return m;
  }

  /** Todas las galaxias en una sola malla: cuadros pegados al cielo que toman su dibujo de una lámina de 4 × 2. */
  private galaxias(lamina: THREE.Texture, chicas: number) {
    const azar = mulberry(23), pos: number[] = [], uv: number[] = [], luz: number[] = [], ind: number[] = [], tinte = new THREE.Color();
    const poner = (d: THREE.Vector3, tipo: number, grados: number, giro: number, brillo: number, color = 0xffffff) => {
      const x = new THREE.Vector3(0, 1, 0).cross(d).normalize(), y = new THREE.Vector3().crossVectors(d, x), r = 575 * Math.tan((grados / 2) * GRADO), n = pos.length / 3, c = tipo % 4, f = tipo >> 2;
      tinte.set(color).multiplyScalar(brillo);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = d.clone().multiplyScalar(575).addScaledVector(x, (a * Math.cos(giro) - b * Math.sin(giro)) * r).addScaledVector(y, (a * Math.sin(giro) + b * Math.cos(giro)) * r);
        pos.push(p.x, p.y, p.z); uv.push((c + 0.5 + a * 0.495) / 4, (1 - f + 0.5 + b * 0.495) / 2); luz.push(tinte.r, tinte.g, tinte.b);
      }
      ind.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    // Las que se ven al entrar, en los huecos que dejan las órbitas y los textos.
    poner(enPantalla(1262, 142), 1, 11, 0.15, 0.8);
    poner(enPantalla(520, 92), 0, 5.6, 0.6, 0.72);
    poner(enPantalla(74, 372), 3, 5, -0.5, 0.62);
    poner(enPantalla(872, 846), 6, 5.4, 0.9, 0.62);
    poner(enPantalla(1392, 470), 2, 4.2, 1.1, 0.58);
    poner(enPantalla(842, 104), 4, 3, -0.7, 0.5);
    poner(enPantalla(560, 790), 5, 3.4, 0, 0.42);
    // El resto rodea todo el sistema: desde cada planeta se alcanza a ver alguna.
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + azar() * 0.16, el = (-34 + azar() * 58) * GRADO, d = new THREE.Vector3(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el));
      if (d.dot(enPantalla(720, 450)) > 0.8) continue;
      poner(d, (i * 3 + 1) % 8, 4.5 + azar() ** 2 * 9, azar() * TAU, 0.5 + azar() * 0.4);
    }
    // Y las lejanas, que apenas son una mancha.
    for (let i = 0; i < chicas; i++) {
      const y = azar() * 1.7 - 0.95, a = azar() * TAU, r = Math.sqrt(Math.max(0, 1 - y * y));
      poner(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), (azar() * 8) | 0, 0.7 + azar() ** 3 * 2, azar() * TAU, 0.35 + azar() * 0.4, [0xffffff, 0xffe2c4, 0xcfe0ff][(azar() * 3) | 0]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("luz", new THREE.Float32BufferAttribute(luz, 3)); g.setIndex(ind);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: GALAXIA_VERT, fragmentShader: GALAXIA_FRAG, uniforms: { uMapa: { value: lamina } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.frustumCulled = false; m.renderOrder = -8;
    return m;
  }

  medir(px: number) { this.estrellas.uniforms.uPx.value = px; }
  actualizar(t: number, dt: number, camara: THREE.Camera, render: THREE.WebGLRenderer, quieto: boolean) {
    this.raiz.position.copy(camara.position); this.raiz.updateMatrixWorld();
    this.estrellas.uniforms.uTiempo.value = t;
    this.agujero.actualizar(t, dt, camara, render, quieto);
  }
  soltar() { this.agujero.soltar(); }
}

/**
 * Agujero negro decorativo. Cada rayo de luz se sigue paso a paso mientras la
 * gravedad lo curva, así que la sombra, el anillo de fotones y la parte trasera
 * del disco asomada por arriba salen solos. Es lo más caro de la escena: se
 * dibuja aparte, en una imagen chica, unas pocas veces por segundo y solo
 * cuando está a la vista.
 */
export class AgujeroNegro {
  readonly malla: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private lienzo: THREE.WebGLRenderTarget;
  private escena = new THREE.Scene();
  private camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  private falta = 0;
  /** En equipos muy lentos el agujero negro se dibuja una vez y queda quieto. */
  fijo = false;
  private vista = new THREE.Frustum();
  private bola = new THREE.Sphere();

  constructor(cielo: THREE.Texture, private bajo: boolean) {
    this.lienzo = new THREE.WebGLRenderTarget(bajo ? 256 : 640, bajo ? 256 : 640, { depthBuffer: false });
    this.mat = new THREE.ShaderMaterial({
      vertexShader: UV_VERT, fragmentShader: AGUJERO_FRAG, defines: { PASOS: bajo ? 90 : 150 }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { uCielo: { value: cielo }, uTiempo: { value: 0 }, uX: { value: new THREE.Vector3(1, 0, 0) }, uY: { value: new THREE.Vector3(0, 1, 0) }, uZ: { value: new THREE.Vector3(0, 0, 1) }, uCampo: { value: 0.1 } },
    });
    const plano = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); plano.frustumCulled = false; this.escena.add(plano);
    this.malla = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: AGUJERO_VER_FRAG, uniforms: { uMapa: { value: this.lienzo.texture } }, transparent: true, premultipliedAlpha: true, depthWrite: false }));
    this.malla.renderOrder = -7;
  }

  /** `dir`: hacia dónde queda. `arriba`: qué dirección es "arriba" en la pantalla. */
  colocar(dir: THREE.Vector3, arriba: THREE.Vector3, grados: number) {
    const m = this.malla, z = dir.clone().negate(), x = new THREE.Vector3().crossVectors(arriba, z).normalize(), y = new THREE.Vector3().crossVectors(z, x), t = Math.tan((grados / 2) * GRADO);
    m.position.copy(dir).multiplyScalar(570); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); m.scale.setScalar(1140 * t);
    const u = this.mat.uniforms; u.uX.value.copy(x); u.uY.value.copy(y); u.uZ.value.copy(z); u.uCampo.value = t;
    this.falta = 0;
  }

  actualizar(t: number, dt: number, camara: THREE.Camera, render: THREE.WebGLRenderer, quieto: boolean) {
    const m = this.malla;
    this.vista.setFromProjectionMatrix(matriz.multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse));
    m.visible = this.vista.intersectsSphere(this.bola.set(m.getWorldPosition(this.bola.center), m.scale.x * 0.6));
    this.falta -= dt;
    if (!m.visible || this.falta > 0) return;
    this.falta = quieto || this.fijo ? Infinity : this.bajo ? 0.2 : 0.045;
    this.mat.uniforms.uTiempo.value = t;
    render.setRenderTarget(this.lienzo); render.render(this.escena, this.camara); render.setRenderTarget(null);
  }
  soltar() { this.lienzo.dispose(); this.mat.dispose(); }
}
const matriz = new THREE.Matrix4();
