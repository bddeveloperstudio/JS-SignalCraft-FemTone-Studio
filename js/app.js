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

const pitchSlider = document.getElementById("pitchSlider");
const toneSlider = document.getElementById("toneSlider");
const speedSlider = document.getElementById("speedSlider");
const musicDurSlider = document.getElementById("musicDurSlider");
const voiceVolSlider = document.getElementById("voiceVolSlider");
const musicVolSlider = document.getElementById("musicVolSlider");

const voicePlayer = document.getElementById("voicePlayer");
const musicPlayer = document.getElementById("musicPlayer");
const finalPlayer = document.getElementById("finalPlayer");
const downloadBtn = document.getElementById("downloadBtn");
const statusText = document.getElementById("statusText");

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

// রেকর্ড করা ফাইল আপলোড
document.getElementById("uploadInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const arrBuf = await file.arrayBuffer();
  rawVoiceBuffer = await audioCtx.decodeAudioData(arrBuf);
  editedVoiceBuffer = rawVoiceBuffer;
  setAudioUrl(voicePlayer, voicePlayerUrl, file, (u) => (voicePlayerUrl = u));
  statusText.textContent = `ফাইল লোড হয়েছে: ${file.name}`;
});

// সরাসরি রেকর্ড
const recordBtn = document.getElementById("recordBtn");
recordBtn.addEventListener("click", async () => {
  if (!mediaRecorder || mediaRecorder.state === "inactive") {
    try {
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
        setAudioUrl(voicePlayer, voicePlayerUrl, blob, (u) => (voicePlayerUrl = u));
        stream.getTracks().forEach((tr) => tr.stop());
        statusText.textContent = "রেকর্ড সম্পন্ন হয়েছে। এবার কণ্ঠ চিকন বা মোটা করুন।";
      };
      mediaRecorder.start();
      recordBtn.textContent = "রেকর্ড বন্ধ করুন";
      statusText.textContent = "রেকর্ড চলছে...";
    } catch {
      statusText.textContent = "মাইক্রোফোন অনুমতি পাওয়া যায়নি।";
    }
  } else {
    mediaRecorder.stop();
    recordBtn.textContent = "রেকর্ড করুন";
  }
});

// কণ্ঠ চিকন বা মোটা করা
document.getElementById("applyPitchBtn").addEventListener("click", async () => {
  if (!rawVoiceBuffer) {
    statusText.textContent = "আগে রেকর্ড করুন বা নিজের রেকর্ড করা ফাইল আপলোড করুন।";
    return;
  }
  statusText.textContent = "কণ্ঠ এডিট হচ্ছে...";
  editedVoiceBuffer = await engine.editVoicePitch(
    rawVoiceBuffer,
    Number(pitchSlider.value),
    Number(toneSlider.value),
    Number(speedSlider.value)
  );
  const wav = engine.toWavBlob(editedVoiceBuffer);
  setAudioUrl(voicePlayer, voicePlayerUrl, wav, (u) => (voicePlayerUrl = u));
  statusText.textContent = "কণ্ঠ এডিট সম্পন্ন! এবার JS SignalCraft মিউজিক যুক্ত করুন।";
});

// গানের লাইন থেকে JS SignalCraft মিউজিক তৈরি
document.getElementById("genMusicBtn").addEventListener("click", async () => {
  const lyrics = document.getElementById("lyricsBox").value;
  const style = document.getElementById("musicStyle").value;
  const dur = Number(musicDurSlider.value);

  statusText.textContent = "JS SignalCraft মিউজিক তৈরি হচ্ছে...";
  companyMusicBuffer = await engine.createCompanyMusic(lyrics, style, dur);
  const wav = engine.toWavBlob(companyMusicBuffer);
  setAudioUrl(musicPlayer, musicPlayerUrl, wav, (u) => (musicPlayerUrl = u));
  statusText.textContent = "মিউজিক তৈরি হয়েছে। এবার কণ্ঠের সাথে যুক্ত করুন।";
});

// এডিট করা কণ্ঠ + JS SignalCraft মিউজিক একসাথে যুক্ত করা
document.getElementById("attachMusicBtn").addEventListener("click", async () => {
  const voiceToUse = editedVoiceBuffer || rawVoiceBuffer;
  if (!voiceToUse && !companyMusicBuffer) {
    statusText.textContent = "আগে কণ্ঠ রেকর্ড/আপলোড করুন বা মিউজিক তৈরি করুন।";
    return;
  }
  statusText.textContent = "কণ্ঠ ও JS SignalCraft মিউজিক একসাথে যুক্ত হচ্ছে...";
  const mixedBuf = await engine.attachCompanyMusic(
    voiceToUse,
    companyMusicBuffer,
    Number(voiceVolSlider.value),
    Number(musicVolSlider.value)
  );
  finalWavBlob = engine.toWavBlob(mixedBuf);
  setAudioUrl(finalPlayer, finalPlayerUrl, finalWavBlob, (u) => (finalPlayerUrl = u));
  downloadBtn.disabled = false;
  statusText.textContent = "তৈরি হয়ে গেছে! শুনে দেখুন বা WAV ডাউনলোড করুন।";
});

// WAV ডাউনলোড
downloadBtn.addEventListener("click", () => {
  if (!finalWavBlob) return;
  const url = URL.createObjectURL(finalWavBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "js-signalcraft-song.wav";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// English Privacy Policy & Terms Modal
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
        <li><strong>Local Audio Processing:</strong> Your recorded or uploaded audio files stay in your browser and are not uploaded or stored on our servers.</li>
        <li><strong>Microphone Access:</strong> Microphone access is requested only when you click the record button.</li>
        <li><strong>Ads & Cookies:</strong> Any future ad or analytics services may use cookies under their own privacy policies.</li>
      </ul>
    `;
  } else {
    legalTitle.textContent = "Terms and Conditions";
    legalBody.innerHTML = `
      <p><strong>Effective Date:</strong> December ${yr} | <strong>Company:</strong> ${company} | <strong>Owner:</strong> ${owner}</p>
      <p>By using this tool from <strong>${company}</strong> (owned by <strong>${owner}</strong>), you agree to the following terms:</p>
      <ul>
        <li><strong>Permitted Use:</strong> This studio is provided for personal, creative, and musical experimentation.</li>
        <li><strong>User Responsibility:</strong> You are responsible for the lawful and ethical use of any lyrics, audio files, or exported WAV files.</li>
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