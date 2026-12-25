// Runs the neural voice off the page's own thread, so the show doesn't stutter
// while a line is being prepared.
import { KokoroTTS } from 'kokoro-js'

let tts = null
let last = Promise.resolve()

self.onmessage = ({ data }) => {
  // One at a time: the model can't take two lines at once.
  last = last.then(async () => {
    try {
      if (data.load) {
        tts = await KokoroTTS.from_pretrained(data.load, {
          dtype: 'q8', device: 'wasm',
          // Many small files are reported too, each from 0 to 100.
          progress_callback: (p) => { if (p?.progress != null && /\.onnx$/.test(p.file ?? '')) self.postMessage({ progress: p.progress }) },
        })
        self.postMessage({ id: data.id })
        return
      }
      const audio = await tts.generate(data.text, { voice: data.voice, speed: data.speed })
      const pcm = (audio.audio ?? audio.data).slice()
      self.postMessage({ id: data.id, pcm, rate: audio.sampling_rate }, [pcm.buffer])
    } catch (e) {
      self.postMessage({ id: data.id, error: String(e) })
    }
  })
}
