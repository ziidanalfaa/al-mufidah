/* ============================================================
   Kamera + GPS untuk absen mandiri.
   - Menampilkan peta lokasi (Leaflet/OpenStreetMap) dari web kita.
   - Memotret selfie/aktivitas dengan kamera (getUserMedia),
     fallback unggah foto berkas.
   - Hasil komposit: foto + peta mini + koordinat + waktu
     dibakar (burn-in) ke gambar -> bukti absen yang jelas.
   ============================================================ */
"use strict";

let __stream = null;
let __leafletMap = null;
let __leafletMarker = null;
let __gps = null; // {lat,lng,accuracy}
let __gpsWatch = null;
let __captureCb = null;
let __activityForCapture = null;

function stopCameraStream() {
  if (__stream) { __stream.getTracks().forEach(t => t.stop()); __stream = null; }
  if (__gpsWatch !== null && navigator.geolocation) {
    try { navigator.geolocation.clearWatch(__gpsWatch); } catch (e) {}
    __gpsWatch = null;
  }
}
window.__cameraCleanup = stopCameraStream;

function openAttendanceCamera(activity, onCaptured) {
  __captureCb = onCaptured;
  __activityForCapture = activity;
  __gps = null;
  window.__attFallbackFoto = null;

  const html =
    sheetHead("Absen Mandiri — Foto + GPS Map", activity.name + " • " + fmtDate(activity.activity_date)) +
    '<div class="alert blue mb-12"><span class="ic">🗺️</span><div>Izinkan lokasi agar posisi Anda tercatat di peta. Foto akan diberi keterangan waktu & koordinat, lalu <b>terhapus otomatis setelah 7 hari</b> (riwayat absen tetap tercatat).</div></div>' +
    '<div class="field"><label>Lokasi Saya (GPS Map)</label><div id="gps-map"></div>' +
      '<div class="gps-chip mt-8" id="gps-status"><span>⏳</span><span>Mencari lokasi… izinkan akses lokasi pada browser.</span></div></div>' +
    '<div class="field"><label>Foto Kegiatan</label>' +
      '<div class="camera-box"><video id="att-video" autoplay playsinline muted></video></div>' +
      '<div class="flex gap-8 mt-8">' +
        '<button type="button" class="btn btn-ghost btn-sm flex-1" data-action="att-start-camera">📷 Nyalakan Kamera</button>' +
        '<label class="btn btn-ghost btn-sm flex-1" style="cursor:pointer">🖼️ Pilih Foto<input type="file" id="att-file" accept="image/*" capture="environment" class="hidden"></label>' +
      "</div>" +
      '<div id="att-preview" class="mt-8"></div>' +
      '<p class="hint">Ambil foto selfie/aktivitas di lokasi kegiatan. Pastikan wajah dan suasana jelas terlihat.</p></div>' +
    '<div id="att-error"></div>' +
    '<button type="button" class="btn btn-primary btn-block" data-action="att-submit">✓ Ambil Foto & Kirim Absen</button>' +
    '<button type="button" class="btn btn-ghost btn-block mt-8" data-action="close-modal">Batal</button>';

  openModal(html);
  initGpsMap();
  startGpsWatch();
  // preview dari berkas (fallback)
  const fileInput = document.getElementById("att-file");
  if (fileInput) {
    fileInput.addEventListener("change", async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      const err = validatePhotoFile(f);
      if (err) { toast(err, true); return; }
      try {
        const dataUrl = await compressImageFile(f, 900);
        showAttPreview(dataUrl);
        window.__attFallbackFoto = dataUrl;
      } catch (e) { toast("Gagal membaca foto.", true); }
    });
  }
}

function showAttPreview(dataUrl) {
  const box = document.getElementById("att-preview");
  if (box) box.innerHTML = '<div class="photo-view"><img src="' + dataUrl + '" alt="Pratinjau foto absen"></div>';
}

