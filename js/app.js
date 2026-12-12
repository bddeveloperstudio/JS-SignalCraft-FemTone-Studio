const engine = new SignalCraftAudioEngine();
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

let mediaRecorder = null;
let recChunks = [];
let rawVoiceBuffer = null;
let editedVoiceBuffer = null;
let companyMusicBuffer = null;
let finalWavBlob = null;

let voicePlayerUrl = null;
let musicPlayerUrl = null;
let finalPlayerUrl = null;
let sourceVideoUrl = null;

const pitchSlider = document.getElementById("pitchSlider");
const toneSlider = document.getElementById("toneSlider");
const speedSlider = document.getElementById("speedSlider");
const musicDurSlider = document.getElementById("musicDurSlider");
const voiceVolSlider = document.getElementById("voiceVolSlider");
const musicVolSlider = document.getElementById("musicVolSlider");

const sourceVideoPreview = document.getElementById("sourceVideoPreview");
const voicePlayer = document.getElementById("voicePlayer");
const musicPlayer = document.getElementById("musicPlayer");
const finalPlayer = document.getElementById("finalPlayer");
const downloadVoiceBtn = document.getElementById("downloadVoiceBtn");
const downloadBtn = document.getElementById("downloadBtn");
const statusText = document.getElementById("statusText");

async function ensureAudioContextReady() {
  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }
}

function updateLabels() {
  const p = Number(pitchSlider.value);
  const t = Number(toneSlider.value);
  document.getElementById("pitchVal").textContent = `${p >= 0 ? "+" : ""}${p} semitones`;
  document.getElementById("toneVal").textContent = `${t >= 0 ? "+" : ""}${t} dB`;
  document.getElementById("speedVal").textContent = `${Number(speedSlider.value).toFixed(2)}x`;
  document.getElementById("musicDurVal").textContent = `${musicDurSlider.value}s`;
  document.getElementById("voiceVolVal").textContent = `${Math.round(Number(voiceVolSlider.value) * 100)}%`;
  document.getElementById("musicVolVal").textContent = `${Math.round(Number(musicVolSlider.value) * 100)}%`;
}

[pitchSlider, toneSlider, speedSlider, musicDurSlider, voiceVolSlider, musicVolSlider].forEach((el) => {
  el.addEventListener("input", updateLabels);
});

function setAudioUrl(playerEl, prevUrl, blobOrFile, setter) {
  if (prevUrl) URL.revokeObjectURL(prevUrl);
  const nextUrl = URL.createObjectURL(blobOrFile);
  setter(nextUrl);
  playerEl.src = nextUrl;
  playerEl.classList.remove("hidden");
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.getElementById("uploadInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  try {
    await ensureAudioContextReady();
    statusText.textContent = `Decoding media: ${file.name}...`;

    const arrBuf = await file.arrayBuffer();
    rawVoiceBuffer = await audioCtx.decodeAudioData(arrBuf);
    editedVoiceBuffer = rawVoiceBuffer;
    finalWavBlob = null;

    if (file.type.startsWith("video/")) {
      if (sourceVideoUrl) URL.revokeObjectURL(sourceVideoUrl);
      sourceVideoUrl = URL.createObjectURL(file);
      sourceVideoPreview.src = sourceVideoUrl;
      sourceVideoPreview.classList.remove("hidden");
      voicePlayer.classList.add("hidden");
      statusText.textContent = `Video loaded (${file.name}). Audio track extracted for editing.`;
    } else {
      sourceVideoPreview.classList.add("hidden");
      if (sourceVideoUrl) {
        URL.revokeObjectURL(sourceVideoUrl);
        sourceVideoUrl = null;
      }
      setAudioUrl(voicePlayer, voicePlayerUrl, file, (u) => (voicePlayerUrl = u));
      statusText.textContent = `Audio loaded: ${file.name}`;
    }
  } catch (err) {
    statusText.textContent = "Could not decode audio from this file. Try another audio or video file.";
  }
});

