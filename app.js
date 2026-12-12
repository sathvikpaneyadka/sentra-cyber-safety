const STORAGE_KEY = "sentra.incidents.v1";
const views = [...document.querySelectorAll(".view")];
const navButtons = [...document.querySelectorAll("[data-view]")];
let toastTimer;
let cameraStream;
let scanTimer;
let recognition;

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3200);
}

function storedIncidents() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(data) ? data.filter(item => item && typeof item.id === "string") : [];
  } catch (error) {
    console.warn("Sentra could not read local incident notes.", error);
    showToast("Saved notes could not be read from this browser.");
    return [];
  }
}

function saveIncidents(incidents) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(incidents));
    return true;
  } catch (error) {
    console.error("Sentra could not save local incident notes.", error);
    showToast("Could not save notes. Check browser storage settings.");
    return false;
  }
}

function navigate(viewName) {
  const next = document.querySelector(`#view-${viewName}`);
  if (!next) return;
  stopCamera();
  views.forEach(view => {
    const isActive = view === next;
    view.classList.toggle("active", isActive);
    view.hidden = !isActive;
  });
  navButtons.forEach(button => {
    const isActive = button.dataset.view === viewName;
    button.classList.toggle("active", isActive);
    if (isActive) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  const activeNav = document.querySelector(`.nav-item[data-view="${viewName}"]`);
  document.querySelector("#page-title").textContent = activeNav ? activeNav.textContent.trim() : "Overview";
  if (viewName === "incidents") renderIncidents();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-view]").forEach(button => {
  button.addEventListener("click", () => navigate(button.dataset.view));
});
document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => navigate(button.dataset.go));
});

function updateConnectionStatus() {
  const online = navigator.onLine;
  document.querySelector("#network-status").textContent = online ? "Ready · local checks" : "Offline · local mode";
  document.querySelector("#connection-label").textContent = online ? "Online · data stays local" : "Offline · ready to use";
  document.querySelector("#offline-setting").textContent = "LOCAL TOOLS READY";
}
window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);
updateConnectionStatus();

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(error => {
      console.warn("Sentra could not enable offline caching.", error);
      showToast("Offline caching could not be enabled in this browser.");
    });
  });
} else {
  document.querySelector("#offline-setting").textContent = "HTTPS REQUIRED";
}

// The checker inspects only the supplied text; it never fetches or opens the URL.
function inspectUrl(rawValue) {
  const raw = rawValue.trim();
  if (!raw) return { level: "warn", title: "Add a link to review", details: ["Paste a web address to see common warning signs."] };
  let url;
  try {
    url = new URL(/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { level: "danger", title: "This doesn't look like a valid web address", details: ["Check for typos. Don't follow links from messages you don't trust."] };
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    return { level: "danger", title: "This is not a standard web link", details: ["Only continue if you understand why this link uses a different protocol."] };
  }
  const host = url.hostname.toLowerCase();
  const details = [];
  if (url.protocol !== "https:") details.push("It does not use HTTPS, so the connection is not encrypted in the usual way.");
  if (url.username || url.password) details.push("The address contains credentials before the hostname, a common deceptive-link technique.");
  if (host.startsWith("xn--") || host.split(".").some(part => part.startsWith("xn--"))) details.push("The hostname uses encoded characters that can resemble another domain.");
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)) details.push("The link points directly to a numeric IP address.");
  if (/(^|\.)(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly)$/.test(host)) details.push("This is a shortened link, so its final destination is not visible here.");
  if (host.length > 50 || url.href.length > 180) details.push("The address is unusually long, which can make its true destination harder to see.");
  if (/(login|verify|account|secure|payment|gift|claim)/i.test(`${host}${url.pathname}`)) details.push("The address uses words often found in sign-in or payment lures. This alone does not prove it's malicious.");
  if (details.length) return { level: details.length > 1 || url.username || url.password ? "danger" : "warn", title: "Pause and verify this link", details, url: url.href };
  return { level: "good", title: "No obvious warning signs found", details: ["This is not a safety guarantee. A legitimate-looking link can still lead to a compromised or misleading site.", "If it came unexpectedly, visit the service through its official app or a saved bookmark instead."], url: url.href };
}

