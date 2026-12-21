// Recorrido en video por la pirámide olfativa (técnica scroll-world).
// Escenas generadas con Higgsfield: imágenes con gpt_image_2 y tomas de cámara con Kling 3.0.

export type WorldScene = {
  id: string
  label: string
  lead: string
  word: string
  body: string
  examples?: string
  still: string
  clip: string
  // 1176x780 desde los originales, un cuadro completo cada 8 y sin cuadros B: la pinta FrameScrubber en celulares.
  clipFrames: string
}

export const WORLD_SCENES: WorldScene[] = [
  {
    id: 'salida',
    label: 'Salida',
    lead: 'Nota de',
    word: 'Salida',
    body: 'Cítricos y especias que sientes al rociar. Son la primera impresión y se despiden en minutos.',
    examples: 'Bergamota, limón, pimienta rosa',
    still: '/perfume/salida.webp',
    clip: '/perfume/vid/salida.mp4',
    clipFrames: '/perfume/vid/salida-p.mp4',
  },
  {
    id: 'corazon',
    label: 'Corazón',
    lead: 'Nota de',
    word: 'Corazón',
    body: 'Aparece cuando la salida se va. Flores y especias que le dan personalidad durante horas.',
    examples: 'Jazmín, rosa, lavanda',
    still: '/perfume/corazon.webp',
    clip: '/perfume/vid/corazon.mp4',
    clipFrames: '/perfume/vid/corazon-p.mp4',
  },
  {
    id: 'base',
    label: 'Base',
    lead: 'Nota de',
    word: 'Base',
    body: 'Maderas, vainilla y ámbar. Fijan el aroma y son lo que queda en tu piel al final del día.',
    examples: 'Sándalo, vainilla, ámbar',
    still: '/perfume/base.webp',
    clip: '/perfume/vid/base.mp4',
    clipFrames: '/perfume/vid/base-p.mp4',
  },
  {
    id: 'atelier',
    label: 'Atelier',
    lead: 'Así nace',
    word: 'Tu perfume',
    body: 'Salida, corazón y base se combinan en una sola fragancia.',
    still: '/perfume/atelier.webp',
    clip: '/perfume/vid/atelier.mp4',
    clipFrames: '/perfume/vid/atelier-p.mp4',
  },
]

// Vuelos entre escenas. Si alguno falta (null), las dos escenas se funden directamente.
export const WORLD_CONNECTORS: (string | null)[] = ['/perfume/vid/conn1.mp4', '/perfume/vid/conn2.mp4', '/perfume/vid/conn3.mp4']
export const WORLD_CONNECTORS_FRAMES: (string | null)[] = ['/perfume/vid/conn1-p.mp4', '/perfume/vid/conn2-p.mp4', '/perfume/vid/conn3-p.mp4']