const recordBtn = document.getElementById("recordBtn");
recordBtn.addEventListener("click", async () => {
  if (!mediaRecorder || mediaRecorder.state === "inactive") {
    try {
      await ensureAudioContextReady();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunks.push(ev.data);
      };
      mediaRecorder.onstop = async () => {
        const blob = new Blob(recChunks, { type: "audio/webm" });
        const arrBuf = await blob.arrayBuffer();
        rawVoiceBuffer = await audioCtx.decodeAudioData(arrBuf);
        editedVoiceBuffer = rawVoiceBuffer;
        finalWavBlob = null;

        sourceVideoPreview.classList.add("hidden");
        if (sourceVideoUrl) {
          URL.revokeObjectURL(sourceVideoUrl);
          sourceVideoUrl = null;
        }

        setAudioUrl(voicePlayer, voicePlayerUrl, blob, (u) => (voicePlayerUrl = u));
        stream.getTracks().forEach((tr) => tr.stop());
        statusText.textContent = "Recording complete. Adjust pitch and tone below.";
      };
      mediaRecorder.start();
      recordBtn.textContent = "Stop Recording";
      statusText.textContent = "Recording in progress...";
    } catch {
      statusText.textContent = "Microphone permission was denied.";
    }
  } else {
    mediaRecorder.stop();
    recordBtn.textContent = "Record Voice";
  }
});

document.getElementById("applyPitchBtn").addEventListener("click", async () => {
  if (!rawVoiceBuffer) {
    statusText.textContent = "Record or upload an audio / video file first.";
    return;
  }
  try {
    await ensureAudioContextReady();
    statusText.textContent = "Editing vocal pitch and tone...";
    editedVoiceBuffer = await engine.editVoicePitch(
      rawVoiceBuffer,
      Number(pitchSlider.value),
      Number(toneSlider.value),
      Number(speedSlider.value)
    );
    finalWavBlob = null;
    const wav = engine.toWavBlob(editedVoiceBuffer);
    setAudioUrl(voicePlayer, voicePlayerUrl, wav, (u) => (voicePlayerUrl = u));
    statusText.textContent = "Vocal edit applied. Download edited voice or attach JS SignalCraft music below.";
  } catch (err) {
    statusText.textContent = "Could not edit vocal audio. Try again.";
  }
});

downloadVoiceBtn.addEventListener("click", async () => {
  try {
    const voiceToExport = editedVoiceBuffer || rawVoiceBuffer;
    if (!voiceToExport) {
      statusText.textContent = "Record or upload an audio / video file first to download voice.";
      return;
    }
    await ensureAudioContextReady();
    statusText.textContent = "Preparing edited voice WAV...";
    const voiceWav = engine.toWavBlob(voiceToExport);
    triggerBlobDownload(voiceWav, "js-signalcraft-edited-voice.wav");
    statusText.textContent = "Downloading js-signalcraft-edited-voice.wav...";
  } catch (err) {
    statusText.textContent = "Could not prepare edited voice WAV.";
  }
});

document.getElementById("genMusicBtn").addEventListener("click", async () => {
  try {
    await ensureAudioContextReady();
    const lyrics = document.getElementById("lyricsBox").value;
    const mood = document.getElementById("musicMood").value;
    const dur = Number(musicDurSlider.value);

    statusText.textContent = `Generating ${dur}s ${mood} music...`;
    companyMusicBuffer = await engine.createCompanyMusic(lyrics, mood, dur);
    finalWavBlob = null;
    const wav = engine.toWavBlob(companyMusicBuffer);
    setAudioUrl(musicPlayer, musicPlayerUrl, wav, (u) => (musicPlayerUrl = u));
    statusText.textContent = "Music ready. Play preview or click Attach Music.";
  } catch (err) {
    statusText.textContent = "Music generation failed. Try a shorter duration or check browser memory.";
  }
});

document.getElementById("attachMusicBtn").addEventListener("click", async () => {
  try {
    await ensureAudioContextReady();
    const voiceToUse = editedVoiceBuffer || rawVoiceBuffer;

    if (!voiceToUse && !companyMusicBuffer) {
      statusText.textContent = "Provide a recording/file first, or click Generate Music.";
      return;
    }

    statusText.textContent = "Mixing track and exporting WAV...";
    const mixedBuf = await engine.attachCompanyMusic(
      voiceToUse,
      companyMusicBuffer,
      Number(voiceVolSlider.value),
      Number(musicVolSlider.value)
    );
    finalWavBlob = engine.toWavBlob(mixedBuf);
    setAudioUrl(finalPlayer, finalPlayerUrl, finalWavBlob, (u) => (finalPlayerUrl = u));
    statusText.textContent = "Final song WAV ready. Listen in player or click Download Final Song WAV below.";
  } catch (err) {
    statusText.textContent = "Mixing failed. Please try again.";
  }
});

