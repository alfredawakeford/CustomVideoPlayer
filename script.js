const video = document.getElementById("video");
const videoUrl = document.getElementById("videoUrl");
const loadBtn = document.getElementById("loadBtn");
const playPauseBtn = document.getElementById("playPauseBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");
const playerWrapper = document.querySelector(".player-wrapper");
const controls = document.getElementById("controls");
const timeline = document.getElementById("timeline");
const timelineProgress = document.getElementById("timelineProgress");
const timelineHandle = document.getElementById("timelineHandle");
const timeDisplay = document.getElementById("timeDisplay");
const volumeBtn = document.getElementById("volumeBtn");
const volumeSlider = document.getElementById("volumeSlider");
const volumePercent = document.getElementById("volumePercent");
const videoUrl2 = document.getElementById("videoUrl2");
const sourceBtn = document.getElementById("sourceBtn");
const sourceOptions = document.querySelectorAll(".source-option");
const sourceGroup = document.querySelector(".source-group");
let currentSource = 1;
const subtitleUrl = document.getElementById("subtitleUrl");
const subtitleBtn = document.getElementById("subtitleBtn");
const subtitleTrack = document.getElementById("subtitleTrack");
let subtitlesOn = false;

playPauseBtn.disabled = true;
fullscreenBtn.disabled = true;
volumeBtn.disabled = true;
volumeSlider.disabled = true;
sourceBtn.disabled = true;

/* ---------- Controls visibility (idle + paused logic)  ---------- */

const IDLE_TIMEOUT = 5000; // 10 seconds
let hideTimer = null;
let lastPointerPos = { x: null, y: null };

function showControls() {
  controls.classList.add("controls-visible");
  playerWrapper.classList.remove("hide-cursor");
  clearTimeout(hideTimer);

  // Only schedule a hide if the video is actually playing
  if (!video.paused) {
    hideTimer = setTimeout(hideControls, IDLE_TIMEOUT);
  }
}

function hideControls() {
  if (video.paused) return; // never hide while paused
  controls.classList.remove("controls-visible");
  playerWrapper.classList.add("hide-cursor");
}

// Filters out "fake" pointermove events — the browser fires these when the
// page changes under a stationary cursor. Same coordinates = not real movement.
function handleActivity(e) {
  if (e.type === "pointermove") {
    if (e.clientX === lastPointerPos.x && e.clientY === lastPointerPos.y) return;
    lastPointerPos.x = e.clientX;
    lastPointerPos.y = e.clientY;
  }
  showControls();
}

["pointermove", "pointerdown", "wheel"].forEach((evt) =>
  playerWrapper.addEventListener(evt, handleActivity)
);

// Bonus consistency: leaving the frame hides the controls right away
playerWrapper.addEventListener("pointerleave", () => {
  if (!isDragging) hideControls();
});

// Paused → show & keep visible. Playing → show & start the countdown
video.addEventListener("play", showControls);
video.addEventListener("pause", showControls);

/* ---------- Load video ---------- */

