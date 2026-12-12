class VoiceShifterEngine {
  async processBuffer(sourceBuffer, semitones = 6, brightnessDb = 4, tempo = 1.0) {
    const pitchRatio = Math.pow(2, semitones / 12);
    const sampleRate = sourceBuffer.sampleRate;
    const inputChannels = sourceBuffer.numberOfChannels;

    const effectiveRate = pitchRatio * tempo;
    const outputLength = Math.max(1, Math.floor(sourceBuffer.length / effectiveRate));
    const offlineCtx = new OfflineAudioContext(inputChannels, outputLength, sampleRate);

    const src = offlineCtx.createBufferSource();
    src.buffer = sourceBuffer;
    src.playbackRate.value = effectiveRate;

    const highPass = offlineCtx.createBiquadFilter();
    highPass.type = "highpass";
    highPass.frequency.value = 130;

    const highShelf = offlineCtx.createBiquadFilter();
    highShelf.type = "highshelf";
    highShelf.frequency.value = 1800;
    highShelf.gain.value = brightnessDb;

    src.connect(highPass);
    highPass.connect(highShelf);
    highShelf.connect(offlineCtx.destination);

    src.start(0);
    return await offlineCtx.startRendering();
  }

  bufferToWavBlob(audioBuffer) {
    const numChannels = audioBuffer.numberOfChannels;
    const sampleRate = audioBuffer.sampleRate;
    const format = 1;
    const bitDepth = 16;

    const samples = audioBuffer.length;
    const blockAlign = (numChannels * bitDepth) / 8;
    const byteRate = sampleRate * blockAlign;
    const dataSize = samples * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeString = (offset, str) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeString(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, format, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    writeString(36, "data");
    view.setUint32(40, dataSize, true);

    let offset = 44;
    for (let i = 0; i < samples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        let s = audioBuffer.getChannelData(ch)[i];
        s = Math.max(-1, Math.min(1, s));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
    }

    return new Blob([buffer], { type: "audio/wav" });
  }
}