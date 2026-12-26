// Makes a tune away from the page, so the show doesn't stutter while it does.
import { renderSong, renderTune } from './tunes'

self.onmessage = ({ data: { id } }) => {
  const { beat, intro, main } = id === 'song' ? renderSong() : renderTune(id)
  const parts = { intro: intro?.channels, main: main.channels }
  const buffers = [...new Set([...(parts.intro ?? []), ...parts.main].map((ch) => ch.buffer))]
  self.postMessage({ id, beat, ...parts }, buffers)
}