loadBtn.addEventListener("click", () => {
  let url = videoUrl.value.trim();
  let url2 = videoUrl2.value.trim();
  let subUrl = subtitleUrl.value.trim();
  if (!url) return;

  // Add https:// if missing
  if (!url.startsWith("http://") && !url.startsWith("https://")) url = "https://" + url;
  if (url2 && !url2.startsWith("http://") && !url2.startsWith("https://")) url2 = "https://" + url2;
  if (subUrl && !subUrl.startsWith("http://") && !subUrl.startsWith("https://")) subUrl = "https://" + subUrl;

  // Show/hide source button based on second link
  if (url2) {
    sourceGroup.classList.remove("source-hidden");
  } else {
    sourceGroup.classList.add("source-hidden");
  }

  // Show/hide subtitle button based on subtitle link
  subtitleBtn.hidden = !subUrl;

  // Store both video links so we can switch later
  video.dataset.url1 = url;
  video.dataset.url2 = url2;

  // 1. Clean up old subtitle memory to prevent leaks
  if (subtitleTrack.src && subtitleTrack.src.startsWith('blob:')) {
    URL.revokeObjectURL(subtitleTrack.src);
  }

  // 2. Load (or clear) the subtitle track
  if (subUrl) {
    const corsProxy = "https://corsproxy.io/?";
    const proxiedSubUrl = corsProxy + encodeURIComponent(subUrl);
    
    // Fetch as text and convert to a local Blob URL to bypass strict track CORS
    fetch(proxiedSubUrl)
      .then(response => {
        if (!response.ok) throw new Error("Proxy failed");
        return response.text();
      })
      .then(vttText => {
        const blob = new Blob([vttText], { type: 'text/vtt' });
        subtitleTrack.src = URL.createObjectURL(blob); // Creates a local blob:http://... URL
        applySubtitleState();
      })
      .catch(err => {
        console.warn("Subtitles failed to load:", err);
        subtitleTrack.removeAttribute("src");
        applySubtitleState();
      });
  } else {
    subtitleTrack.removeAttribute("src");
    applySubtitleState();
  }

  video.src = url;
  video.load();

  // Enable all the controls
  playPauseBtn.disabled = false;
  fullscreenBtn.disabled = false;
  volumeBtn.disabled = false;
  volumeSlider.disabled = false;
  sourceBtn.disabled = false;
  subtitleBtn.disabled = false;

  // Reset to the first source and refresh the menu
  currentSource = 1;
  updateSourceUI();

  playPauseBtn.textContent = "▷";

  showControls();
});

/* ---------- Play / Pause ---------- */

playPauseBtn.addEventListener("click", () => {
  if (video.paused) {
    video.play();
    playPauseBtn.textContent = "I I";
  } else {
    video.pause();
    playPauseBtn.textContent = "▷";
  }
});

video.addEventListener("ended", () => {
  playPauseBtn.textContent = "▷";
});

function updateVolumeUI() {
  const percent = video.muted ? 0 : Math.round(video.volume * 100);
  volumePercent.textContent = percent + "%";
  volumeSlider.value = percent;
  volumeBtn.textContent = percent === 0 ? "🔈" : "🔊";
}

volumeSlider.addEventListener("input", () => {
  video.volume = volumeSlider.value / 100;
  video.muted = Number(volumeSlider.value) === 0;
});

volumeBtn.addEventListener("click", () => {
  video.muted = !video.muted; // click = mute/unmute toggle
});

video.addEventListener("volumechange", updateVolumeUI);
updateVolumeUI(); // set initial icon + percentage


/* ---------- Fullscreen ---------- */

fullscreenBtn.addEventListener("click", () => {
  if (!document.fullscreenElement) {
    playerWrapper.requestFullscreen().catch((err) => {
      console.warn("Fullscreen failed:", err.message);
    });
  } else {
    document.exitFullscreen();
  }
});

document.addEventListener("fullscreenchange", () => {
  fullscreenBtn.textContent = document.fullscreenElement
    ? "⛶"
    : "⛶";
});

/* ---------- Timeline + Time display ---------- */

let isDragging = false;

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) seconds = 0;
  seconds = Math.max(0, Math.floor(seconds));

  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;

  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

function updateTimeline() {
  const duration = video.duration || 0;
  const percent = duration ? (video.currentTime / duration) * 100 : 0;

  timelineProgress.style.width = percent + "%";
  timelineHandle.style.left = percent + "%";
  timeDisplay.textContent = `${formatTime(video.currentTime)} / ${formatTime(duration)}`;
}

video.addEventListener("timeupdate", updateTimeline);
video.addEventListener("loadedmetadata", updateTimeline);

function seekToClientX(clientX) {
  const rect = timeline.getBoundingClientRect();
  if (rect.width === 0 || !video.duration) return;
  const x = Math.min(Math.max(clientX - rect.left, 0), rect.width);
  video.currentTime = (x / rect.width) * video.duration;
  updateTimeline();
}

timeline.addEventListener("pointerdown", (e) => {
  if (!video.src) return;
  isDragging = true;
  timeline.setPointerCapture(e.pointerId);
  seekToClientX(e.clientX);
});

