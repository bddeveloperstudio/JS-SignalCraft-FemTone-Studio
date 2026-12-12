const shifter = new VoiceShifterEngine();
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

const tracks = {
  a: { buffer: null, url: null, recorder: null, chunks: [] },
  b: { buffer: null, url: null, recorder: null, chunks: [] }
};

let editedWavBlob = null;

const pitchSlider = document.getElementById("pitchSlider");
const brightSlider = document.getElementById("brightSlider");
const tempoSlider = document.getElementById("tempoSlider");
const compareStatus = document.getElementById("compareStatus");
const playerA = document.getElementById("playerA");
const playerB = document.getElementById("playerB");
const downloadBtn = document.getElementById("downloadBtn");

function updateLabels() {
  document.getElementById("pitchVal").textContent = `+${pitchSlider.value} semitones`;
  document.getElementById("brightVal").textContent = `+${brightSlider.value} dB`;
  document.getElementById("tempoVal").textContent = `${Number(tempoSlider.value).toFixed(2)}x`;
}

pitchSlider.addEventListener("input", updateLabels);
brightSlider.addEventListener("input", updateLabels);
tempoSlider.addEventListener("input", updateLabels);

function setAudioPlayer(key, blobOrFile) {
  if (tracks[key].url) URL.revokeObjectURL(tracks[key].url);
  const url = URL.createObjectURL(blobOrFile);
  tracks[key].url = url;
  if (key === "a") {
    playerA.src = url;
    playerA.classList.remove("hidden");
  } else {
    playerB.src = url;
    playerB.classList.remove("hidden");
  }
}

// ফাইল আপলোড (A বা B)
document.querySelectorAll(".file-input").forEach((input) => {
  input.addEventListener("change", async (e) => {
    const key = e.target.dataset.track;
    const file = e.target.files[0];
    if (!file) return;
    const arrBuf = await file.arrayBuffer();
    tracks[key].buffer = await audioCtx.decodeAudioData(arrBuf);
    setAudioPlayer(key, file);
    if (key === "b") editedWavBlob = null;
    compareStatus.textContent = `Track ${key.toUpperCase()} অডিও লোড হয়েছে (${file.name})।`;
  });
});

// রেকর্ড বাটন (A বা B)
document.querySelectorAll(".rec-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const key = btn.dataset.track;
    const t = tracks[key];

    if (!t.recorder || t.recorder.state === "inactive") {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        t.chunks = [];
        t.recorder = new MediaRecorder(stream);
        t.recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) t.chunks.push(ev.data);
        };
        t.recorder.onstop = async () => {
          const blob = new Blob(t.chunks, { type: "audio/webm" });
          const arrBuf = await blob.arrayBuffer();
          t.buffer = await audioCtx.decodeAudioData(arrBuf);
          setAudioPlayer(key, blob);
          if (key === "b") editedWavBlob = null;
          stream.getTracks().forEach((tr) => tr.stop());
          compareStatus.textContent = `Track ${key.toUpperCase()} রেকর্ড সম্পন্ন। এবার পাশে রেখে মিলিয়ে দেখুন।`;
        };
        t.recorder.start();
        btn.textContent = "রেকর্ড বন্ধ করুন";
        compareStatus.textContent = `Track ${key.toUpperCase()} রেকর্ড চলছে...`;
      } catch {
        compareStatus.textContent = "মাইক্রোফোন অনুমতি পাওয়া যায়নি।";
      }
    } else {
      t.recorder.stop();
      btn.textContent = "রেকর্ড করুন";
    }
  });
});

// Track B নিজের মতো করে এডিট করা
document.getElementById("applyEditBtn").addEventListener("click", async () => {
  if (!tracks.b.buffer) {
    compareStatus.textContent = "আগে Track B (আপনার ভয়েস) রেকর্ড করুন বা ফাইল দিন।";
    return;
  }
  compareStatus.textContent = "আপনার সেটিংস অনুযায়ী Track B আপডেট হচ্ছে...";
  const outBuf = await shifter.processBuffer(
    tracks.b.buffer,
    Number(pitchSlider.value),
    Number(brightSlider.value),
    Number(tempoSlider.value)
  );
  editedWavBlob = shifter.bufferToWavBlob(outBuf);
  setAudioPlayer("b", editedWavBlob);
  downloadBtn.disabled = false;
  compareStatus.textContent = "Track B এডিট হয়েছে! এবার Track A এর সাথে শুনে মিলিয়ে দেখুন।";
});

