class SignalCraftAudioEngine {
  // গানের কণ্ঠ/অডিও চিকন বা মোটা করার প্রসেসিং
  async editVoicePitch(sourceBuffer, semitones = 6, brightnessDb = 4, speed = 1.0) {
    const pitchRatio = Math.pow(2, semitones / 12);
    const effectiveRate = pitchRatio * speed;
    const outputLength = Math.max(1, Math.floor(sourceBuffer.length / effectiveRate));

    const offlineCtx = new OfflineAudioContext(
      sourceBuffer.numberOfChannels,
      outputLength,
      sourceBuffer.sampleRate
    );

    const src = offlineCtx.createBufferSource();
    src.buffer = sourceBuffer;
    src.playbackRate.value = effectiveRate;

    const highPass = offlineCtx.createBiquadFilter();
    highPass.type = "highpass";
    highPass.frequency.value = 135;

    const highShelf = offlineCtx.createBiquadFilter();
    highShelf.type = "highshelf";
    highShelf.frequency.value = 1850;
    highShelf.gain.value = brightnessDb;

    src.connect(highPass);
    highPass.connect(highShelf);
    highShelf.connect(offlineCtx.destination);

    src.start(0);
    return await offlineCtx.startRendering();
  }

  // JS SignalCraft-এর গানের লাইন অনুযায়ী ব্যাকগ্রাউন্ড মিউজিক তৈরি
  async createCompanyMusic(lyrics = "", style = "calm", durationSec = 10) {
    const clean = lyrics.trim();
    const wordCount = clean ? clean.split(/\s+/).length : 4;
    const duration = Math.min(25, Math.max(4, durationSec));
    const sampleRate = 44100;
    const totalSamples = Math.floor(sampleRate * duration);

    const offlineCtx = new OfflineAudioContext(2, totalSamples, sampleRate);

    const styles = {
      calm: { bpm: 84, notes: [261.63, 293.66, 329.63, 392.0, 440.0], wave: "sine", cutoff: 1200 },
      melodic: { bpm: 98, notes: [293.66, 349.23, 392.0, 440.0, 523.25], wave: "triangle", cutoff: 1700 },
      energetic: { bpm: 122, notes: [261.63, 329.63, 392.0, 523.25, 587.33], wave: "sawtooth", cutoff: 2300 }
    };

    const cfg = styles[style] || styles.calm;
    const stepSec = (60 / cfg.bpm) / 2;

    const master = offlineCtx.createGain();
    master.gain.value = 0.25;

    const filter = offlineCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cfg.cutoff;

    filter.connect(master);
    master.connect(offlineCtx.destination);

    let step = 0;
    for (let t = 0; t < duration - 0.08; t += stepSec) {
      const code = clean ? clean.charCodeAt((step + wordCount) % clean.length) : step;
      const freq = cfg.notes[(step + code) % cfg.notes.length];

      const osc = offlineCtx.createOscillator();
      const env = offlineCtx.createGain();
      osc.type = cfg.wave;
      osc.frequency.setValueAtTime(freq, t);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.35, t + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(stepSec * 0.9, 0.42));

      osc.connect(env);
      env.connect(filter);

      osc.start(t);
      osc.stop(t + stepSec);
      step++;
    }

    return await offlineCtx.startRendering();
  }

  // এডিট করা কণ্ঠ ও JS SignalCraft মিউজিক একসাথে যুক্ত করা
  async attachCompanyMusic(voiceBuffer, musicBuffer, voiceVol = 1.0, musicVol = 0.45) {
    const sampleRate = voiceBuffer ? voiceBuffer.sampleRate : 44100;
    const channels = Math.max(
      voiceBuffer ? voiceBuffer.numberOfChannels : 2,
      musicBuffer ? musicBuffer.numberOfChannels : 2,
      2
    );
    const length = Math.max(
      voiceBuffer ? voiceBuffer.length : 0,
      musicBuffer ? musicBuffer.length : 0,
      1
    );

    const offlineCtx = new OfflineAudioContext(channels, length, sampleRate);

    if (voiceBuffer) {
      const vSrc = offlineCtx.createBufferSource();
      vSrc.buffer = voiceBuffer;
      const vGain = offlineCtx.createGain();
      vGain.gain.value = voiceVol;
      vSrc.connect(vGain);
      vGain.connect(offlineCtx.destination);
      vSrc.start(0);
    }

    if (musicBuffer) {
      const mSrc = offlineCtx.createBufferSource();
      mSrc.buffer = musicBuffer;
      const mGain = offlineCtx.createGain();
      mGain.gain.value = musicVol;
      mSrc.connect(mGain);
      mGain.connect(offlineCtx.destination);
      mSrc.start(0);
    }

    return await offlineCtx.startRendering();
  }

  // WAV ফাইল তৈরি
  toWavBlob(audioBuffer) {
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

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeStr(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, format, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    writeStr(36, "data");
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