function renderResult(container, result) {
  container.className = `result-box result-${result.level}`;
  container.replaceChildren();
  const heading = document.createElement("h3");
  heading.className = "result-title";
  heading.textContent = result.title;
  container.append(heading);
  const list = document.createElement("ul");
  list.className = "result-list";
  result.details.forEach(detail => {
    const item = document.createElement("li");
    item.textContent = detail;
    list.append(item);
  });
  container.append(list);
  if (result.url) {
    const address = document.createElement("span");
    address.className = "result-url";
    address.textContent = result.url;
    container.append(address);
  }
  container.hidden = false;
}

function reviewLink() {
  const input = document.querySelector("#url-input");
  if (!input.value.trim()) {
    input.focus();
    showToast("Paste a web address to review.");
    return;
  }
  renderResult(document.querySelector("#url-result"), inspectUrl(input.value));
}
const urlForm = document.querySelector("#url-form");
if (urlForm) {
  urlForm.addEventListener("submit", event => {
    event.preventDefault();
    reviewLink();
  });
} else {
  const legacyReviewButton = document.querySelector("#check-url-button");
  if (legacyReviewButton) legacyReviewButton.addEventListener("click", reviewLink);
}
document.querySelector("#url-input").addEventListener("keydown", event => {
  if (event.key === "Enter" && !urlForm) {
    event.preventDefault();
    reviewLink();
  }
});

function evaluatePassword(value) {
  if (!value) return { score: 0, label: "Not checked", hint: "Your input stays in this page's memory only." };
  let score = 0;
  if (value.length >= 12) score++;
  if (value.length >= 16) score++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score++;
  if (/^(.)\1+$/.test(value) || /1234|abcd|qwerty|password/i.test(value)) score = Math.min(score, 1);
  if (value.length < 8) score = 0;
  else if (value.length < 12) score = Math.min(score, 2);
  const levels = [
    { label: "Needs work", hint: "Use at least 12 characters; a longer passphrase is easier to remember." },
    { label: "Fair", hint: "Try a longer, less predictable passphrase and make it unique." },
    { label: "Getting stronger", hint: "Consider adding length and avoiding familiar patterns." },
    { label: "Strong estimate", hint: "Good start. Make it unique and store it in a password manager." },
    { label: "Very strong estimate", hint: "Keep it unique and protect the account with multi-factor sign-in." }
  ];
  return { score, ...levels[score] };
}

const passwordInput = document.querySelector("#password-input");
passwordInput.addEventListener("input", () => {
  const result = evaluatePassword(passwordInput.value);
  document.querySelector("#strength-label").textContent = result.label;
  document.querySelector("#strength-hint").textContent = result.hint;
  const fill = document.querySelector("#strength-meter-fill");
  fill.style.width = `${result.score * 25}%`;
  fill.style.background = result.score <= 1 ? "#e16d79" : result.score === 2 ? "#e2a04b" : "#56b995";
});
document.querySelector("#toggle-password").addEventListener("click", event => {
  const show = passwordInput.type === "password";
  passwordInput.type = show ? "text" : "password";
  event.currentTarget.textContent = show ? "Hide" : "Show";
});

const passwordAlphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()-_=+[]{};:,.?";
function secureIndex(length) {
  const ceiling = Math.floor(0x100000000 / length) * length;
  const buffer = new Uint32Array(1);
  do { crypto.getRandomValues(buffer); } while (buffer[0] >= ceiling);
  return buffer[0] % length;
}
document.querySelector("#generate-password").addEventListener("click", () => {
  if (!globalThis.crypto || typeof crypto.getRandomValues !== "function") {
    showToast("Secure random generation is unavailable. Use a trusted password manager.");
    return;
  }
  const generated = Array.from({ length: 24 }, () => passwordAlphabet[secureIndex(passwordAlphabet.length)]).join("");
  document.querySelector("#generated-password").value = generated;
  document.querySelector("#generated-password-wrap").hidden = false;
  document.querySelector("#copy-status").textContent = "Copy it to a password manager. It isn't saved by Sentra.";
});
document.querySelector("#copy-password").addEventListener("click", async () => {
  const field = document.querySelector("#generated-password");
  try {
    await navigator.clipboard.writeText(field.value);
    document.querySelector("#copy-status").textContent = "Copied. Save it in your password manager.";
  } catch (error) {
    console.warn("Sentra could not copy the generated passphrase.", error);
    field.select();
    document.querySelector("#copy-status").textContent = "Copy wasn't available. Select and copy the passphrase manually.";
  }
});

