const TASHKENT_CENTER = [41.3111, 69.2797];

const STATUS_COLORS = {
  kutilmoqda: '#dc2626',
  jarayonda: '#2563eb',
  aholi_tasdigi_kutilmoqda: '#d97706',
  hal_qilindi: '#0f766e',
  rad_etildi_qayta: '#ea580c',
  shaxsiy_rad_etildi: '#64748b',
  yolg_on_jarima: '#7f1d1d',
};

let publicMap = null;
let publicMarkersLayer = null;
let pickerMap = null;
let pickerMarker = null;

function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function initPublicMap(containerId, reports, { statusLabelFn, onOpenReport }) {
  const el = document.getElementById(containerId);
  const fallbackEl = document.getElementById('public-map-fallback');
  if (!el) return;

  if (typeof window.L === 'undefined') {
    el.hidden = true;
    if (fallbackEl) {
      fallbackEl.hidden = false;
      fallbackEl.innerHTML = renderFallbackMap(reports, statusLabelFn);
      fallbackEl.querySelectorAll('[data-open-report]').forEach((btn) => {
        btn.addEventListener('click', () => onOpenReport(Number(btn.dataset.openReport)));
      });
    }
    return;
  }

  el.hidden = false;
  if (fallbackEl) fallbackEl.hidden = true;

  if (!publicMap) {
    publicMap = window.L.map(el).setView(TASHKENT_CENTER, 12);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(publicMap);
    publicMarkersLayer = window.L.layerGroup().addTo(publicMap);
  }

  publicMarkersLayer.clearLayers();
  for (const r of reports) {
    const color = STATUS_COLORS[r.status] || '#1d5fa7';
    const marker = window.L.circleMarker([r.latitude, r.longitude], {
      radius: 9,
      fillColor: color,
      color: '#ffffff',
      weight: 2.5,
      opacity: 1,
      fillOpacity: 0.92,
    });

    const popupHtml = `
      <div style="min-width:200px;font-family:Segoe UI,sans-serif">
        <div style="font-size:12px;font-weight:700;color:#0c2340">${escapeHtml(r.trackingCode)} • ${escapeHtml(statusLabelFn(r.status))}</div>
        <div style="font-weight:700;margin:4px 0">${escapeHtml(r.title)}</div>
        <div style="font-size:12px;color:#475569;margin-bottom:6px">${escapeHtml(r.tuman)}, ${escapeHtml(r.mahalla)}</div>
        <button type="button" data-map-detail="${r.id}" style="background:#1d5fa7;color:#fff;border:0;border-radius:6px;padding:6px 10px;cursor:pointer;font-weight:600">Batafsil ko'rish</button>
      </div>
    `;
    marker.bindPopup(popupHtml);
    marker.on('popupopen', () => {
      const btn = document.querySelector(`[data-map-detail="${r.id}"]`);
      if (btn) {
        btn.addEventListener('click', () => onOpenReport(r.id));
      }
    });
    marker.addTo(publicMarkersLayer);
  }

  setTimeout(() => {
    publicMap?.invalidateSize();
  }, 150);
}

function renderFallbackMap(reports, statusLabelFn) {
  return `
    <div style="padding:1rem">
      <p style="margin:0 0 0.75rem;font-weight:600;color:#0c2340">Toshkent shahri murojaat nuqtalari (oflayn ro'yxat ko'rinishi):</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:0.75rem">
        ${reports
          .map(
            (r) => `
          <div style="border:1px solid #d4e0ee;border-radius:8px;padding:0.75rem;background:#f8fafc">
            <strong>${escapeHtml(r.trackingCode)}</strong> — ${escapeHtml(statusLabelFn(r.status))}<br>
            <span>${escapeHtml(r.title)}</span><br>
            <small>${escapeHtml(r.tuman)}, ${escapeHtml(r.mahalla)} (${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)})</small><br>
            <button type="button" class="btn btn-secondary btn-sm" style="margin-top:0.45rem" data-open-report="${r.id}">Batafsil</button>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `;
}

export function initPickerMap(containerId, { lat, lng, onSelect }) {
  const el = document.getElementById(containerId);
  if (!el || typeof window.L === 'undefined') return;

  if (!pickerMap) {
    pickerMap = window.L.map(el).setView([lat, lng], 13);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(pickerMap);

    pickerMarker = window.L.marker([lat, lng], { draggable: true }).addTo(pickerMap);
    pickerMarker.on('dragend', () => {
      const pos = pickerMarker.getLatLng();
      onSelect(pos.lat, pos.lng);
    });
    pickerMap.on('click', (e) => {
      pickerMarker.setLatLng(e.latlng);
      onSelect(e.latlng.lat, e.latlng.lng);
    });
  } else {
    pickerMap.setView([lat, lng], 13);
    pickerMarker.setLatLng([lat, lng]);
  }

  setTimeout(() => {
    pickerMap?.invalidateSize();
  }, 150);
}

export function movePickerMap(lat, lng) {
  if (pickerMap && pickerMarker) {
    pickerMap.setView([lat, lng], 13);
    pickerMarker.setLatLng([lat, lng]);
  }
}
