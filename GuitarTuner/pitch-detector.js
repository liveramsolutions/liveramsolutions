class GuitarPitchDetector {
  constructor(onPitchDetected) {
    this.onPitchDetected = onPitchDetected;
    this.audioContext = null;
    this.analyser = null;
    this.mediaStream = null;
    this.buffer = null;
    this.rafId = null;
    this.isRunning = false;
  }

  async start() {
    if (this.isRunning) return;

    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    });

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.audioContext = new AudioCtx();
    const source = this.audioContext.createMediaStreamSource(this.mediaStream);

    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 4096;
    this.buffer = new Float32Array(this.analyser.fftSize);

    source.connect(this.analyser);
    await this.audioContext.resume();
    this.isRunning = true;
    this.lastRun = 0;
    this.loop();
  }

  stop() {
    this.isRunning = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
  }

  loop() {
    if (!this.isRunning) return;
    const now = performance.now();
    if (now - this.lastRun >= 50) {
      this.lastRun = now;
      this.analyser.getFloatTimeDomainData(this.buffer);
      this.onPitchDetected(this.autoCorrelate(this.buffer, this.audioContext.sampleRate));
    }
    this.rafId = requestAnimationFrame(() => this.loop());
  }

  autoCorrelate(buf,sampleRate){
    let rms = 0;
    for (const v of buf) rms += v * v;
    if (Math.sqrt(rms / buf.length) < 0.012) return -1;

    const maxLag = Math.floor(sampleRate / 60);
    const minLag = Math.floor(sampleRate / 1000);
    const win = buf.length - maxLag - 1;
    const diff = new Float32Array(maxLag + 2);
    let sum = 0;
    diff[0] = 1;
    for (let lag = 1; lag <= maxLag + 1; lag++) {
      let s = 0;
      for (let i = 0; i < win; i++) {
        const delta = buf[i] - buf[i + lag];
        s += delta * delta;
      }
      sum += s;
      diff[lag] = sum ? (s * lag) / sum : 1;
    }

    let lag = minLag;
    while (lag <= maxLag && diff[lag] >= 0.15) lag++;
    if (lag > maxLag) return -1;
    while (lag < maxLag && diff[lag + 1] < diff[lag]) lag++;

    const x1 = diff[lag - 1], x2 = diff[lag], x3 = diff[lag + 1];
    const curve = x1 + x3 - 2 * x2;
    return sampleRate / (curve ? lag + (x1 - x3) / (2 * curve) : lag);
}
}
