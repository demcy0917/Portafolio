import { AnimatePresence, motion, useInView, useReducedMotion, useScroll } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { WORLD_CONNECTORS, WORLD_CONNECTORS_FRAMES, WORLD_SCENES, type WorldScene } from './mundo'
import { canDecode, FrameScrubber, framesSupported, parseMp4, type Mp4Track } from './frameScrubber'

const EASE_FLUID = [0.32, 0.72, 0, 1] as const

/*
  Vuelo en video controlado por el scroll (adaptación del motor de scroll-world a React).
  La cadena es: toma de la escena 1, vuelo a la 2, toma de la 2, ... El scroll fija el
  currentTime de cada clip; los extremos de cada vuelo son fotogramas reales de las tomas
  vecinas, así que las uniones no saltan. Los clips se cargan como Blob (siempre se pueden
  adelantar y retroceder, aunque el hosting no soporte byte ranges).

  En celulares con WebCodecs no se usa el <video>: Safari en iPhone tarda ~100 ms por salto y el
  recorrido se veía a saltos. Ahí se descarga una versión con todos los cuadros completos y
  FrameScrubber pinta en un <canvas> el cuadro que toca. Si algo falla, vuelve al <video>.
*/

const DIVE_W = 1.3 // alto de scroll (en pantallas) por toma
const CONN_W = 0.8 // ...por vuelo entre escenas
const LAST_W = 1.7 // la última escena se queda más para sostener el botón
const CROSSFADE = 0.12

type Segment = {
  kind: 'dive' | 'conn'
  si: number
  clip: string
  clipFrames: string | null
  still: string
  w: number
  linger: number
  start: number
  end: number
}

function buildSegments(): Segment[] {
  const out: Segment[] = []
  let off = 0
  WORLD_SCENES.forEach((scene, i) => {
    const last = i === WORLD_SCENES.length - 1
    const w = last ? LAST_W : DIVE_W
    out.push({
      kind: 'dive',
      si: i,
      clip: scene.clip,
      clipFrames: scene.clipFrames,
      still: scene.still,
      w,
      linger: last ? 0.4 : 0.25,
      start: off,
      end: off + w,
    })
    off += w
    const conn = WORLD_CONNECTORS[i]
    if (!last && conn) {
      out.push({
        kind: 'conn',
        si: i,
        clip: conn,
        clipFrames: WORLD_CONNECTORS_FRAMES[i],
        still: WORLD_SCENES[i + 1].still,
        w: CONN_W,
        linger: 0,
        start: off,
        end: off + CONN_W,
      })
      off += CONN_W
    }
  })
  return out
}

const SEGMENTS = buildSegments()
const TOTAL_W = SEGMENTS[SEGMENTS.length - 1].end

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (x: number) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
// La cámara se asienta a mitad de escena (donde el texto está a pleno) sin tocar los extremos.
const lingerEase = (x: number, l: number) => {
  const c = x - 0.5
  return (1 - l) * x + l * (4 * c * c * c + 0.5)
}

export function Recorrido() {
  const reduce = useReducedMotion()
  return reduce ? <WorldStatic /> : <WorldScrub />
}

type SegState = {
  loading: boolean
  ready: boolean
  cur: number
  target: number
  visible: boolean
  track: Mp4Track | null
  buffer: ArrayBuffer | null
}

