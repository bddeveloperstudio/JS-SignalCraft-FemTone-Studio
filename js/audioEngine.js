class SignalCraftAudioEngine {
  async editVoicePitch(sourceBuffer, semitones = 6, brightnessDb = 4, speed = 1.0) {
    if (!sourceBuffer) throw new Error("No source audio buffer available.");

    const pitchRatio = Math.pow(2, semitones / 12);
    const effectiveRate = Math.max(0.25, pitchRatio * speed);
    const outputLength = Math.max(1, Math.ceil(sourceBuffer.length / effectiveRate));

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

  async createCompanyMusic(lyrics = "", mood = "calm", durationSec = 120) {
    const clean = String(lyrics || "").trim();
    const wordCount = clean ? clean.split(/\s+/).length : 7;
    const duration = Math.min(900, Math.max(4, Number(durationSec) || 120));
    const sampleRate = 44100;
    const totalSamples = Math.floor(sampleRate * duration);

    const offlineCtx = new OfflineAudioContext(2, totalSamples, sampleRate);

    const moodStyles = {
      calm: {
        bpm: 84,
        notes: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
        wave: "sine",
        cutoff: 1300,
        gain: 0.28
      },
      melodic: {
        bpm: 98,
        notes: [293.66, 349.23, 392.0, 440.0, 523.25, 587.33],
        wave: "triangle",
        cutoff: 1850,
        gain: 0.30
      },
      energetic: {
        bpm: 122,
        notes: [261.63, 329.63, 392.0, 523.25, 587.33, 659.25],
        wave: "sawtooth",
        cutoff: 2400,
        gain: 0.24
      }
    };

    const cfg = moodStyles[mood] || moodStyles.calm;
    const stepSec = (60 / cfg.bpm) / 2;

    const masterGain = offlineCtx.createGain();
    masterGain.gain.setValueAtTime(cfg.gain, 0);

    const lowpass = offlineCtx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(cfg.cutoff, 0);

    lowpass.connect(masterGain);
    masterGain.connect(offlineCtx.destination);

    let step = 0;
    for (let t = 0; t + 0.05 < duration; t += stepSec) {
      const noteDuration = Math.min(stepSec * 0.92, duration - t - 0.01);
      if (noteDuration <= 0.02) break;

      const seedChar = clean.length > 0 ? clean.charCodeAt((step * 3 + wordCount) % clean.length) : (step * 17 + 11);
      const freq = cfg.notes[Math.abs(step + seedChar) % cfg.notes.length];

      const osc = offlineCtx.createOscillator();
      const env = offlineCtx.createGain();

      osc.type = cfg.wave;
      osc.frequency.setValueAtTime(freq, t);

      const attackEnd = Math.min(t + 0.025, t + noteDuration * 0.4);
      const releaseStart = Math.max(attackEnd + 0.005, t + noteDuration * 0.65);
      const endTime = t + noteDuration;

      env.gain.setValueAtTime(0.001, t);
      env.gain.exponentialRampToValueAtTime(0.38, attackEnd);
      env.gain.setValueAtTime(0.28, releaseStart);
      env.gain.exponentialRampToValueAtTime(0.001, endTime);

      osc.connect(env);
      env.connect(lowpass);

      osc.start(t);
      osc.stop(endTime + 0.005);
      step++;
    }

    return await offlineCtx.startRendering();
  }

  async attachCompanyMusic(voiceBuffer, musicBuffer, voiceVol = 1.0, musicVol = 0.45) {
    if (!voiceBuffer && !musicBuffer) {
      throw new Error("No voice or music buffer available to mix.");
    }

    const sampleRate = voiceBuffer ? voiceBuffer.sampleRate : (musicBuffer ? musicBuffer.sampleRate : 44100);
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
      vGain.gain.setValueAtTime(Number(voiceVol), 0);
      vSrc.connect(vGain);
      vGain.connect(offlineCtx.destination);
      vSrc.start(0);
    }

    if (musicBuffer) {
      const mSrc = offlineCtx.createBufferSource();
      mSrc.buffer = musicBuffer;
      const mGain = offlineCtx.createGain();
      mGain.gain.setValueAtTime(Number(musicVol), 0);
      mSrc.connect(mGain);
      mGain.connect(offlineCtx.destination);
      mSrc.start(0);
    }

    return await offlineCtx.startRendering();
  }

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