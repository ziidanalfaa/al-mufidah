/* ============================================================
   Utilitas umum — format, tanggal, validasi, toast, modal
   ============================================================ */
"use strict";

const HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
const BULAN = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];

function esc(v) {
  if (v === null || v === undefined) return "";
  return String(v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function uid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}
function initials(name) {
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
}
function fmtRp(n) {
  const v = Math.round(Number(n) || 0);
  return "Rp" + v.toLocaleString("id-ID");
}
function fmtRpSpace(n) {
  const v = Math.round(Number(n) || 0);
  return "Rp " + v.toLocaleString("id-ID");
}
function fmtNum(n) { return (Number(n) || 0).toLocaleString("id-ID"); }
function parseMoney(v) {
  const digits = String(v || "").replace(/[^\d]/g, "");
  return digits ? parseInt(digits, 10) : 0;
}
function moneyInputFormat(v) {
  const n = parseMoney(v);
  return n ? n.toLocaleString("id-ID") : "";
}
function pad2(n) { return String(n).padStart(2, "0"); }
function todayISO() {
  const d = new Date();
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}
function nowISO() { return new Date().toISOString(); }
function thisPeriod() {
  const d = new Date();
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1);
}
function periodLabel(p) {
  if (!p) return "-";
  const [y, m] = String(p).split("-").map(Number);
  return (BULAN[(m || 1) - 1] || "") + " " + (y || "");
}
function fmtDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  if (isNaN(d)) return iso;
  return d.getDate() + " " + BULAN[d.getMonth()] + " " + d.getFullYear();
}
function fmtDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d)) return "-";
  return fmtDate(iso) + " • " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
}
function dayNameLong(iso) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  if (isNaN(d)) return "";
  const idx = (d.getDay() + 6) % 7;
  return HARI[idx];
}
function todayDow() { /* 1=Senin .. 7=Minggu */
  const g = new Date().getDay();
  return g === 0 ? 7 : g;
}
function salamWaktu() {
  const h = new Date().getHours();
  if (h < 10) return "Selamat pagi";
  if (h < 15) return "Selamat siang";
  if (h < 19) return "Selamat sore";
  return "Selamat malam";
}
function isPast(isoDate) {
  if (!isoDate) return false;
  return String(isoDate).slice(0, 10) < todayISO();
}
function daysUntil(isoDate) {
  if (!isoDate) return null;
  const a = new Date(todayISO() + "T00:00:00");
  const b = new Date(String(isoDate).slice(0, 10) + "T00:00:00");
  return Math.round((b - a) / 86400000);
}
function ceilTo500(n) {
  const v = Number(n) || 0;
  if (v <= 0) return 0;
  return Math.ceil(v / 500) * 500;
}
function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 800);
}
function debounce(fn, ms) {
  let t = null;
  return function () {
    const args = arguments, self = this;
    clearTimeout(t);
    t = setTimeout(() => fn.apply(self, args), ms || 250);
  };
}

/* ---------- Toast ---------- */
function toast(msg, isError) {
  let wrap = document.querySelector(".toast-wrap");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "toast-wrap";
    document.body.appendChild(wrap);
  }
  const el = document.createElement("div");
  el.className = "toast" + (isError ? " error" : "");
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => { el.style.opacity = "0"; el.style.transition = ".3s"; }, 3200);
  setTimeout(() => el.remove(), 3600);
}

