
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
let subtitleBlobUrl = null;
let subtitleLoadId = 0;

// Cloudflare Worker
const VTT_PROXY = "https://winter-king-4f31.alfredawakeford.workers.dev";

playPauseBtn.disabled = true;
fullscreenBtn.disabled = true;
volumeBtn.disabled = true;
volumeSlider.disabled = true;
sourceBtn.disabled = true;

/* ---------- Controls visibility ---------- */

const IDLE_TIMEOUT = 5000;
let hideTimer = null;
let lastPointerPos = { x: null, y: null };

function showControls() {
    controls.classList.add("controls-visible");
    playerWrapper.classList.remove("hide-cursor");
    clearTimeout(hideTimer);

    if (!video.paused) {
        hideTimer = setTimeout(hideControls, IDLE_TIMEOUT);
    }
}

function hideControls() {
    if (video.paused) return;

    controls.classList.remove("controls-visible");
    playerWrapper.classList.add("hide-cursor");
}

function handleActivity(e) {
    if (e.type === "pointermove") {
        if (
            e.clientX === lastPointerPos.x &&
            e.clientY === lastPointerPos.y
        ) return;

        lastPointerPos.x = e.clientX;
        lastPointerPos.y = e.clientY;
    }

    showControls();
}

["pointermove", "pointerdown", "wheel"].forEach(evt =>
    playerWrapper.addEventListener(evt, handleActivity)
);

playerWrapper.addEventListener("pointerleave", () => {
    if (!isDragging) hideControls();
});

video.addEventListener("play", showControls);
video.addEventListener("pause", showControls);

/* ---------- Load video ---------- */

loadBtn.addEventListener("click", async () => {

    let url = videoUrl.value.trim();
    let url2 = videoUrl2.value.trim();
    let subUrl = subtitleUrl.value.trim();

    if (!url) return;

    // Add https:// if missing
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
        url = "https://" + url;
    }

    if (url2 && !url2.startsWith("http://") && !url2.startsWith("https://")) {
        url2 = "https://" + url2;
    }

    if (subUrl && !subUrl.startsWith("http://") && !subUrl.startsWith("https://")) {
        subUrl = "https://" + subUrl;
    }

    if (url2) {
        sourceGroup.classList.remove("source-hidden");
    } else {
        sourceGroup.classList.add("source-hidden");
    }

    subtitleBtn.hidden = !subUrl;

    video.dataset.url1 = url;
    video.dataset.url2 = url2;

    // Start loading video immediately
    video.src = url;
    video.load();

    // --- SUBTITLE LOADING THROUGH CLOUDFLARE ---

    const thisSubtitleLoad = ++subtitleLoadId;

    subtitleTrack.track.mode = "disabled";
    subtitleTrack.removeAttribute("src");

    if (subtitleBlobUrl) {
        URL.revokeObjectURL(subtitleBlobUrl);
        subtitleBlobUrl = null;
    }

    subtitlesOn = false;
    subtitleBtn.classList.add("off");
    subtitleBtn.hidden = !subUrl;
    subtitleBtn.disabled = !subUrl;

    if (subUrl) {
        try {

            const subtitleResponse = await fetch(
                VTT_PROXY + "/fetch?url=" + encodeURIComponent(subUrl)
            );

            if (!subtitleResponse.ok) {
                throw new Error(
                    "Subtitle request failed: HTTP " +
                    subtitleResponse.status
                );
            }

            // Retrieve original VTT text without modifying it
            const vttText = await subtitleResponse.text();

            // Ignore outdated requests
            if (thisSubtitleLoad !== subtitleLoadId) return;

            // Convert to Blob URL for video text track
            const vttBlob = new Blob([vttText], {
                type: "text/vtt;charset=utf-8"
            });

            subtitleBlobUrl = URL.createObjectURL(vttBlob);
            subtitleTrack.src = subtitleBlobUrl;

            subtitleTrack.track.mode = "disabled";

            subtitleTrack.addEventListener("load", () => {
                if (thisSubtitleLoad === subtitleLoadId) {
                    console.log("Subtitles loaded successfully.");
                }
            }, { once: true });

        } catch (error) {

            if (thisSubtitleLoad === subtitleLoadId) {
                subtitleBtn.hidden = true;
                subtitleBtn.disabled = true;

                console.error("Could not load subtitles:", error);
            }
        }
    }

    applySubtitleState();

    playPauseBtn.disabled = false;
    fullscreenBtn.disabled = false;
    volumeBtn.disabled = false;
    volumeSlider.disabled = false;
    sourceBtn.disabled = false;

    currentSource = 1;
    updateSourceUI();

    playPauseBtn.textContent = "▷";

    showControls();
});

/* ---------- Play / Pause ---------- */

