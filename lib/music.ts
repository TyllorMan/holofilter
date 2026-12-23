export class Soundtrack {
  private context = new AudioContext();
  private output = this.context.createGain();
  private cache = new Map<string, AudioBuffer>();
  private current?: { source: AudioBufferSourceNode; gain: GainNode };
  private request = 0;

  constructor() {
    this.output.connect(this.context.destination);
  }

  resume() { return this.context.resume(); }

  volume(value: number) {
    this.output.gain.setTargetAtTime(value, this.context.currentTime, .04);
  }

  private fadeOut() {
    if (!this.current) return;
    const { source, gain } = this.current;
    const now = this.context.currentTime;
    gain.gain.setTargetAtTime(0, now, .12);
    source.stop(now + .65);
    this.current = undefined;
  }

  async play(id: string | null) {
    const request = ++this.request;
    this.fadeOut();
    if (!id) return;
    const ctx = this.context;
    let buffer = this.cache.get(id);
    if (!buffer) {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/music/${id}.mp3`);
      if (!res.ok) throw new Error("Faixa indisponível");
      buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      // Cada faixa decodificada ocupa cerca de 8 MB em estéreo.
      if (this.cache.size >= 4) {
        const oldest = this.cache.keys().next().value;
        if (oldest) this.cache.delete(oldest);
      }
      this.cache.set(id, buffer);
    }
    if (request !== this.request) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain).connect(this.output);
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, ctx.currentTime, .16);
    source.start();
    this.current = { source, gain };
  }

  dispose() {
    this.request++;
    void this.context.close();
  }
}
