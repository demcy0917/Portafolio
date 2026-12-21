/*
  Pinta cualquier cuadro de un clip H.264 al instante, sin pedirle al <video> que salte.

  En iPhone cada `video.currentTime = t` tarda ~100 ms (medido en un iPhone real: ~10 cuadros por
  segundo), así que el recorrido con scroll se veía a saltos y atrasado. Aquí el clip se descarga
  entero, se leen sus cuadros del MP4 y se decodifica solo el que toca con WebCodecs.

  Los clips llevan un cuadro completo cada 8 y ningún cuadro B (ffmpeg -bf 0 -x264-params keyint=8):
  para pintar el cuadro t se decodifica desde el completo anterior. Al avanzar con el scroll se
  sigue desde el último decodificado, así que normalmente es un solo cuadro.
*/

type Sample = { offset: number; size: number; key: boolean }

export type Mp4Track = {
  codec: string
  description: Uint8Array
  width: number
  height: number
  samples: Sample[]
  data: Uint8Array
}

export function framesSupported() {
  return typeof window !== 'undefined' && 'VideoDecoder' in window && 'EncodedVideoChunk' in window
}

function configFor(track: Mp4Track): VideoDecoderConfig {
  return {
    codec: track.codec,
    description: track.description,
    codedWidth: track.width,
    codedHeight: track.height,
    optimizeForLatency: true,
  }
}

export async function canDecode(track: Mp4Track) {
  try {
    return (await VideoDecoder.isConfigSupported(configFor(track))).supported === true
  } catch {
    return false
  }
}

// Lector mínimo de MP4: solo la primera pista de video H.264 (avc1), que es lo que generamos.
export function parseMp4(buffer: ArrayBuffer): Mp4Track | null {
  const data = new Uint8Array(buffer)
  const view = new DataView(buffer)
  const type = (at: number) => String.fromCharCode(data[at], data[at + 1], data[at + 2], data[at + 3])

  // Recorre las cajas hijas de [start, end) y devuelve la primera del tipo pedido.
  const find = (start: number, end: number, wanted: string): { start: number; end: number } | null => {
    let at = start
    while (at + 8 <= end) {
      let size = view.getUint32(at)
      let header = 8
      if (size === 1) {
        size = Number(view.getBigUint64(at + 8))
        header = 16
      } else if (size === 0) {
        size = end - at
      }
      if (size < header) return null
      if (type(at + 4) === wanted) return { start: at + header, end: at + size }
      at += size
    }
    return null
  }
  const path = (start: number, end: number, names: string[]) => {
    let box: { start: number; end: number } | null = { start, end }
    for (const name of names) {
      box = box && find(box.start, box.end, name)
    }
    return box
  }

  const moov = find(0, data.length, 'moov')
  if (!moov) return null
  // Primera pista con descripción avc1.
  let at = moov.start
  while (at < moov.end) {
    const trak = find(at, moov.end, 'trak')
    if (!trak) return null
    at = trak.end
    const stbl = path(trak.start, trak.end, ['mdia', 'minf', 'stbl'])
    if (!stbl) continue
    const stsd = find(stbl.start, stbl.end, 'stsd')
    if (!stsd) continue
    const entry = stsd.start + 8 // versión/flags + número de entradas
    if (type(entry + 4) !== 'avc1') continue
    const width = view.getUint16(entry + 8 + 24)
    const height = view.getUint16(entry + 8 + 26)
    const entryEnd = entry + view.getUint32(entry)
    const avcC = find(entry + 8 + 78, entryEnd, 'avcC')
    if (!avcC) continue
    const description = data.slice(avcC.start, avcC.end)
    const hex = (n: number) => n.toString(16).padStart(2, '0')
    const codec = `avc1.${hex(description[1])}${hex(description[2])}${hex(description[3])}`

    const stsz = find(stbl.start, stbl.end, 'stsz')
    const stsc = find(stbl.start, stbl.end, 'stsc')
    const stco = find(stbl.start, stbl.end, 'stco')
    const co64 = stco ? null : find(stbl.start, stbl.end, 'co64')
    if (!stsz || !stsc || !(stco || co64)) continue

    const fixed = view.getUint32(stsz.start + 4)
    const count = view.getUint32(stsz.start + 8)
    const sizes = Array.from({ length: count }, (_, i) => fixed || view.getUint32(stsz.start + 12 + i * 4))

    const chunkBox = (stco ?? co64)!
    const chunkCount = view.getUint32(chunkBox.start + 4)
    const chunkOffset = (i: number) =>
      stco ? view.getUint32(chunkBox.start + 8 + i * 4) : Number(view.getBigUint64(chunkBox.start + 8 + i * 8))

    const runs = Array.from({ length: view.getUint32(stsc.start + 4) }, (_, i) => ({
      first: view.getUint32(stsc.start + 8 + i * 12) - 1,
      perChunk: view.getUint32(stsc.start + 8 + i * 12 + 4),
    }))

    // stss lista los cuadros completos (numerados desde 1). Sin stss, todos lo son.
    const stss = find(stbl.start, stbl.end, 'stss')
    const keys = stss
      ? new Set(Array.from({ length: view.getUint32(stss.start + 4) }, (_, i) => view.getUint32(stss.start + 8 + i * 4) - 1))
      : null

    const samples: Sample[] = []
    let run = 0
    for (let chunk = 0; chunk < chunkCount && samples.length < count; chunk++) {
      while (run + 1 < runs.length && runs[run + 1].first <= chunk) run++
      let offset = chunkOffset(chunk)
      for (let k = 0; k < runs[run].perChunk && samples.length < count; k++) {
        const size = sizes[samples.length]
        samples.push({ offset, size, key: keys ? keys.has(samples.length) : true })
        offset += size
      }
    }
    if (!samples.length || !samples[0].key || samples.some((s) => s.offset + s.size > data.length)) return null
    return { codec, description, width, height, samples, data }
  }
  return null
}