playPauseBtn.addEventListener("click", () => {
    if (video.paused) {
        video.play();
        playPauseBtn.textContent = "I I";
    } else {
        video.pause();
        playPauseBtn.textContent = "▷";
    }
});

video.addEventListener("ended", () => {
    playPauseBtn.textContent = "▷";
});

/* ---------- Volume ---------- */

function updateVolumeUI() {
    const percent = video.muted
        ? 0
        : Math.round(video.volume * 100);

    volumePercent.textContent = percent + "%";
    volumeSlider.value = percent;
    volumeBtn.textContent = percent === 0 ? "🔈" : "🔊";
}

volumeSlider.addEventListener("input", () => {
    video.volume = volumeSlider.value / 100;
    video.muted = Number(volumeSlider.value) === 0;
});

volumeBtn.addEventListener("click", () => {
    video.muted = !video.muted;
});

video.addEventListener("volumechange", updateVolumeUI);
updateVolumeUI();

/* ---------- Fullscreen ---------- */

fullscreenBtn.addEventListener("click", () => {
    if (!document.fullscreenElement) {
        playerWrapper.requestFullscreen().catch(err => {
            console.warn("Fullscreen failed:", err.message);
        });
    } else {
        document.exitFullscreen();
    }
});

document.addEventListener("fullscreenchange", () => {
    fullscreenBtn.textContent = "⛶";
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
    const percent = duration
        ? (video.currentTime / duration) * 100
        : 0;

    timelineProgress.style.width = percent + "%";
    timelineHandle.style.left = percent + "%";

    timeDisplay.textContent =
        `${formatTime(video.currentTime)} / ${formatTime(duration)}`;
}

video.addEventListener("timeupdate", updateTimeline);
video.addEventListener("loadedmetadata", updateTimeline);

function seekToClientX(clientX) {
    const rect = timeline.getBoundingClientRect();

    if (rect.width === 0 || !video.duration) return;

    const x = Math.min(
        Math.max(clientX - rect.left, 0),
        rect.width
    );

    video.currentTime = (x / rect.width) * video.duration;

    updateTimeline();
}

timeline.addEventListener("pointerdown", e => {
    if (!video.src) return;

    isDragging = true;
    timeline.setPointerCapture(e.pointerId);

    seekToClientX(e.clientX);
});

timeline.addEventListener("pointermove", e => {
    if (isDragging) seekToClientX(e.clientX);
});

["pointerup", "pointercancel"].forEach(evt =>
    timeline.addEventListener(evt, () => {
        isDragging = false;
    })
);

timeline.addEventListener("wheel", e => {
    if (!video.duration) return;

    e.preventDefault();

    const step = (e.deltaY || e.deltaX) > 0 ? 5 : -5;

    video.currentTime = Math.min(
        Math.max(video.currentTime + step, 0),
        video.duration
    );
}, { passive: false });

/* ---------- Source Switching ---------- */

function updateSourceUI() {
    sourceOptions.forEach(opt => {
        const srcNum = Number(opt.dataset.source);

        if (srcNum === currentSource) {
            opt.classList.add("active");
        } else {
            opt.classList.remove("active");
        }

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

        if (srcNum === currentSource) return;

        const newUrl = srcNum === 1
            ? video.dataset.url1
            : video.dataset.url2;

        const wasPlaying = !video.paused;
        const currentTime = video.currentTime;

        video.src = newUrl;
        video.load();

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

    subtitleTrack.track.mode =
        subtitlesOn && hasSubs ? "showing" : "disabled";

    subtitleBtn.classList.toggle("off", !subtitlesOn);
}

subtitleBtn.addEventListener("click", () => {
    subtitlesOn = !subtitlesOn;
    applySubtitleState();
});

subtitleTrack.addEventListener("error", () => {
    console.warn("The browser could not read the VTT subtitle track.");
});

/* ---------- Embedding / Auto-load logic ---------- */

window.addEventListener("DOMContentLoaded", () => {

    const params = new URLSearchParams(window.location.search);
    const paramV = params.get("v");

    if (paramV) {

        document.body.classList.add("embedded");

        videoUrl.value = paramV;

        if (params.get("v2")) {
            videoUrl2.value = params.get("v2");
        }

        if (params.get("sub")) {
            subtitleUrl.value = params.get("sub");
        }

        loadBtn.click();

        if (params.get("autoplay") === "true") {
            video.muted = true;
            video.play().catch(() => {});
        }
    }
});

/* ---------- Loading spinner ---------- */

const spinner = document.getElementById("spinner");

video.addEventListener("loadstart", () => {
    spinner.classList.add("visible");
});

video.addEventListener("waiting", () => {
    spinner.classList.add("visible");
});

["canplay", "playing", "error", "abort"].forEach(evt =>
    video.addEventListener(evt, () => {
        spinner.classList.remove("visible");
    })
);