function WorldScrub() {
  const ref = useRef<HTMLElement>(null)
  const segments = SEGMENTS
  const totalW = TOTAL_W
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const inView = useInView(ref, { margin: '200px 0px' })
  const [active, setActive] = useState(0)
  const [sources, setSources] = useState<(string | null)[]>(() => segments.map(() => null))
  const [framed, setFramed] = useState<boolean[]>(() => segments.map(() => false))
  const canvasEls = useRef<(HTMLCanvasElement | null)[]>([])
  const scrubbers = useRef<(FrameScrubber | null)[]>([])
  const sceneEls = useRef<(HTMLDivElement | null)[]>([])
  const stillEls = useRef<(HTMLImageElement | null)[]>([])
  const videoEls = useRef<(HTMLVideoElement | null)[]>([])
  const state = useRef<SegState[]>(
    segments.map(() => ({ loading: false, ready: false, cur: 0, target: 0, visible: false, track: null, buffer: null })),
  )
  const activeRef = useRef(0)

  // Libera los Blob y los decodificadores al desmontar.
  const blobUrls = useRef<string[]>([])
  useEffect(
    () => () => {
      blobUrls.current.forEach((url) => URL.revokeObjectURL(url))
      scrubbers.current.forEach((sc) => sc?.close())
    },
    [],
  )

  useEffect(() => {
    if (!inView) return
    const mobile = window.matchMedia('(max-width: 860px), (hover: none) and (pointer: coarse)').matches
    const eps = mobile ? 0.02 : 0.008
    // En celular se empieza a descargar antes: con Wi-Fi normal cada clip tarda unos segundos.
    const ahead = mobile ? 2.6 : 1.6
    let frame = 0

    const showVideo = (i: number, blob: Blob) => {
      const url = URL.createObjectURL(blob)
      blobUrls.current.push(url)
      setSources((prev) => prev.map((s, k) => (k === i ? url : s)))
    }
    const setFramedAt = (i: number, on: boolean) => setFramed((prev) => prev.map((f, k) => (k === i ? on : f)))

    const load = (i: number) => {
      const st = state.current[i]
      if (st.loading) return
      st.loading = true
      const seg = segments[i]
      const frames = mobile && seg.clipFrames && framesSupported() ? seg.clipFrames : null
      fetch(frames || seg.clip)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then(async (buffer) => {
          const track = frames ? parseMp4(buffer) : null
          const ok = track ? await canDecode(track) : false
          if (track && ok) {
            st.track = track
            st.buffer = buffer
            setFramedAt(i, true)
          } else {
            showVideo(i, new Blob([buffer], { type: 'video/mp4' }))
          }
        })
        .catch(() => {
          // Sin clip: la imagen fija hace de escena.
        })
    }

    const tick = () => {
      const y = scrollYProgress.get() * totalW
      let current = 0
      segments.forEach((seg, i) => {
        if (y >= seg.start) current = i
        if (y > seg.start - ahead && y < seg.end + 1.6) load(i)
        const st = state.current[i]
        const local = clamp((y - seg.start) / (seg.end - seg.start))
        st.target = seg.linger ? lingerEase(local, seg.linger) : local
        const outside = y < seg.start ? seg.start - y : y > seg.end ? y - seg.end : 0
        const op = smooth(1 - outside / CROSSFADE)
        st.visible = op > 0.001
        const el = sceneEls.current[i]
        if (el) {
          el.style.opacity = String(op)
          el.style.zIndex = String(i === current ? 20 : 10 + Math.round(op * 5))
        }
        const img = stillEls.current[i]
        if (img && !st.ready) img.style.transform = `scale(${(1.03 + local * 0.14).toFixed(3)})`

        // Celular con WebCodecs: el cuadro se pinta en el lienzo, sin esperar al <video>.
        const canvas = canvasEls.current[i]
        let sc = scrubbers.current[i]
        if (!sc && st.track && canvas) {
          sc = scrubbers.current[i] = new FrameScrubber(st.track, canvas, () => stillEls.current[i]?.style.setProperty('opacity', '0'))
          st.ready = true
        }
        if (sc?.failed && st.buffer) {
          // El decodificador falló: este clip vuelve al <video>.
          sc.close()
          scrubbers.current[i] = null
          sc = null
          st.track = null
          st.ready = false
          stillEls.current[i]?.style.setProperty('opacity', '1')
          setFramedAt(i, false)
          showVideo(i, new Blob([st.buffer], { type: 'video/mp4' }))
          st.buffer = null
        }
        if (sc) {
          const near = y > seg.start - 0.4 && y < seg.end + 0.4
          if (near) {
            st.cur += (st.target - st.cur) * 0.18
            sc.show(Math.round(clamp(st.cur) * (sc.count - 1)))
          } else if (sc.shown < 0) {
            // Deja listo el cuadro de entrada aunque la escena aún esté lejos.
            st.cur = st.target
            sc.show(Math.round(st.cur * (sc.count - 1)))
          } else if (sc.idle) {
            sc.close()
          }
        }

        // Nunca pide un nuevo cuadro mientras el decodificador sigue buscando el anterior.
        const video = videoEls.current[i]
        if (video && st.ready && !video.seeking && (st.visible || Math.abs(st.cur - st.target) > 0.002)) {
          st.cur += (st.target - st.cur) * 0.18
          const t = clamp(st.cur, 0, 0.999) * (video.duration || 1)
          if (Math.abs(video.currentTime - t) > eps) {
            try {
              video.currentTime = t
            } catch {
              // El clip aún no admite búsquedas.
            }
          }
        }
      })

      const seg = segments[current]
      const local = clamp((y - seg.start) / (seg.end - seg.start))
      const near = seg.kind === 'dive' ? seg.si : local > 0.5 ? seg.si + 1 : seg.si
      if (near !== activeRef.current) {
        activeRef.current = near
        setActive(near)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)

    // iOS no pinta un video silenciado que nunca se reprodujo: se "despierta" con el primer toque.
    const prime = () => {
      if (!mobile) return
      videoEls.current.forEach((v) => {
        if (!v) return
        v.play()
          .then(() => v.pause())
          .catch(() => {})
      })
    }
    window.addEventListener('pointerdown', prime, { once: true, passive: true })

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointerdown', prime)
    }
  }, [inView, scrollYProgress, segments, totalW])

  const jumpTo = (sceneIndex: number) => {
    const section = ref.current
    if (!section) return
    const seg = segments.find((s) => s.kind === 'dive' && s.si === sceneIndex)!
    const top = section.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: top + (seg.start + seg.w * 0.5) * window.innerHeight, behavior: 'smooth' })
  }

  const scene = WORLD_SCENES[active]

  return (
    <section ref={ref} style={{ height: `${(totalW + 1) * 100}vh` }} className="relative" aria-label="Recorrido por las notas">
      <div className="sticky top-0 flex h-[100dvh] flex-col overflow-hidden">
        <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-4 px-4 pt-20 pb-4 md:gap-6 md:px-8 md:pb-8">
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-3xl bg-[#f8f0e1]">
            {segments.map((seg, i) => (
              <div
                key={`${seg.kind}-${seg.si}`}
                ref={(el) => {
                  sceneEls.current[i] = el
                }}
                className="absolute inset-0 opacity-0"
              >
                <img
                  ref={(el) => {
                    stillEls.current[i] = el
                  }}
                  src={seg.still}
                  alt=""
                  decoding="async"
                  loading={i < 2 ? 'eager' : 'lazy'}
                  className="absolute inset-0 size-full object-cover"
                />
                {framed[i] ? (
                  <canvas
                    ref={(el) => {
                      canvasEls.current[i] = el
                    }}
                    className="absolute inset-0 size-full object-cover"
                  />
                ) : (
                  sources[i] && (
                    <video
                      ref={(el) => {
                        videoEls.current[i] = el
                      }}
                      src={sources[i]!}
                      muted
                      playsInline
                      preload="auto"
                      onLoadedMetadata={() => {
                        state.current[i].ready = true
                      }}
                      onLoadedData={(e) => e.currentTarget.pause()}
                      // Oculta la imagen recién cuando el video pintó un cuadro real.
                      onSeeked={() => {
                        stillEls.current[i]?.style.setProperty('opacity', '0')
                      }}
                      className="absolute inset-0 size-full object-cover"
                    />
                  )
                )}
              </div>
            ))}
          </div>

          <div className="grid shrink-0 grid-cols-1 gap-3 lg:grid-cols-12 lg:items-end lg:gap-8">
            <div className="h-60 sm:h-40 lg:col-span-8 lg:h-32">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={scene.id}
                  initial={{ opacity: 0, y: 16, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -12, filter: 'blur(6px)' }}
                  transition={{ duration: 0.5, ease: EASE_FLUID }}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-8"
                >
                  <div>
                    <p className="fuente-perfume text-xl font-medium text-[#64634a] md:text-2xl">{scene.lead}</p>
                    <h2 className="fuente-perfume text-5xl font-semibold text-[#855a1f] md:text-6xl">{scene.word}</h2>
                  </div>
                  <SceneText scene={scene} />
                </motion.div>
              </AnimatePresence>
            </div>

            <nav
              aria-label="Escenas del recorrido"
              className="flex w-max gap-1 rounded-full border border-[#53523430] p-1 lg:col-span-4 lg:justify-self-end"
            >
              {WORLD_SCENES.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => jumpTo(i)}
                  aria-current={active === i ? 'step' : undefined}
                  className="relative rounded-full px-3 py-2 text-sm font-medium text-[#64634a] transition-colors duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] hover:text-[#36351f] aria-[current]:text-[#f4f0e4] md:px-4"
                >
                  {active === i && (
                    <motion.span
                      layoutId="world-pill"
                      className="absolute inset-0 rounded-full bg-[#535234]"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span className="relative">{s.label}</span>
                </button>
              ))}
            </nav>
          </div>
        </div>
      </div>
    </section>
  )
}