export class FrameScrubber {
  private decoder: VideoDecoder | null = null
  private busy = false
  private wanted = -1
  private ctx: CanvasRenderingContext2D | null
  private track: Mp4Track
  private onFirstFrame: () => void
  private keyBefore: number[]
  // Último cuadro entregado al decodificador: su estado permite seguir con el siguiente.
  private fed = -1
  private needKey = true
  // Si el decodificador no suelta los cuadros hasta un flush(), se hace flush cada vez.
  private flushEach = false
  private drawAt = -1
  private waiter: { index: number; resolve: (got: boolean) => void } | null = null
  shown = -1
  failed = false

  constructor(track: Mp4Track, canvas: HTMLCanvasElement, onFirstFrame: () => void) {
    this.track = track
    this.onFirstFrame = onFirstFrame
    canvas.width = track.width
    canvas.height = track.height
    this.ctx = canvas.getContext('2d')
    let last = 0
    this.keyBefore = track.samples.map((s, i) => (s.key ? (last = i) : last))
  }

  get count() {
    return this.track.samples.length
  }

  get idle() {
    return !this.busy
  }

  // Pide un cuadro (0…count-1). Si hay uno decodificándose, solo se pinta el último pedido.
  show(index: number) {
    this.wanted = Math.min(this.count - 1, Math.max(0, index))
    if (!this.busy && this.wanted !== this.shown && !this.failed) void this.pump()
  }

  // Suelta el decodificador (el lienzo conserva el último cuadro). Se vuelve a abrir solo al pedir otro.
  close() {
    if (this.decoder && this.decoder.state !== 'closed') this.decoder.close()
    this.decoder = null
    this.fed = -1
    this.needKey = true
    this.waiter?.resolve(false)
    this.waiter = null
  }

  private open() {
    const decoder = new VideoDecoder({
      output: (frame) => {
        const index = Math.round(frame.timestamp / 1000)
        if (index === this.drawAt) this.ctx?.drawImage(frame, 0, 0, this.track.width, this.track.height)
        frame.close()
        if (this.waiter?.index === index) {
          this.waiter.resolve(true)
          this.waiter = null
        }
      },
      error: () => {
        this.failed = true
      },
    })
    decoder.configure(configFor(this.track))
    this.decoder = decoder
    this.fed = -1
    this.needKey = true
  }

  // Espera a que salga el cuadro `index` sin flush; false si no salió a tiempo.
  private waitFor(index: number, ms: number) {
    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        if (this.waiter?.index === index) this.waiter = null
        resolve(false)
      }, ms)
      this.waiter = {
        index,
        resolve: (got) => {
          clearTimeout(timer)
          resolve(got)
        },
      }
    })
  }

  private async pump() {
    this.busy = true
    try {
      while (this.wanted !== this.shown && !this.failed) {
        const target = this.wanted
        if (!this.decoder) this.open()
        const decoder = this.decoder!
        const key = this.keyBefore[target]
        const start = !this.needKey && this.fed >= key && this.fed < target ? this.fed + 1 : key
        this.drawAt = target
        const outputs = this.flushEach ? null : this.waitFor(target, 250)
        for (let i = start; i <= target; i++) {
          const sample = this.track.samples[i]
          decoder.decode(
            new EncodedVideoChunk({
              type: sample.key ? 'key' : 'delta',
              timestamp: i * 1000,
              data: this.track.data.subarray(sample.offset, sample.offset + sample.size),
            }),
          )
        }
        this.fed = target
        this.needKey = false
        if (!outputs || !(await outputs)) {
          if (this.decoder !== decoder) return // se cerró mientras esperaba
          if (outputs) this.flushEach = true
          await decoder.flush()
          this.needKey = true // después de flush() WebCodecs exige un cuadro completo
        }
        const first = this.shown < 0
        this.shown = target
        if (first) this.onFirstFrame()
      }
    } catch {
      // Se cerró mientras decodificaba (salió de pantalla): el próximo pedido lo reabre.
      if (this.decoder?.state === 'closed') this.close()
    } finally {
      this.busy = false
    }
  }
}