/* ---------- Modal ---------- */
function openModal(html, opts) {
  closeModal(true);
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.id = "modal-root";
  overlay.innerHTML = '<div class="modal-sheet" role="dialog" aria-modal="true">' +
    '<div class="sheet-handle"></div>' + html + "</div>";
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) closeModal(); });
  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";
  return overlay;
}
function closeModal(instant) {
  const el = document.getElementById("modal-root");
  if (el) el.remove();
  document.body.style.overflow = "";
  if (window.__cameraCleanup) { try { window.__cameraCleanup(); } catch (e) {} window.__cameraCleanup = null; }
  if (!instant) { /* no-op */ }
}
function sheetHead(title, sub) {
  return '<div class="sheet-head"><div><h3>' + esc(title) + "</h3>" +
    (sub ? "<p>" + esc(sub) + "</p>" : "") + "</div>" +
    '<button type="button" class="sheet-close" data-action="close-modal" aria-label="Tutup">✕</button></div>';
}
let __confirmCb = null;
function confirmAction(title, msg, okLabel, cb) {
  __confirmCb = cb;
  openModal(
    sheetHead(title, "") +
    '<p style="font-size:14px;color:var(--muted);white-space:pre-line">' + esc(msg) + "</p>" +
    '<div style="display:flex;gap:10px;margin-top:20px">' +
      '<button type="button" class="btn btn-ghost flex-1" data-action="close-modal">Batal</button>' +
      '<button type="button" class="btn ' + ((okLabel || "").toLowerCase().includes("hapus") || (okLabel || "").toLowerCase().includes("tolak") ? "btn-danger" : "btn-primary") + ' flex-1" data-action="confirm-ok">' + esc(okLabel || "Ya, lanjutkan") + "</button>" +
    "</div>"
  );
}

/* ---------- Validasi berkas ---------- */
function validatePaymentFile(file) {
  if (!file) return "Pilih berkas terlebih dahulu.";
  const okTypes = ["image/jpeg", "image/png", "application/pdf"];
  const okExt = /\.(jpg|jpeg|png|pdf)$/i;
  if (!okTypes.includes(file.type) && !okExt.test(file.name)) return "Bukti bayar harus JPG, PNG, atau PDF.";
  if (file.size > 2 * 1024 * 1024) return "Ukuran berkas maksimal 2 MB.";
  return "";
}
function validatePhotoFile(file) {
  if (!file) return "Pilih foto terlebih dahulu.";
  if (!/^image\/(jpeg|png)$/.test(file.type) && !/\.(jpg|jpeg|png)$/i.test(file.name)) return "Foto harus JPG atau PNG.";
  if (file.size > 4 * 1024 * 1024) return "Ukuran foto maksimal 4 MB.";
  return "";
}
function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}
/* Kompresi gambar lewat canvas -> dataURL jpeg (hemat penyimpanan) */
function compressImageFile(file, maxW) {
  maxW = maxW || 900;
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxW / img.width);
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}

function roleLabel(role) {
  if (role === "ketua") return "Ketua Asrama";
  if (role === "admin") return "Admin";
  return "Anggota";
}
function statusProfileBadge(st) {
  if (st === "aktif") return '<span class="badge b-green">Aktif</span>';
  if (st === "pending") return '<span class="badge b-amber">Menunggu konfirmasi</span>';
  return '<span class="badge b-gray">Nonaktif</span>';
}
const STATUS_BILL = {
  belum_bayar: { label: "Belum Bayar", cls: "b-red" },
  menunggu: { label: "Menunggu Verifikasi", cls: "b-amber" },
  lunas: { label: "Lunas", cls: "b-green" },
  ditolak: { label: "Ditolak", cls: "b-red" },
  bebas: { label: "Dibebaskan", cls: "b-purple" }
};
function billStatusBadge(st) {
  const s = STATUS_BILL[st] || STATUS_BILL.belum_bayar;
  return '<span class="badge ' + s.cls + '">' + s.label + "</span>";
}
const STATUS_ATTEND = {
  hadir: { label: "Hadir", cls: "b-green", icon: "✓" },
  izin: { label: "Izin", cls: "b-blue", icon: "✎" },
  sakit: { label: "Sakit", cls: "b-purple", icon: "+" },
  alpa: { label: "Alpa", cls: "b-red", icon: "✕" }
};
function attendBadge(st) {
  if (!st) return '<span class="badge b-gray">Belum absen</span>';
  const s = STATUS_ATTEND[st] || STATUS_ATTEND.hadir;
  return '<span class="badge ' + s.cls + '">' + s.label + "</span>";
}