function SceneText({ scene }: { scene: WorldScene }) {
  return (
    <div className="sm:pb-2">
      <p className="text-base text-[#64634a]">{scene.body}</p>
      {scene.examples && (
        <p className="mt-2 text-sm text-[#36351f]">
          <span className="font-semibold">Por ejemplo:</span> {scene.examples}
        </p>
      )}
    </div>
  )
}

// Sin movimiento: las cuatro escenas como imágenes fijas.
function WorldStatic() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 md:px-8" aria-label="Recorrido por las notas">
      <h2 className="max-w-2xl fuente-perfume text-5xl font-medium text-[#36351f] md:text-6xl">Todo perfume se vive en tres tiempos</h2>
      <div className="mt-12 grid grid-cols-1 gap-12 md:grid-cols-2">
        {WORLD_SCENES.map((scene) => (
          <div key={scene.id}>
            <img src={scene.still} alt="" className="aspect-[3/2] w-full rounded-3xl bg-[#f8f0e1] object-cover" loading="lazy" />
            <p className="mt-6 fuente-perfume text-xl font-medium text-[#64634a]">{scene.lead}</p>
            <h3 className="fuente-perfume text-4xl font-semibold text-[#855a1f]">{scene.word}</h3>
            <div className="mt-2">
              <SceneText scene={scene} />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
