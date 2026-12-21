import * as THREE from "three";
import { destello } from "./astros";

/** La nave. Mide cerca de 2 unidades de largo y apunta hacia +Z. */
export class Nave {
  readonly raiz = new THREE.Group();
  /** El modelo va aparte para poder ladearlo sin tocar el rumbo. */
  private casco = new THREE.Group();
  private llamas: THREE.Mesh<THREE.ConeGeometry, THREE.MeshBasicMaterial>[] = [];
  private brillos: THREE.Sprite[] = [];
  private previa = new THREE.Vector3();
  private rumbo = new THREE.Vector3(0, 0, 1);
  private ladeo = 0;
  /** 0 a 1: qué tan fuerte van los motores. */
  empuje = 0.2;

  constructor() {
    const blanco = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, metalness: 0.35, roughness: 0.42 });
    const oscuro = new THREE.MeshStandardMaterial({ color: 0x2b3038, metalness: 0.5, roughness: 0.5 });
    const naranja = new THREE.MeshStandardMaterial({ color: 0xd9632a, metalness: 0.2, roughness: 0.5 });
    const vidrio = new THREE.MeshStandardMaterial({ color: 0x0c1a2a, metalness: 0.6, roughness: 0.12, emissive: 0x2a5f8a, emissiveIntensity: 0.35 });
    const fuego = texturaLlama();
    const pieza = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const malla = new THREE.Mesh(g, m);
      malla.position.set(x, y, z);
      this.casco.add(malla);
      return malla;
    };

    // Fuselaje: un perfil girado y aplastado, con el morro en +Z.
    const perfil = [[0, 1.12], [0.05, 1.08], [0.12, 0.92], [0.19, 0.62], [0.235, 0.2], [0.24, -0.3], [0.21, -0.68], [0.15, -0.82], [0, -0.82]];
    const cuerpo = pieza(new THREE.LatheGeometry(perfil.reverse().map(([r, z]) => new THREE.Vector2(r, z)), 28), blanco);
    cuerpo.rotation.x = Math.PI / 2;
    cuerpo.scale.set(1.15, 1, 0.82);

    const cabina = pieza(new THREE.SphereGeometry(0.15, 22, 14), vidrio, 0, 0.12, 0.46);
    cabina.scale.set(0.82, 0.72, 1.9);
    pieza(new THREE.TorusGeometry(0.222, 0.014, 8, 36), naranja, 0, 0, 0.16).scale.set(1.15, 0.82, 1);
    pieza(new THREE.BoxGeometry(0.16, 0.05, 0.74), oscuro, 0, 0.185, -0.36);

    // Alas en flecha, con punta naranja.
    const ala = (lado: number) => {
      const f = new THREE.Shape([[0.16, 0.34], [0.98, -0.5], [0.98, -0.74], [0.16, -0.62]].map(([x, z]) => new THREE.Vector2(x * lado, z)));
      const p = new THREE.Shape([[0.86, -0.38], [1.0, -0.52], [1.0, -0.78], [0.86, -0.74]].map(([x, z]) => new THREE.Vector2(x * lado, z)));
      const corte = { depth: 0.028, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 };
      for (const [forma, mat, y] of [[f, blanco, -0.02], [p, naranja, -0.014]] as const) {
        const m = pieza(new THREE.ExtrudeGeometry(forma, corte), mat, 0, y, 0);
        m.rotation.x = Math.PI / 2;
        m.rotation.y = -lado * 0.06;
      }
    };
    ala(1); ala(-1);

    const cola = pieza(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.3, 0.12], [-0.82, 0.52], [-0.94, 0.52], [-0.8, 0.1]].map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.022, bevelEnabled: false }), blanco, 0.011);
    cola.rotation.y = -Math.PI / 2;

    for (const x of [-0.3, 0.3]) {
      const motor = pieza(new THREE.CylinderGeometry(0.1, 0.085, 0.62, 20), oscuro, x, -0.03, -0.55);
      motor.rotation.x = Math.PI / 2;
      const toma = pieza(new THREE.TorusGeometry(0.095, 0.016, 8, 24), blanco, x, -0.03, -0.24);
      toma.rotation.x = 0;
      const llama = pieza(new THREE.ConeGeometry(0.078, 1, 18, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0x9ad2ff, map: fuego, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), x, -0.03, -0.85) as (typeof this.llamas)[number];
      llama.rotation.x = -Math.PI / 2;
      this.llamas.push(llama);
      const b = destello(0x8fd0ff, 0.6);
      b.position.set(x, -0.03, -0.92);
      this.casco.add(b);
      this.brillos.push(b);
    }
    this.raiz.add(this.casco);
  }

  /** Coloca la nave; el rumbo y el ladeo salen solos de hacia dónde se mueve. */
  mover(p: THREE.Vector3, dt: number, t: number) {
    const paso = vec.copy(p).sub(this.previa);
    const largo = paso.length();
    if (largo > 1e-5 && largo < 60) {
      paso.divideScalar(largo);
      const giro = this.rumbo.x * paso.z - this.rumbo.z * paso.x;
      this.ladeo += (THREE.MathUtils.clamp((giro / Math.max(dt, 0.001)) * 0.55, -1, 1) - this.ladeo) * Math.min(1, dt * 3);
      this.rumbo.lerp(paso, Math.min(1, dt * 7)).normalize();
    }
    this.previa.copy(p);
    this.raiz.position.copy(p);
    this.raiz.lookAt(vec.copy(p).add(this.rumbo));
    this.casco.rotation.z = this.ladeo;

    const f = this.empuje * (0.9 + 0.1 * Math.sin(t * 47) + 0.06 * Math.sin(t * 83));
    this.llamas.forEach((l) => l.scale.set(0.8 + f * 0.4, 0.22 + f * 1.5, 0.8 + f * 0.4));
    this.brillos.forEach((b) => b.scale.setScalar(0.42 + f * 0.85));
  }

  /** Evita que un salto de posición se lea como un giro brusco. */
  saltar(p: THREE.Vector3) {
    this.previa.copy(p);
  }
}

/** La llama se apaga hacia la punta. */
function texturaLlama() {
  const c = document.createElement("canvas"); c.width = 4; c.height = 64;
  const g = c.getContext("2d")!, d = g.createLinearGradient(0, 64, 0, 0);
  d.addColorStop(0, "rgba(255,255,255,1)"); d.addColorStop(0.25, "rgba(190,225,255,.7)"); d.addColorStop(1, "rgba(90,150,255,0)");
  g.fillStyle = d; g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
}

const vec = new THREE.Vector3();