// পাশাপাশি A -> B পরপর শুনে মেলানোর বাটন
document.getElementById("compareABBtn").addEventListener("click", () => {
  if (!playerA.src || !playerB.src) {
    compareStatus.textContent = "তুলনা করতে Track A এবং Track B—উভয়তেই অডিও রাখুন।";
    return;
  }
  compareStatus.textContent = "প্রথমে Track A বাজছে...";
  playerB.pause();
  playerA.currentTime = 0;
  playerA.play();

  playerA.onended = () => {
    compareStatus.textContent = "এবার Track B বাজছে—মিলছে কি না খেয়াল করুন!";
    playerB.currentTime = 0;
    playerB.play();
    playerA.onended = null;
  };
});

// এডিট করা Track B ডাউনলোড
downloadBtn.addEventListener("click", () => {
  if (!editedWavBlob) return;
  const url = URL.createObjectURL(editedWavBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "js-signalcraft-slimvox-track-b.wav";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// ৩-অ্যাড টিপস ও Legal মডাল
let adsWatched = Number(localStorage.getItem("js_signalcraft_slimvox_ads") || 0);
const guideModal = document.getElementById("guideModal");
const watchAdBtn = document.getElementById("watchAdBtn");
const adScreen = document.getElementById("adScreen");

function refreshAdGate() {
  document.getElementById("adCount").textContent = adsWatched;
  if (adsWatched >= 3) {
    document.getElementById("adGateBox").classList.add("hidden");
    document.getElementById("unlockedTips").classList.remove("hidden");
  } else {
    watchAdBtn.textContent = `অ্যাড দেখুন (${adsWatched + 1}/3)`;
  }
}

document.getElementById("openGuideBtn").addEventListener("click", () => {
  refreshAdGate();
  guideModal.classList.remove("hidden");
});
document.getElementById("closeGuideBtn").addEventListener("click", () => {
  guideModal.classList.add("hidden");
});

watchAdBtn.addEventListener("click", () => {
  watchAdBtn.disabled = true;
  adScreen.classList.remove("hidden");
  let sec = 5;
  document.getElementById("adTimer").textContent = `${sec}s`;
  const timer = setInterval(() => {
    sec--;
    document.getElementById("adTimer").textContent = `${sec}s`;
    if (sec <= 0) {
      clearInterval(timer);
      adsWatched++;
      localStorage.setItem("js_signalcraft_slimvox_ads", adsWatched);
      adScreen.classList.add("hidden");
      watchAdBtn.disabled = false;
      refreshAdGate();
    }
  }, 1000);
});

const legalModal = document.getElementById("legalModal");
const legalTitle = document.getElementById("legalTitle");
const legalBody = document.getElementById("legalBody");

function openLegal(type) {
  if (type === "privacy") {
    legalTitle.textContent = "Privacy Policy — JS SignalCraft";
    legalBody.innerHTML = `
      <p><strong>JS SignalCraft</strong> ব্যবহারকারীর ভয়েস ও গোপনীয়তাকে সম্মান করে।</p>
      <ul>
        <li>Track A ও Track B-এর অডিও ব্রাউজারেই প্রসেস হয়; কোনো ভয়েস ডেটা আমাদের সার্ভারে সেভ করা হয় না।</li>
        <li>বিজ্ঞাপন পার্টনারদের নীতিমালা অনুযায়ী কুকি বা অ্যাড ডেটা ব্যবহৃত হতে পারে।</li>
      </ul>
    `;
  } else {
    legalTitle.textContent = "Terms & Conditions — JS SignalCraft";
    legalBody.innerHTML = `
      <p><strong>JS SignalCraft</strong>-এর এই টুলটি শিক্ষামূলক ও সৃজনশীল অডিও পরীক্ষার জন্য তৈরি।</p>
      <ul>
        <li>তৈরি করা অডিওর বৈধ ও নৈতিক ব্যবহারের সম্পূর্ণ দায়িত্ব ব্যবহারকারীর।</li>
        <li>কারও অনুমতি ছাড়া বিভ্রান্তি বা ক্ষতিকর উদ্দেশ্যে ভয়েস ব্যবহার করা নিষিদ্ধ।</li>
      </ul>
    `;
  }
  legalModal.classList.remove("hidden");
}

document.getElementById("privacyLink").addEventListener("click", (e) => {
  if (!SiteConfig?.privacyUrl) { e.preventDefault(); openLegal("privacy"); }
});
document.getElementById("termsLink").addEventListener("click", (e) => {
  if (!SiteConfig?.termsUrl) { e.preventDefault(); openLegal("terms"); }
});
document.getElementById("closeLegalBtn").addEventListener("click", () => {
  legalModal.classList.add("hidden");
});

updateLabels();