downloadBtn.addEventListener("click", async () => {
  try {
    if (finalWavBlob) {
      triggerBlobDownload(finalWavBlob, "js-signalcraft-final-song.wav");
      statusText.textContent = "Downloading js-signalcraft-final-song.wav...";
      return;
    }

    const voiceToUse = editedVoiceBuffer || rawVoiceBuffer;
    if (voiceToUse || companyMusicBuffer) {
      await ensureAudioContextReady();
      statusText.textContent = "Preparing final WAV file for download...";
      const mixedBuf = await engine.attachCompanyMusic(
        voiceToUse,
        companyMusicBuffer,
        Number(voiceVolSlider.value),
        Number(musicVolSlider.value)
      );
      finalWavBlob = engine.toWavBlob(mixedBuf);
      setAudioUrl(finalPlayer, finalPlayerUrl, finalWavBlob, (u) => (finalPlayerUrl = u));
      triggerBlobDownload(finalWavBlob, "js-signalcraft-final-song.wav");
      statusText.textContent = "Downloading js-signalcraft-final-song.wav...";
      return;
    }

    statusText.textContent = "Record/upload audio or generate music first before downloading WAV.";
  } catch (err) {
    statusText.textContent = "Could not prepare final WAV file for download.";
  }
});

const legalModal = document.getElementById("legalModal");
const legalTitle = document.getElementById("legalTitle");
const legalBody = document.getElementById("legalBody");

function openLegal(type) {
  const company = SiteConfig?.brandName || "JS SignalCraft";
  const owner = SiteConfig?.ownerName || "Zakir";
  const yr = SiteConfig?.year || 2026;

  if (type === "privacy") {
    legalTitle.textContent = "Privacy Policy";
    legalBody.innerHTML = `
      <p><strong>Effective Date:</strong> December ${yr} | <strong>Company:</strong> ${company} | <strong>Owner:</strong> ${owner}</p>
      <p><strong>${company}</strong> respects your privacy. All voice recording, file uploads, pitch/tone editing, lyric-based music generation, and audio mixing run locally in your browser.</p>
      <ul>
        <li><strong>Local Audio Processing:</strong> Your recorded or uploaded audio/video files are processed client-side and are not uploaded or stored on our servers.</li>
        <li><strong>Microphone Access:</strong> Microphone access is requested only when you initiate recording.</li>
        <li><strong>Cookies &amp; Ads:</strong> Any enabled advertising or analytics partners may use cookies under their own privacy policies.</li>
      </ul>
    `;
  } else {
    legalTitle.textContent = "Terms and Conditions";
    legalBody.innerHTML = `
      <p><strong>Effective Date:</strong> December ${yr} | <strong>Company:</strong> ${company} | <strong>Owner:</strong> ${owner}</p>
      <p>By using this tool from <strong>${company}</strong> (owned and operated by <strong>${owner}</strong>), you agree to the following terms:</p>
      <ul>
        <li><strong>Permitted Use:</strong> This studio is provided for personal, creative, and musical experimentation.</li>
        <li><strong>User Responsibility:</strong> You are solely responsible for the lawful, copyright-safe, and ethical use of any lyrics, media files, or exported WAV files.</li>
        <li><strong>No Harmful Misuse:</strong> Impersonation, fraud, harassment, or unlawful use of modified audio is strictly prohibited.</li>
      </ul>
    `;
  }
  legalModal.classList.remove("hidden");
}

document.getElementById("privacyLink").addEventListener("click", (e) => {
  if (!SiteConfig?.privacyUrl) {
    e.preventDefault();
    openLegal("privacy");
  }
});

document.getElementById("termsLink").addEventListener("click", (e) => {
  if (!SiteConfig?.termsUrl) {
    e.preventDefault();
    openLegal("terms");
  }
});

document.getElementById("closeLegalBtn").addEventListener("click", () => {
  legalModal.classList.add("hidden");
});

updateLabels();