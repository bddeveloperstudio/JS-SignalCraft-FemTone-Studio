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
        bpm: 72,
        // A minor / F major / C major / G emotional progression
        chords: [
          [220.0, 261.63, 329.63],
          [174.61, 220.0, 261.63],
          [130.81, 164.81, 196.0],
          [196.0, 246.94, 293.66]
        ],
        melody: [440.0, 392.0, 329.63, 293.66, 329.63, 261.63, 293.66, 220.0],
        padWave: "sine",
        melodyWave: "sine",
        bassWave: "sine",
        cutoff: 1150,
        masterGain: 0.34
      },
      melodic: {
        bpm: 88,
        chords: [
          [220.0, 261.63, 329.63],
          [196.0, 246.94, 293.66],
          [174.61, 220.0, 261.63],
          [164.81, 196.0, 246.94]
        ],
        melody: [440.0, 493.88, 523.25, 392.0, 440.0, 329.63, 349.23, 293.66],
        padWave: "triangle",
        melodyWave: "triangle",
        bassWave: "sine",
        cutoff: 1650,
        masterGain: 0.36
      },
      energetic: {
        bpm: 116,
        chords: [
          [130.81, 196.0, 261.63],
          [146.83, 220.0, 293.66],
          [164.81, 246.94, 329.63],
          [196.0, 293.66, 392.0]
        ],
        melody: [523.25, 587.33, 659.25, 523.25, 440.0, 523.25, 587.33, 493.88],
        padWave: "triangle",
        melodyWave: "square",
        bassWave: "triangle",
        cutoff: 2200,
        masterGain: 0.28
      }
    };

    const cfg = moodStyles[mood] || moodStyles.calm;
    const beatSec = 60 / cfg.bpm;
    const barSec = beatSec * 4;
    const melodyStepSec = beatSec / 2;

    const masterGain = offlineCtx.createGain();
    masterGain.gain.setValueAtTime(cfg.masterGain, 0);

    const lowpass = offlineCtx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(cfg.cutoff, 0);

    // Subtle stereo echo/delay for smoother musical blend
    const delay = offlineCtx.createDelay(1.0);
    delay.delayTime.setValueAtTime(Math.min(0.45, melodyStepSec * 0.75), 0);

    const feedback = offlineCtx.createGain();
    feedback.gain.setValueAtTime(0.22, 0);

    const delayMix = offlineCtx.createGain();
    delayMix.gain.setValueAtTime(0.28, 0);

    lowpass.connect(masterGain);
    lowpass.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(delayMix);
    delayMix.connect(masterGain);
    masterGain.connect(offlineCtx.destination);

    const seedOffset = clean.length > 0
      ? clean.charCodeAt(wordCount % clean.length)
      : 3;

    // 1. Soft Chord Pad + Sub Bass per bar
    let barIdx = 0;
    for (let t = 0; t < duration - 0.05; t += barSec) {
      const noteDur = Math.min(barSec * 0.96, duration - t - 0.01);
      if (noteDur <= 0.05) break;

      const chord = cfg.chords[(barIdx + seedOffset) % cfg.chords.length];
      const bassFreq = chord[0] * 0.5;

      // Bass note
      const bassOsc = offlineCtx.createOscillator();
      const bassEnv = offlineCtx.createGain();
      bassOsc.type = cfg.bassWave;
      bassOsc.frequency.setValueAtTime(bassFreq, t);
      bassEnv.gain.setValueAtTime(0.001, t);
      bassEnv.gain.linearRampToValueAtTime(0.28, t + Math.min(0.18, noteDur * 0.2));
      bassEnv.gain.setValueAtTime(0.22, t + noteDur * 0.7);
      bassEnv.gain.exponentialRampToValueAtTime(0.001, t + noteDur);
      bassOsc.connect(bassEnv);
      bassEnv.connect(lowpass);
      bassOsc.start(t);
      bassOsc.stop(t + noteDur + 0.01);

      // Chord tones
      chord.forEach((freq) => {
        const osc = offlineCtx.createOscillator();
        const env = offlineCtx.createGain();
        osc.type = cfg.padWave;
        osc.frequency.setValueAtTime(freq, t);

        env.gain.setValueAtTime(0.001, t);
        env.gain.linearRampToValueAtTime(0.11, t + Math.min(0.25, noteDur * 0.25));
        env.gain.setValueAtTime(0.09, t + noteDur * 0.72);
        env.gain.exponentialRampToValueAtTime(0.001, t + noteDur);

        osc.connect(env);
        env.connect(lowpass);
        osc.start(t);
        osc.stop(t + noteDur + 0.01);
      });

      barIdx++;
    }

    // 2. Smooth Melody line
    let step = 0;
    for (let t = 0; t < duration - 0.05; t += melodyStepSec) {
      const noteDur = Math.min(melodyStepSec * 0.85, duration - t - 0.01);
      if (noteDur <= 0.03) break;

      // Leave occasional breathing space so it feels like a song rather than non-stop beeps
      const restPattern = (step + seedOffset) % 7 === 6;
      if (!restPattern) {
        const idx = (step + seedOffset) % cfg.melody.length;
        const freq = cfg.melody[idx];

        const osc = offlineCtx.createOscillator();
        const env = offlineCtx.createGain();
        osc.type = cfg.melodyWave;
        osc.frequency.setValueAtTime(freq, t);

        const peak = mood === "energetic" ? 0.14 : 0.18;
        const attackEnd = Math.min(t + 0.04, t + noteDur * 0.35);
        const releaseStart = Math.max(attackEnd + 0.01, t + noteDur * 0.6);

        env.gain.setValueAtTime(0.001, t);
        env.gain.linearRampToValueAtTime(peak, attackEnd);
        env.gain.setValueAtTime(peak * 0.75, releaseStart);
        env.gain.exponentialRampToValueAtTime(0.001, t + noteDur);

        osc.connect(env);
        env.connect(lowpass);
        osc.start(t);
        osc.stop(t + noteDur + 0.01);
      }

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