timeline.addEventListener("pointermove", (e) => {
  if (isDragging) seekToClientX(e.clientX);
});

["pointerup", "pointercancel"].forEach((evt) =>
  timeline.addEventListener(evt, () => (isDragging = false))
);

timeline.addEventListener(
  "wheel",
  (e) => {
    if (!video.duration) return;
    e.preventDefault();
    const step = (e.deltaY || e.deltaX) > 0 ? 5 : -5;
    video.currentTime = Math.min(
      Math.max(video.currentTime + step, 0),
      video.duration
    );
  },
  { passive: false }
);

/* ---------- Source Switching ---------- */

function updateSourceUI() {
  sourceOptions.forEach(opt => {
    const srcNum = Number(opt.dataset.source);
    if (srcNum === currentSource) {
      opt.classList.add("active");
    } else {
      opt.classList.remove("active");
    }
    // Disable option 2 if no URL was provided for it
    if (srcNum === 2 && !video.dataset.url2) {
      opt.disabled = true;
      opt.style.opacity = "0.5";
      opt.style.cursor = "not-allowed";
    } else {
      opt.disabled = false;
      opt.style.opacity = "1";
      opt.style.cursor = "pointer";
    }
  });
}

sourceOptions.forEach(opt => {
  opt.addEventListener("click", () => {
    if (opt.disabled) return;
    const srcNum = Number(opt.dataset.source);
    if (srcNum === currentSource) return; // Already on this source

    const newUrl = srcNum === 1 ? video.dataset.url1 : video.dataset.url2;
    
    // Remember state so we can resume seamlessly
    const wasPlaying = !video.paused;
    const currentTime = video.currentTime;
    
    video.src = newUrl;
    video.load();
    
    // Resume at the exact same time once the new video loads
    video.addEventListener("loadedmetadata", function resumeTime() {
      video.currentTime = currentTime;
      if (wasPlaying) video.play();
      video.removeEventListener("loadedmetadata", resumeTime);
    }, { once: true });

    currentSource = srcNum;
    updateSourceUI();
  });
});

/* ---------- Subtitles ---------- */

function applySubtitleState() {
  const hasSubs = subtitleTrack.hasAttribute("src");
  subtitleTrack.track.mode = subtitlesOn && hasSubs ? "showing" : "hidden";
  subtitleBtn.classList.toggle("off", !subtitlesOn);
}

subtitleBtn.addEventListener("click", () => {
  subtitlesOn = !subtitlesOn;
  applySubtitleState();
});

subtitleTrack.addEventListener("error", () => {
  console.warn("Subtitles failed to load — the .vtt server may be blocking CORS.");
});

/* ---------- Embedding / Auto-load logic ---------- */
window.addEventListener("DOMContentLoaded", () => {
  // Read the URL parameters
  const params = new URLSearchParams(window.location.search);
  const paramV = params.get("v");
  
  // If a video link was passed in the URL...
  if (paramV) {
    // 1. Hide the inputs and title
    document.body.classList.add("embedded");
    
    // 2. Fill the input boxes behind the scenes
    videoUrl.value = paramV;
    if (params.get("v2")) videoUrl2.value = params.get("v2");
    if (params.get("sub")) subtitleUrl.value = params.get("sub");
    
    // 3. Trigger the exact same loading logic you already built!
    loadBtn.click();
    
    // 4. BONUS: Auto-play if requested (e.g., ?v=link.mp4&autoplay=true)
    if (params.get("autoplay") === "true") {
      video.muted = true; // Browsers require video to be muted to auto-play
      video.play().catch(() => {});
    }
  }
});

/* ---------- Loading spinner ---------- */
const spinner = document.getElementById("spinner");

// Show when a new video starts loading, or playback stalls to buffer
video.addEventListener("loadstart", () => spinner.classList.add("visible"));
video.addEventListener("waiting", () => spinner.classList.add("visible"));

// Hide once enough data is ready, playback resumes, or something fails
["canplay", "playing", "error", "abort"].forEach((evt) =>
  video.addEventListener(evt, () => spinner.classList.remove("visible"))
);