function renderIncidents() {
  const list = document.querySelector("#incident-list");
  list.replaceChildren();
  const incidents = storedIncidents();
  if (!incidents.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No notes saved on this device yet.";
    list.append(empty);
    return;
  }
  incidents.forEach(incident => {
    const card = document.createElement("article");
    card.className = "incident-entry";
    const title = document.createElement("h3");
    title.textContent = incident.type;
    const time = document.createElement("time");
    time.dateTime = incident.date;
    time.textContent = new Date(`${incident.date}T12:00:00`).toLocaleDateString();
    card.append(title, time);
    if (incident.notes) {
      const body = document.createElement("p");
      body.textContent = incident.notes;
      card.append(body);
    }
    list.append(card);
  });
}

document.querySelector("#incident-date").value = new Date().toISOString().slice(0, 10);
document.querySelector("#incident-form").addEventListener("submit", event => {
  event.preventDefault();
  const incidents = storedIncidents();
  incidents.unshift({
    id: globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    type: document.querySelector("#incident-type").value,
    date: document.querySelector("#incident-date").value || new Date().toISOString().slice(0, 10),
    notes: document.querySelector("#incident-notes").value.trim()
  });
  if (saveIncidents(incidents)) {
    document.querySelector("#incident-notes").value = "";
    renderIncidents();
    showToast("Note saved on this device.");
  }
});

function clearIncidents() {
  if (!storedIncidents().length) {
    showToast("There are no saved notes to clear.");
    return;
  }
  if (!window.confirm("Delete all incident notes saved by Sentra in this browser?")) return;
  if (saveIncidents([])) {
    renderIncidents();
    showToast("Local incident notes cleared.");
  }
}
document.querySelector("#clear-incidents").addEventListener("click", clearIncidents);
document.querySelector("#clear-all-data").addEventListener("click", clearIncidents);

function answerQuestion(question) {
  const text = question.toLowerCase();
  if (/clicked|open(ed)? (a )?(link|file)|downloaded/.test(text)) return "Close the page and don't enter details or approve prompts. If you shared a password, change it from the official site on a trusted device and sign out other sessions. If you entered payment details, call your bank using its official number.";
  if (/phish|suspicious|scam|fake|message|email|text/.test(text)) return "Don't reply, click, or share verification codes. Check the sender and web address carefully, then contact the organization using its official app or a number you already trust. You can paste the URL into Link check without opening it.";
  if (/password|passphrase|sign.?in|account/.test(text)) return "Use a unique, long password for each account and store it in a password manager. Turn on multi-factor authentication, starting with your email. Never share a one-time code with someone who contacted you.";
  if (/hack|compromis|taken over|locked out/.test(text)) return "From a trusted device, secure your email first, change the affected account password, sign out other sessions, and enable multi-factor authentication. Contact the service through its official recovery page. Save dates and messages as evidence.";
  if (/camera|qr code/.test(text)) return "A QR code can hide a link. Use QR safety to preview its destination before opening it. Camera access is optional and starts only after you press Allow camera & scan.";
  if (/offline|internet/.test(text)) return "The link checker, password estimate, incident notes, and this guide run locally. Voice recognition and external links may need internet. Offline app caching works when the site is served over HTTPS or localhost.";
  if (/help|what can you do|hello|hi\b/.test(text)) return "I can offer practical next steps for suspicious links, phishing, passwords, account concerns, QR codes, and offline use. I work from built-in guidance; I'm not a live threat scanner or emergency service.";
  return "I can help with suspicious messages, links, passwords, account access, QR codes, and basic next steps. For urgent financial loss or immediate danger, contact your bank or local emergency services through a trusted channel.";
}

function respondToAssistant(question, speak = false) {
  const answer = answerQuestion(question);
  document.querySelector("#assistant-reply").textContent = answer;
  if (speak && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(answer);
    window.speechSynthesis.speak(utterance);
  }
}
document.querySelector("#assistant-form").addEventListener("submit", event => {
  event.preventDefault();
  const input = document.querySelector("#assistant-input");
  const question = input.value.trim();
  if (!question) return;
  respondToAssistant(question);
  input.value = "";
});