function initGpsMap() {
  const el = document.getElementById("gps-map");
  if (!el || !window.L) return;
  try {
    __leafletMap = L.map("gps-map", { zoomControl: true }).setView([-2.5, 118], 5);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: "© OpenStreetMap contributors"
    }).addTo(__leafletMap);
  } catch (e) { console.warn(e); }
  setTimeout(() => { if (__leafletMap) __leafletMap.invalidateSize(); }, 250);
}
function startGpsWatch() {
  const statusEl = document.getElementById("gps-status");
  if (!navigator.geolocation) {
    if (statusEl) statusEl.innerHTML = "<span>⚠️</span><span>Browser ini tidak mendukung GPS. Anda tetap bisa absen dengan foto; koordinat tidak tercatat.</span>";
    return;
  }
  __gpsWatch = navigator.geolocation.watchPosition(
    (pos) => {
      __gps = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy || 0) };
      const mapsUrl = "https://www.google.com/maps?q=" + __gps.lat + "," + __gps.lng;
      if (statusEl) statusEl.innerHTML = "<span>📍</span><span>Lokasi terkunci: " + __gps.lat.toFixed(6) + ", " + __gps.lng.toFixed(6) +
        " (±" + __gps.accuracy + " m) • <a href='" + mapsUrl + "' target='_blank' rel='noopener'>Buka Maps</a></span>";
      if (__leafletMap) {
        if (__leafletMarker) __leafletMarker.setLatLng([__gps.lat, __gps.lng]);
        else __leafletMarker = L.marker([__gps.lat, __gps.lng]).addTo(__leafletMap).bindPopup("Lokasi saya").openPopup();
        __leafletMap.setView([__gps.lat, __gps.lng], 16);
      }
    },
    (err) => {
      if (statusEl) statusEl.innerHTML = "<span>⚠️</span><span>Lokasi ditolak (" + err.message + "). Aktifkan GPS/izin lokasi, lalu buka kembali absen mandiri.</span>";
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
  );
}
async function startAttendanceCamera() {
  const errBox = document.getElementById("att-error");
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("Kamera tidak didukung browser ini. Gunakan tombol Pilih Foto.");
    stopCameraStreamOnly();
    __stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false });
    const video = document.getElementById("att-video");
    if (video) { video.srcObject = __stream; await video.play().catch(() => {}); }
    if (errBox) errBox.innerHTML = "";
    toast("Kamera aktif. Arahkan ke wajah/aktivitas lalu kirim absen.");
  } catch (e) {
    if (errBox) errBox.innerHTML = '<div class="alert red mb-12"><span class="ic">⚠️</span><div>' + esc(e.message || "Kamera tidak dapat diakses.") + '</div></div>';
  }
}
function stopCameraStreamOnly() {
  if (__stream) { __stream.getTracks().forEach(t => t.stop()); __stream = null; }
}

/* Ambil frame video (atau foto terpilih), bakar GPS map mini + teks,
   kembalikan {dataUrl, lat, lng, accuracy} */
async function captureAttendancePhoto() {
  const video = document.getElementById("att-video");
  let sourceImg = null;
  let srcW = 0, srcH = 0;

  if (window.__attFallbackFoto && (!__stream || !video || !video.videoWidth)) {
    sourceImg = await loadImage(window.__attFallbackFoto);
    srcW = sourceImg.width; srcH = sourceImg.height;
  } else if (video && video.videoWidth) {
    const c = document.createElement("canvas");
    c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext("2d").drawImage(video, 0, 0);
    sourceImg = await loadImage(c.toDataURL("image/jpeg", 0.9));
    srcW = sourceImg.width; srcH = sourceImg.height;
  } else if (window.__attFallbackFoto) {
    sourceImg = await loadImage(window.__attFallbackFoto);
    srcW = sourceImg.width; srcH = sourceImg.height;
  } else {
    throw new Error("Belum ada foto. Nyalakan kamera atau pilih foto terlebih dahulu.");
  }

  const outW = Math.min(960, srcW);
  const scale = outW / srcW;
  const outH = Math.round(srcH * scale);
  const bannerH = 118;
  const canvas = document.createElement("canvas");
  canvas.width = outW; canvas.height = outH + bannerH;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(sourceImg, 0, 0, outW, outH);

  // Banner keterangan (pengganti/mini-map dari web kita sendiri)
  ctx.fillStyle = "rgba(12,31,25,0.94)";
  ctx.fillRect(0, outH, outW, bannerH);
  ctx.fillStyle = "#C6A15B";
  ctx.fillRect(0, outH, outW, 5);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 25px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("ABSEN ASRAMA — " + (S.user ? S.user.full_name : ""), 18, outH + 36);
  ctx.font = "400 20px 'Plus Jakarta Sans', sans-serif";
  ctx.fillStyle = "#CFE0D4";
  const tgl = fmtDateTime(nowISO());
  ctx.fillText(tgl + "  •  " + (__activityForCapture ? __activityForCapture.name : ""), 18, outH + 64);
  ctx.font = "400 19px 'Plus Jakarta Sans', sans-serif";
  const coord = __gps ? ("GPS Map: " + __gps.lat.toFixed(6) + ", " + __gps.lng.toFixed(6) + " (±" + __gps.accuracy + " m)  •  maps?q=" + __gps.lat.toFixed(5) + "," + __gps.lng.toFixed(5))
    : "GPS Map: lokasi tidak tersedia";
  ctx.fillText(coord, 18, outH + 92);
  // penanda pin sederhana di kanan banner
  ctx.font = "34px sans-serif";
  ctx.fillText("📍", outW - 56, outH + 70);

  return canvas.toDataURL("image/jpeg", 0.82);
}
/* Dipanggil tombol "Kirim Absen": ambil foto komposit, serahkan ke callback app */
window.submitAttendanceCapture = async function () {
  try {
    const dataUrl = await captureAttendancePhoto();
    window.__attGps = __gps;
    if (__captureCb) {
      await __captureCb({
        dataUrl: dataUrl,
        lat: __gps ? __gps.lat : null,
        lng: __gps ? __gps.lng : null,
        accuracy: __gps ? __gps.accuracy : null
      });
    }
    stopCameraStream();
    closeModal();
  } catch (e) {
    toast(e.message || "Gagal mengambil foto absen.", true);
  }
};
window.__attFallbackFoto = null;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