document.querySelector("#voice-button").addEventListener("click", () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const assistantInput = document.querySelector("#assistant-input");
  if (!window.isSecureContext) {
    showToast("Voice input requires HTTPS. You can still type your question.");
    assistantInput.focus();
    return;
  }
  if (!SpeechRecognition) {
    assistantInput.focus();
    showToast("This browser has no speech-to-text support. Try your keyboard's microphone/dictation, or type instead.");
    return;
  }
  if (recognition) {
    recognition.stop();
    return;
  }
  recognition = new SpeechRecognition();
  recognition.lang = navigator.language || "en-US";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  const button = document.querySelector("#voice-button");
  button.classList.add("listening");
  button.setAttribute("aria-label", "Stop voice input");
  button.setAttribute("aria-pressed", "true");
  showToast("Listening. Your browser may process voice audio online.");
  recognition.onresult = event => {
    const transcript = event.results?.[0]?.[0]?.transcript?.trim();
    if (!transcript) {
      showToast("No speech was recognized. Try again or type your question.");
      return;
    }
    assistantInput.value = transcript;
    respondToAssistant(transcript, true);
  };
  recognition.onerror = event => {
    const messages = {
      "not-allowed": "Allow microphone access for this site in your browser settings, then try again.",
      "service-not-allowed": "The browser's speech service is blocked. Try your keyboard's dictation or type instead.",
      "network": "The browser's speech service could not connect. Check the connection or use dictation.",
      "no-speech": "No speech was detected. Check your microphone and try again.",
      "audio-capture": "No microphone was available. Check the device's microphone settings.",
      "language-not-supported": "This browser does not support speech recognition for the selected language."
    };
    if (event.error !== "aborted") showToast(messages[event.error] || `Voice input failed (${event.error}). You can type instead.`);
  };
  recognition.onend = () => {
    recognition = null;
    button.classList.remove("listening");
    button.setAttribute("aria-label", "Ask using your voice");
    button.setAttribute("aria-pressed", "false");
  };
  try {
    recognition.start();
  } catch (error) {
    console.error("Sentra voice recognition failed to start.", error);
    recognition = null;
    button.classList.remove("listening");
    button.setAttribute("aria-label", "Ask using your voice");
    button.setAttribute("aria-pressed", "false");
    const message = error.name === "NotAllowedError"
      ? "Allow microphone access for this site in your browser settings, then try again."
      : `Voice input couldn't start (${error.name}). You can type instead.`;
    showToast(message);
  }
});

function stopCamera() {
  if (scanTimer) window.clearInterval(scanTimer);
  scanTimer = null;
  if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
  cameraStream = null;
  const video = document.querySelector("#camera-video");
  video.srcObject = null;
  video.hidden = true;
  document.querySelector("#camera-placeholder").hidden = false;
  document.querySelector("#stop-camera").hidden = true;
  document.querySelector("#start-camera").hidden = false;
  document.querySelector("#camera-frame").classList.remove("scanning");
}

document.querySelector("#start-camera").addEventListener("click", async () => {
  const result = document.querySelector("#qr-result");
  result.hidden = true;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    showToast("Camera access requires HTTPS or localhost and a supported browser.");
    return;
  }
  if (typeof window.jsQR !== "function") {
    showToast("The QR decoder did not load. Reload the page and try again.");
    return;
  }
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    const video = document.querySelector("#camera-video");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas image processing is unavailable.");
    video.srcObject = cameraStream;
    video.hidden = false;
    document.querySelector("#camera-placeholder").hidden = true;
    document.querySelector("#start-camera").hidden = true;
    document.querySelector("#stop-camera").hidden = false;
    document.querySelector("#camera-frame").classList.add("scanning");
    await video.play();
    let checking = false;
    scanTimer = window.setInterval(async () => {
      if (checking || !video.videoWidth) return;
      checking = true;
      try {
        const scale = Math.min(1, 960 / video.videoWidth);
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const frame = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = window.jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "attemptBoth" });
        if (code?.data) {
          stopCamera();
          renderResult(result, inspectUrl(code.data));
        }
      } catch (error) {
        console.error("Sentra could not process a camera frame.", error);
        stopCamera();
        showToast("QR scanning stopped because this camera frame could not be processed.");
      } finally {
        checking = false;
      }
    }, 300);
  } catch (error) {
    console.warn("Sentra camera access was unavailable.", error);
    stopCamera();
    const messages = {
      "NotAllowedError": "Camera permission was denied. Allow camera access for this site and try again.",
      "NotFoundError": "No camera was found on this device.",
      "NotReadableError": "The camera is busy in another app. Close it there and try again.",
      "OverconstrainedError": "This camera cannot use the requested mode. Try another camera or browser."
    };
    showToast(messages[error.name] || `Camera couldn't start (${error.message || error.name}). Check permission and try again.`);
  }
});
document.querySelector("#stop-camera").addEventListener("click", stopCamera);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopCamera();
});

renderIncidents();
