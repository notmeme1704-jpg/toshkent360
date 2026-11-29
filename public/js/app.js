import { apiFetch, getToken, setToken } from './api.js';
import { initPickerMap, initPublicMap, movePickerMap } from './map.js';

const ROOT_ADMIN_EMAIL = 'notmeme1704@gmail.com';

const STATUS_LABELS = {
  kutilmoqda: "Ko'rib chiqilmoqda",
  jarayonda: 'Jarayonda (Xodim yuborildi)',
  aholi_tasdigi_kutilmoqda: "Aholi tasdig'i kutilmoqda",
  hal_qilindi: 'Hal qilindi (Tasdiqlangan)',
  rad_etildi_qayta: 'Aholi rad etdi (Qayta)',
  shaxsiy_rad_etildi: 'Shaxsiy muammo (Rad etildi)',
  yolg_on_jarima: "Yolg'on xabar (500 000 so'm jarima)",
};

const ROLE_LABELS = {
  aholi: 'Aholi (Fuqaro)',
  mahalla_hokimi: "MFY Fuqarolar Yig'ini Raisi",
  tuman_hokimi: "Tuman Hokimligi Mas'ul Vakili",
  super_admin: 'Shahar Hokimligi Bosh Nazoratchisi',
};

const state = {
  meta: null,
  stats: null,
  user: null,
  reports: [],
  currentView: 'bosh-sahifa',
  selectedMediaFiles: [],
};

function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('uz-UZ', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function showGlobalAlert(message, type = 'info') {
  const el = document.getElementById('global-alert');
  if (!el) return;
  el.textContent = message;
  el.className = `global-alert notice-${type}`;
  el.hidden = false;
  setTimeout(() => {
    el.hidden = true;
  }, 6000);
}

// ---------- MODERN WEB GUIDANCE: POPOVER POLYFILL + RESPONSIVE NAVBAR + DIALOGS ----------
async function setupPlatformEnhancements() {
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    try {
      await import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js');
    } catch {
      // Offline graceful degradation
    }
  }

  // Fallback for dialog[closedby="any"] where unsupported (Safari)
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    }
  }

  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });
  }

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.closeDialog)?.close();
    });
  });

  // Responsive navbar ResizeObserver measurement (modern-web-guidance navbar)
  const header = document.getElementById('site-header');
  const inner = document.getElementById('header-inner');
  const menu = document.getElementById('site-menu');
  if (header && inner && menu) {
    let lastWidth = 0;
    const measureNavbar = () => {
      const wasWide = header.classList.contains('is-wide');
      const wasOpen = !wasWide && menu.matches(':popover-open');
      if (!wasWide && inner.clientWidth <= lastWidth && lastWidth > 0) {
        return;
      }
      lastWidth = inner.clientWidth;

      header.classList.add('is-wide');
      menu.removeAttribute('popover');
      const fitsInline = inner.scrollWidth <= inner.clientWidth;

      if (fitsInline) {
        header.classList.add('is-wide');
        menu.removeAttribute('popover');
      } else {
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        if (wasOpen) {
          try {
            menu.showPopover();
          } catch {
            // ignore
          }
        }
      }
    };

    const ro = new ResizeObserver(measureNavbar);
    ro.observe(header);
    ro.observe(menu);
    measureNavbar();
  }
}

// ---------- NAVIGATION & ROUTING ----------
function navigateTo(viewName) {
  const validViews = [
    'bosh-sahifa',
    'muammolar',
    'muammo-yuborish',
    'biz-haqimizda',
    'kirish',
    'hokim-kabineti',
    'tuman-nazorati',
    'admin-panel',
  ];
  const target = validViews.includes(viewName) ? viewName : 'bosh-sahifa';
  state.currentView = target;

  document.querySelectorAll('.page-view').forEach((sec) => {
    sec.hidden = sec.id !== `view-${target}`;
  });

  document.querySelectorAll('[data-nav]').forEach((link) => {
    if (link.dataset.nav === target) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  // Close mobile popover menu if open
  const menu = document.getElementById('site-menu');
  if (menu && menu.hasAttribute('popover')) {
    try {
      menu.hidePopover();
    } catch {
      // ignore
    }
  }

  if (window.location.hash !== `#${target}`) {
    history.replaceState(null, '', `#${target}`);
  }

  if (target === 'bosh-sahifa') {
    refreshHomeData();
  } else if (target === 'muammolar') {
    loadReports();
  } else if (target === 'muammo-yuborish') {
    prepareSubmitView();
  } else if (target === 'hokim-kabineti') {
    loadHokimDashboard();
  } else if (target === 'tuman-nazorati') {
    loadTumanMonitoring();
  } else if (target === 'admin-panel') {
    loadAdminHokims();
  }

  window.scrollTo({ top: 0, behavior: 'instant' });
}

// ---------- DATA LOADING ----------
async function loadMetaAndSession() {
  state.meta = await apiFetch('/api/meta');
  populateSelects();

  if (getToken()) {
    try {
      const me = await apiFetch('/api/auth/me');
      state.user = me.user;
    } catch {
      setToken('');
      state.user = null;
    }
  }
  updateAuthUI();
}

function populateSelects() {
  if (!state.meta) return;
  const districts = state.meta.districts || [];

  const fillDistrictSelect = (selectEl, includeAllOption = false) => {
    if (!selectEl) return;
    selectEl.innerHTML = includeAllOption ? '<option value="">Barcha tumanlar</option>' : '';
    for (const d of districts) {
      const opt = document.createElement('option');
      opt.value = d.name;
      opt.textContent = d.name;
      selectEl.appendChild(opt);
    }
  };

  const fillMahallaSelect = (tumanName, mahallaEl, includeAllOption = false) => {
    if (!mahallaEl) return;
    mahallaEl.innerHTML = includeAllOption ? '<option value="">Barcha mahallalar</option>' : '';
    const d = districts.find((x) => x.name === tumanName);
    const list = d ? d.mahallas : districts.flatMap((x) => x.mahallas);
    for (const m of list) {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = m;
      mahallaEl.appendChild(opt);
    }
  };

  // Filter selects
  const fTuman = document.getElementById('filter-tuman');
  const fMahalla = document.getElementById('filter-mahalla');
  fillDistrictSelect(fTuman, true);
  fillMahallaSelect('', fMahalla, true);
  fTuman?.addEventListener('change', () => fillMahallaSelect(fTuman.value, fMahalla, true));

  // Report submit selects
  const rCat = document.getElementById('rep-category');
  if (rCat) {
    rCat.innerHTML = '';
    for (const c of state.meta.categories || []) {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      rCat.appendChild(opt);
    }
  }
  const rTuman = document.getElementById('rep-tuman');
  const rMahalla = document.getElementById('rep-mahalla');
  fillDistrictSelect(rTuman, false);
  if (rTuman?.value) fillMahallaSelect(rTuman.value, rMahalla, false);
  rTuman?.addEventListener('change', () => {
    fillMahallaSelect(rTuman.value, rMahalla, false);
    const d = districts.find((x) => x.name === rTuman.value);
    if (d) {
      setPickerCoords(d.lat, d.lng);
      movePickerMap(d.lat, d.lng);
    }
  });

  // Aholi login selects
  const aTuman = document.getElementById('aholi-tuman');
  const aMahalla = document.getElementById('aholi-mahalla');
  fillDistrictSelect(aTuman, false);
  if (aTuman?.value) fillMahallaSelect(aTuman.value, aMahalla, false);
  aTuman?.addEventListener('change', () => fillMahallaSelect(aTuman.value, aMahalla, false));

  // Admin add hokim selects
  const nTuman = document.getElementById('new-hokim-tuman');
  const nMahalla = document.getElementById('new-hokim-mahalla');
  fillDistrictSelect(nTuman, false);
  if (nTuman?.value) fillMahallaSelect(nTuman.value, nMahalla, false);
  nTuman?.addEventListener('change', () => fillMahallaSelect(nTuman.value, nMahalla, false));
}

function updateAuthUI() {
  const loginBtn = document.getElementById('nav-login-btn');
  const userPill = document.getElementById('user-pill');
  const userName = document.getElementById('user-pill-name');
  const userRole = document.getElementById('user-pill-role');

  const navHokim = document.getElementById('nav-hokim-item');
  const navTuman = document.getElementById('nav-tuman-item');
  const navAdmin = document.getElementById('nav-admin-item');

  if (state.user) {
    loginBtn.hidden = true;
    userPill.hidden = false;
    userName.textContent = state.user.fullName;
    userRole.textContent = `${ROLE_LABELS[state.user.role] || state.user.role}${state.user.mahalla ? ` • ${state.user.mahalla}` : ''}`;

    const isHokim = ['mahalla_hokimi', 'tuman_hokimi', 'super_admin'].includes(state.user.role);
    const isTuman = ['tuman_hokimi', 'super_admin'].includes(state.user.role);
    const isRoot =
      state.user.isSuperAdmin && (state.user.email || '').toLowerCase() === ROOT_ADMIN_EMAIL;

    navHokim.hidden = !isHokim;
    navTuman.hidden = !isTuman;
    navAdmin.hidden = !isRoot;

    // Show FAB for aholi users
    const fab = document.getElementById('aholi-fab');
    if (fab) fab.hidden = state.user.role !== 'aholi';
  } else {
    loginBtn.hidden = false;
    userPill.hidden = true;
    navHokim.hidden = true;
    navTuman.hidden = true;
    navAdmin.hidden = true;

    const fab = document.getElementById('aholi-fab');
    if (fab) fab.hidden = true;
  }
}

async function refreshHomeData() {
  try {
    const [stats, repData] = await Promise.all([apiFetch('/api/stats'), apiFetch('/api/reports')]);
    state.stats = stats;
    state.reports = repData.reports || [];

    document.getElementById('stat-total').textContent = String(stats.total || 0);
    document.getElementById('stat-resolved').textContent = String(stats.resolved || 0);
    document.getElementById('stat-review').textContent = String(stats.underReview || 0);
    document.getElementById('stat-awaiting').textContent = String(stats.awaitingVerification || 0);

    initPublicMap('public-map', state.reports, {
      statusLabelFn: (s) => STATUS_LABELS[s] || s,
      onOpenReport: (id) => openReportDialog(id),
    });
  } catch (err) {
    showGlobalAlert(err.message, 'warning');
  }
}

// ---------- MUAMMOLAR LIST ----------
async function loadReports() {
  const params = new URLSearchParams();
  // Aholi users see only their own reports by default
  if (state.user?.role === 'aholi') {
    params.set('mine', '1');
    const heading = document.getElementById('problems-heading');
    if (heading) heading.textContent = 'Mening murojaatlarim';
    // Hide filter panel for aholi
    const filterForm = document.getElementById('problems-filter-form');
    if (filterForm) filterForm.closest('.filter-panel').hidden = true;
  } else {
    const heading = document.getElementById('problems-heading');
    if (heading) heading.textContent = 'Mahalla muammolari reyestri';
    const filterForm = document.getElementById('problems-filter-form');
    if (filterForm) filterForm.closest('.filter-panel').hidden = false;
  }
  const s = document.getElementById('filter-search')?.value.trim();
  const t = document.getElementById('filter-tuman')?.value;
  const m = document.getElementById('filter-mahalla')?.value;
  const st = document.getElementById('filter-status')?.value;
  if (s) params.set('search', s);
  if (t) params.set('tuman', t);
  if (m) params.set('mahalla', m);
  if (st) params.set('status', st);

  const data = await apiFetch(`/api/reports?${params.toString()}`);
  state.reports = data.reports || [];
  renderReportCards('problems-list', state.reports);
}

function renderReportCards(containerId, reports) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (!reports.length) {
    el.innerHTML = `<div class="info-card"><p>Tanlangan mezonlar bo'yicha murojaatlar topilmadi.</p></div>`;
    return;
  }

  el.innerHTML = reports
    .map((r) => {
      const firstImage = (r.media || []).find((m) => m.mediaType === 'image');
      const firstVideo = (r.media || []).find((m) => m.mediaType === 'video');
      let mediaHtml = '';
      if (firstImage) {
        mediaHtml = `<img class="report-cover" src="${escapeHtml(firstImage.url)}" alt="${escapeHtml(r.title)}" loading="lazy">`;
      } else if (firstVideo) {
        mediaHtml = `<video class="report-cover" src="${escapeHtml(firstVideo.url)}" preload="metadata" muted></video>`;
      }

      const hokimContactHtml = r.reporterPhone
        ? `<div class="report-hokim-contact">
             <strong>Aholi:</strong> ${escapeHtml(r.reporterLabel)}<br>
             <strong>Telefon:</strong> <a href="tel:${escapeHtml(r.reporterPhone)}">${escapeHtml(r.reporterPhone)}</a>
           </div>`
        : '';

      const needsResidentVerify =
        r.status === 'aholi_tasdigi_kutilmoqda' &&
        state.user?.role === 'aholi' &&
        (r.reporterId === state.user.id || state.user.mahalla === r.mahalla);

      const canDelete =
        state.user &&
        (state.user.isSuperAdmin || (state.user.role === 'aholi' && r.reporterId === state.user.id));

      return `
        <article class="report-card">
          ${mediaHtml}
          <div class="report-card-body">
            <div class="report-card-top">
              <span class="tracking-code">${escapeHtml(r.trackingCode)}</span>
              <span class="status-badge status-${escapeHtml(r.status)}">${escapeHtml(STATUS_LABELS[r.status] || r.status)}</span>
            </div>
            <h3 class="report-title">${escapeHtml(r.title)}</h3>
            <div class="report-meta">
              <strong>${escapeHtml(r.tuman)}</strong>, ${escapeHtml(r.mahalla)}<br>
              Manzil: ${escapeHtml(r.addressDetail)}<br>
              Toifa: ${escapeHtml(r.category)} • Media: ${(r.media || []).length} ta
            </div>
            ${hokimContactHtml}
            ${
              needsResidentVerify
                ? `<div class="notice-box notice-warning" style="margin:0;padding:0.5rem 0.7rem">Hokim ushbu muammoni hal qilingan deb belgiladi. Tasdiqlash kutilmoqda!</div>`
                : ''
            }
            <div class="report-card-footer">
              <small class="hint">${formatDate(r.createdAt)}</small>
              <div style="display:flex;gap:0.4rem;flex-wrap:wrap">
                ${
                  canDelete
                    ? `<button type="button" class="btn btn-danger btn-sm" data-delete-id="${r.id}">O'chirish</button>`
                    : ''
                }
                <button type="button" class="btn btn-primary btn-sm" data-detail-id="${r.id}">
                  Batafsil va amallar
                </button>
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  el.querySelectorAll('[data-detail-id]').forEach((btn) => {
    btn.addEventListener('click', () => openReportDialog(Number(btn.dataset.detailId)));
  });

  el.querySelectorAll('[data-delete-id]').forEach((btn) => {
    btn.addEventListener('click', () => deleteReportById(Number(btn.dataset.deleteId)));
  });
}

async function deleteReportById(reportId) {
  if (!confirm("Haqiqatan ham ushbu murojaatni o'chirmoqchimisiz?")) return false;
  try {
    await apiFetch(`/api/reports/${reportId}`, { method: 'DELETE' });
    showGlobalAlert("Murojaat muvaffaqiyatli o'chirildi.", 'success');
    await refreshAfterAction();
    return true;
  } catch (err) {
    alert(err.message);
    return false;
  }
}

// ---------- REPORT DETAIL DIALOG (MEDIA + HOKIM ACTIONS + AHOLI VERIFICATION) ----------
async function openReportDialog(reportId) {
  let r = state.reports.find((x) => x.id === reportId);
  if (!r) {
    const data = await apiFetch('/api/reports');
    state.reports = data.reports || [];
    r = state.reports.find((x) => x.id === reportId);
  }
  if (!r) return;

  const dialog = document.getElementById('report-dialog');
  const titleEl = document.getElementById('report-dialog-title');
  const bodyEl = document.getElementById('report-dialog-body');

  titleEl.textContent = `${r.trackingCode} — ${r.title}`;

  const mediaHtml = (r.media || []).length
    ? `<div class="dialog-media-gallery">
         ${r.media
           .map((m) =>
             m.mediaType === 'video'
               ? `<div>
                    <video src="${escapeHtml(m.url)}" controls playsinline></video>
                    <small class="hint">${m.stage === 'hokim_proof' ? 'Hokim dalili' : m.stage === 'resident_verify' ? 'Aholi tasdig\'i' : 'Dastlabki murojaat'} (${escapeHtml(m.originalName)})</small>
                  </div>`
               : `<div>
                    <a href="${escapeHtml(m.url)}" target="_blank" rel="noopener">
                      <img src="${escapeHtml(m.url)}" alt="${escapeHtml(m.originalName)}">
                    </a>
                    <small class="hint">${m.stage === 'hokim_proof' ? 'Hokim dalili' : m.stage === 'resident_verify' ? 'Aholi tasdig\'i' : 'Dastlabki murojaat'} — to'liq ochish uchun bosing</small>
                  </div>`
           )
           .join('')}
       </div>`
    : `<p class="hint">Media fayllar biriktirilmagan.</p>`;

  const isHokim =
    state.user && ['mahalla_hokimi', 'tuman_hokimi', 'super_admin'].includes(state.user.role);
  const isTumanOrAdmin = state.user && ['tuman_hokimi', 'super_admin'].includes(state.user.role);
  const canResidentVerify =
    r.status === 'aholi_tasdigi_kutilmoqda' &&
    state.user?.role === 'aholi' &&
    (r.reporterId === state.user.id || state.user.mahalla === r.mahalla);

  let hokimPanelHtml = '';
  if (isHokim) {
    hokimPanelHtml = `
      <div class="action-panel">
        <h3>Hokim boshqaruvi</h3>
        <p><strong>Aholi telefon raqami:</strong> ${escapeHtml(r.reporterPhone || '—')} | <strong>Pochta:</strong> ${escapeHtml(r.reporterEmail || '—')}</p>
        <div class="field">
          <label for="hokim-action-note">Izoh / Bajarilgan ish hisoboti</label>
          <textarea id="hokim-action-note" rows="2" placeholder="Amalga oshirilgan ish yoki rad etish sababini yozing..."></textarea>
        </div>
        <div class="field">
          <label for="hokim-proof-files">Tasdiqlovchi foto/video (ixtiyoriy)</label>
          <input type="file" id="hokim-proof-files" accept="image/*,video/*" multiple>
        </div>
        <div class="action-btn-row">
          <button type="button" class="btn btn-secondary btn-sm" data-hokim-act="in_progress">Jarayonga olish</button>
          <button type="button" class="btn btn-success btn-sm" data-hokim-act="mark_solved">Hal qilindi (Aholi tasdig'iga yuborish)</button>
          <button type="button" class="btn btn-outline btn-sm" data-hokim-act="reject_private">Shaxsiy muammo (Rad etish)</button>
        </div>
      </div>
    `;
  }

  let tumanPanelHtml = '';
  if (isTumanOrAdmin) {
    tumanPanelHtml = `
      <div class="action-panel">
        <h3>Tuman hokimi nazorat topshirig'i</h3>
        <div class="field">
          <label for="tuman-esc-note">Mahalla hokimiga ogohlantirish / topshiriq</label>
          <input type="text" id="tuman-esc-note" placeholder="Masalan: 24 soat ichida joyiga chiqib hal qilinsin">
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="tuman-esc-btn">Topshiriq yuborish</button>
      </div>
    `;
  }

  let residentPanelHtml = '';
  if (canResidentVerify) {
    residentPanelHtml = `
      <div class="action-panel">
        <h3>Aholi tasdig'i (Bajarilgan ishni tekshirish)</h3>
        <p>Mahalla hokimi muammoni hal qilingan deb belgiladi. Amalda muammo hal bo'ldimi?</p>
        <div class="field">
          <label for="resident-verify-note">Izohingiz</label>
          <textarea id="resident-verify-note" rows="2" placeholder="Ish sifati haqida fikringizni yozing..."></textarea>
        </div>
        <div class="field">
          <label for="resident-verify-files">Natija fotosurati yoki videosi (ixtiyoriy)</label>
          <input type="file" id="resident-verify-files" accept="image/*,video/*" multiple>
        </div>
        <div class="action-btn-row">
          <button type="button" class="btn btn-success" data-resident-verify="approve">Tasdiqlayman, muammo hal qilindi</button>
          <button type="button" class="btn btn-danger" data-resident-verify="reject">Rad etaman, hal qilinmagan</button>
        </div>
      </div>
    `;
  }

  bodyEl.innerHTML = `
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.75rem">
      <span class="status-badge status-${escapeHtml(r.status)}">${escapeHtml(STATUS_LABELS[r.status] || r.status)}</span>
      <small class="hint">Shartlar tasdiqlangan vaqt: ${formatDate(r.termsAcceptedAt)}</small>
    </div>
    <p><strong>Toifa:</strong> ${escapeHtml(r.category)}</p>
    <p><strong>Joylashuv:</strong> ${escapeHtml(r.tuman)}, ${escapeHtml(r.mahalla)} — ${escapeHtml(r.addressDetail)} (${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)})</p>
    <p><strong>Muallif:</strong> ${escapeHtml(r.reporterLabel)}</p>
    <p><strong>Tavsif:</strong> ${escapeHtml(r.description)}</p>
    ${r.assignedHokimName ? `<p><strong>Mas'ul mahalla hokimi:</strong> ${escapeHtml(r.assignedHokimName)}</p>` : ''}
    ${r.hokimNote ? `<div class="notice-box notice-info"><strong>Hokim izohi:</strong> ${escapeHtml(r.hokimNote)}</div>` : ''}
    ${r.residentVerificationNote ? `<div class="notice-box notice-success"><strong>Aholi tasdig'i:</strong> ${escapeHtml(r.residentVerificationNote)}</div>` : ''}
    ${r.tumanEscalationNote ? `<div class="notice-box notice-warning"><strong>Tuman hokimi nazorati:</strong> ${escapeHtml(r.tumanEscalationNote)}</div>` : ''}
    ${r.fineAmountUzs > 0 ? `<div class="form-error">Qo'llanilgan jarima: ${r.fineAmountUzs.toLocaleString('uz-UZ')} so'm (${escapeHtml(r.fineReason)})</div>` : ''}

    <h3>Biriktirilgan foto va videolar</h3>
    ${mediaHtml}
    ${residentPanelHtml}
    ${hokimPanelHtml}
    ${tumanPanelHtml}
    ${
      state.user && (state.user.isSuperAdmin || (state.user.role === 'aholi' && r.reporterId === state.user.id))
        ? `<div class="action-panel" style="border-color:#fecaca;background:#fef2f2">
             <button type="button" class="btn btn-danger btn-sm" id="dialog-delete-report-btn">Muammoni o'chirish</button>
           </div>`
        : ''
    }
  `;

  document.getElementById('dialog-delete-report-btn')?.addEventListener('click', async () => {
    const ok = await deleteReportById(r.id);
    if (ok) dialog.close();
  });

  bodyEl.querySelectorAll('[data-hokim-act]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const fd = new FormData();
        fd.append('action', btn.dataset.hokimAct);
        fd.append('note', document.getElementById('hokim-action-note')?.value || '');
        const proofInput = document.getElementById('hokim-proof-files');
        if (proofInput?.files?.length) {
          for (const f of proofInput.files) fd.append('proofMedia', f);
        }
        await apiFetch(`/api/reports/${r.id}/hokim-action`, { method: 'PATCH', body: fd });
        dialog.close();
        showGlobalAlert("Murojaat holati muvaffaqiyatli yangilandi.", 'success');
        await refreshAfterAction();
      } catch (err) {
        alert(err.message);
      }
    });
  });

  bodyEl.querySelectorAll('[data-resident-verify]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const fd = new FormData();
        fd.append('decision', btn.dataset.residentVerify);
        fd.append('note', document.getElementById('resident-verify-note')?.value || '');
        const verifyInput = document.getElementById('resident-verify-files');
        if (verifyInput?.files?.length) {
          for (const f of verifyInput.files) fd.append('verifyMedia', f);
        }
        await apiFetch(`/api/reports/${r.id}/resident-verify`, { method: 'POST', body: fd });
        dialog.close();
        showGlobalAlert("Tasdiqlash qaroringiz saqlandi.", 'success');
        await refreshAfterAction();
      } catch (err) {
        alert(err.message);
      }
    });
  });

  document.getElementById('tuman-esc-btn')?.addEventListener('click', async () => {
    try {
      const note = document.getElementById('tuman-esc-note')?.value || '';
      await apiFetch(`/api/tuman/escalate/${r.id}`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      });
      dialog.close();
      showGlobalAlert("Tuman hokimi nazorat topshirig'i yuborildi.", 'success');
      await refreshAfterAction();
    } catch (err) {
      alert(err.message);
    }
  });

  dialog.showModal();
}

async function refreshAfterAction() {
  await refreshHomeData();
  if (state.currentView === 'muammolar') await loadReports();
  if (state.currentView === 'hokim-kabineti') await loadHokimDashboard();
  if (state.currentView === 'tuman-nazorati') await loadTumanMonitoring();
}

// ---------- SUBMIT REPORT VIEW (MANDATORY CHECKBOX + MULTI MEDIA) ----------
function setPickerCoords(lat, lng) {
  document.getElementById('rep-lat').value = String(lat);
  document.getElementById('rep-lng').value = String(lng);
  document.getElementById('rep-coords-text').textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

function prepareSubmitView() {
  const gate = document.getElementById('submit-auth-gate');
  const form = document.getElementById('report-submit-form');
  if (!state.user) {
    gate.hidden = false;
    form.hidden = true;
    return;
  }
  gate.hidden = true;
  form.hidden = false;

  // Pre-fill resident's district & mahalla if available
  const tumanSel = document.getElementById('rep-tuman');
  const mahallaSel = document.getElementById('rep-mahalla');
  if (state.user.tuman && [...tumanSel.options].some((o) => o.value === state.user.tuman)) {
    tumanSel.value = state.user.tuman;
    tumanSel.dispatchEvent(new Event('change'));
    if (state.user.mahalla && [...mahallaSel.options].some((o) => o.value === state.user.mahalla)) {
      mahallaSel.value = state.user.mahalla;
    }
  }

  const lat = Number(document.getElementById('rep-lat').value) || 41.2995;
  const lng = Number(document.getElementById('rep-lng').value) || 69.2401;
  initPickerMap('picker-map', {
    lat,
    lng,
    onSelect: (newLat, newLng) => setPickerCoords(newLat, newLng),
  });

  syncReportTermsState();
}

function syncReportTermsState() {
  const cb = document.getElementById('rep-terms-checkbox');
  const btn = document.getElementById('rep-submit-btn');
  const warn = document.getElementById('rep-terms-warning');
  if (!cb || !btn || !warn) return;
  const checked = cb.checked;
  btn.disabled = !checked;
  warn.hidden = checked;
}

function renderMediaQueue() {
  const grid = document.getElementById('rep-media-preview');
  if (!grid) return;
  grid.innerHTML = '';

  state.selectedMediaFiles.forEach((file, idx) => {
    const card = document.createElement('div');
    card.className = 'media-thumb-card';
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/');

    card.innerHTML = isVideo
      ? `<video src="${url}" controls muted></video>`
      : `<img src="${url}" alt="${escapeHtml(file.name)}">`;

    const meta = document.createElement('div');
    meta.className = 'media-thumb-meta';
    const sizeKb = Math.round(file.size / 1024);
    meta.innerHTML = `<span>${sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`}</span>`;

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'link-button';
    rmBtn.textContent = "O'chirish";
    rmBtn.addEventListener('click', () => {
      state.selectedMediaFiles.splice(idx, 1);
      renderMediaQueue();
    });

    meta.appendChild(rmBtn);
    card.appendChild(meta);
    grid.appendChild(card);
  });
}

// ---------- LOGIN HANDLERS ----------
function syncAholiTermsState() {
  const cb = document.getElementById('aholi-terms-checkbox');
  const btn = document.getElementById('aholi-login-submit');
  const warn = document.getElementById('aholi-terms-warning');
  if (!cb || !btn || !warn) return;
  btn.disabled = !cb.checked;
  warn.hidden = cb.checked;
}

function syncHokimEmailAutoState() {
  // No SMS OTP required for official staff accounts
}

function setupEventListeners() {
  // Navigation clicks
  document.addEventListener('click', (e) => {
    const navEl = e.target.closest('[data-nav]');
    if (navEl) {
      e.preventDefault();
      navigateTo(navEl.dataset.nav);
      return;
    }
    const goEl = e.target.closest('[data-go]');
    if (goEl) {
      e.preventDefault();
      navigateTo(goEl.dataset.go);
    }
  });

  // Terms dialog triggers
  ['open-terms-from-report', 'open-terms-from-login', 'open-terms-from-footer'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', () => {
      document.getElementById('terms-dialog')?.showModal();
    });
  });

  // FAB click handler
  document.getElementById('aholi-fab')?.addEventListener('click', () => navigateTo('muammo-yuborish'));

  // Logout
  document.getElementById('logout-btn')?.addEventListener('click', () => {
    setToken('');
    state.user = null;
    updateAuthUI();
    showGlobalAlert("Tizimdan chiqdingiz.", 'info');
    navigateTo('bosh-sahifa');
  });

  // Filter form
  document.getElementById('problems-filter-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    loadReports();
  });
  document.getElementById('filter-reset-btn')?.addEventListener('click', () => {
    document.getElementById('problems-filter-form')?.reset();
    loadReports();
  });

  // Login Role Tabs
  const tabAholi = document.getElementById('tab-aholi');
  const tabHokim = document.getElementById('tab-hokim');
  const formAholi = document.getElementById('aholi-login-form');
  const formHokim = document.getElementById('hokim-login-form');

  tabAholi?.addEventListener('click', () => {
    tabAholi.classList.add('active');
    tabHokim.classList.remove('active');
    tabAholi.setAttribute('aria-selected', 'true');
    tabHokim.setAttribute('aria-selected', 'false');
    formAholi.hidden = false;
    formHokim.hidden = true;
  });

  tabHokim?.addEventListener('click', () => {
    tabHokim.classList.add('active');
    tabAholi.classList.remove('active');
    tabHokim.setAttribute('aria-selected', 'true');
    tabAholi.setAttribute('aria-selected', 'false');
    formHokim.hidden = false;
    formAholi.hidden = true;
  });

  // Aholi Terms Checkbox
  document.getElementById('aholi-terms-checkbox')?.addEventListener('change', syncAholiTermsState);
  syncAholiTermsState();

const otpCooldownTimers = new WeakMap();

function startOtpCooldown(btn, seconds) {
  if (!btn || !seconds || seconds <= 0) return;
  const existing = otpCooldownTimers.get(btn);
  if (existing) clearInterval(existing);

  const originalText = btn.dataset.originalText || btn.textContent;
  btn.dataset.originalText = originalText;

  let remaining = Math.ceil(seconds);
  btn.disabled = true;
  btn.textContent = `Qayta yuborish (${remaining}s)`;

  const timer = setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      clearInterval(timer);
      otpCooldownTimers.delete(btn);
      btn.disabled = false;
      btn.textContent = originalText;
    } else {
      btn.textContent = `Qayta yuborish (${remaining}s)`;
    }
  }, 1000);

  otpCooldownTimers.set(btn, timer);
}

// Aholi Send OTP
  document.getElementById('aholi-send-otp-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const errBox = document.getElementById('aholi-login-error');
    const statusBox = document.getElementById('aholi-otp-demo-banner');
    errBox.hidden = true;
    statusBox.hidden = true;
    btn.disabled = true;
    try {
      const phone = document.getElementById('aholi-phone').value;
      const res = await apiFetch('/api/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ role: 'aholi', phone }),
      });
      statusBox.textContent = res.message || "SMS tasdiqlash kodi telefoningizga yuborildi.";
      statusBox.hidden = false;
      startOtpCooldown(btn, res.cooldownSeconds || 60);
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
      if (err.data?.retryAfterSeconds) {
        startOtpCooldown(btn, err.data.retryAfterSeconds);
      } else {
        btn.disabled = false;
      }
    }
  });

  // Aholi Login Submit
  formAholi?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('aholi-login-error');
    errBox.hidden = true;
    const cb = document.getElementById('aholi-terms-checkbox');
    if (!cb.checked) {
      syncAholiTermsState();
      return;
    }
    try {
      const payload = {
        fullName: document.getElementById('aholi-name').value,
        email: document.getElementById('aholi-email').value,
        tuman: document.getElementById('aholi-tuman').value,
        mahalla: document.getElementById('aholi-mahalla').value,
        phone: document.getElementById('aholi-phone').value,
        code: document.getElementById('aholi-otp').value,
        termsAccepted: cb.checked,
      };
      const res = await apiFetch('/api/auth/aholi/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setToken(res.token);
      state.user = res.user;
      updateAuthUI();
      showGlobalAlert(`Xush kelibsiz, ${res.user.fullName}!`, 'success');
      navigateTo('muammolar');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
    }
  });

  // Official staff password toggle
  document.getElementById('toggle-hokim-pw')?.addEventListener('click', (e) => {
    const pw = document.getElementById('hokim-password');
    const isPw = pw.type === 'password';
    pw.type = isPw ? 'text' : 'password';
    e.currentTarget.setAttribute('aria-pressed', String(isPw));
    e.currentTarget.textContent = isPw ? 'Yashirish' : "Ko'rsatish";
  });

  // Official Staff Login Submit (Email + Password only, no SMS)
  formHokim?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('hokim-login-error');
    errBox.hidden = true;
    try {
      const payload = {
        email: document.getElementById('hokim-email').value,
        password: document.getElementById('hokim-password').value,
      };
      const res = await apiFetch('/api/auth/hokim/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setToken(res.token);
      state.user = res.user;
      updateAuthUI();
      showGlobalAlert(`Boshqaruv kabinetiga xush kelibsiz, ${res.user.fullName}!`, 'success');
      if (res.user.isSuperAdmin) {
        navigateTo('admin-panel');
      } else if (res.user.role === 'tuman_hokimi') {
        navigateTo('tuman-nazorati');
      } else {
        navigateTo('hokim-kabineti');
      }
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
    }
  });

  // Report Media Multi-file Accumulator
  document.getElementById('rep-media')?.addEventListener('change', (e) => {
    const incoming = Array.from(e.target.files || []);
    for (const file of incoming) {
      if (state.selectedMediaFiles.length < 10) {
        state.selectedMediaFiles.push(file);
      }
    }
    e.target.value = '';
    renderMediaQueue();
  });

  // Geolocation helper
  document.getElementById('locate-me-btn')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showGlobalAlert("Brauzeringiz geolokatsiyani qo'llab-quvvatlamaydi.", 'warning');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPickerCoords(pos.coords.latitude, pos.coords.longitude);
        movePickerMap(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        showGlobalAlert("Joylashuvni aniqlab bo'lmadi. Xaritadan qo'lda belgilang.", 'warning');
      }
    );
  });

  // Report Terms Mandatory Checkbox
  document.getElementById('rep-terms-checkbox')?.addEventListener('change', syncReportTermsState);
  syncReportTermsState();

  // Report Submit
  document.getElementById('report-submit-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cb = document.getElementById('rep-terms-checkbox');
    if (!cb.checked) {
      syncReportTermsState();
      return;
    }

    const submitBtn = document.getElementById('rep-submit-btn');
    submitBtn.disabled = true;

    try {
      const fd = new FormData();
      fd.append('title', document.getElementById('rep-title').value);
      fd.append('category', document.getElementById('rep-category').value);
      fd.append('tuman', document.getElementById('rep-tuman').value);
      fd.append('mahalla', document.getElementById('rep-mahalla').value);
      fd.append('addressDetail', document.getElementById('rep-address').value);
      fd.append('description', document.getElementById('rep-desc').value);
      fd.append('latitude', document.getElementById('rep-lat').value);
      fd.append('longitude', document.getElementById('rep-lng').value);
      fd.append('isPublicProblem', String(document.getElementById('rep-public-only').checked));
      fd.append('termsAccepted', String(cb.checked));

      for (const file of state.selectedMediaFiles) {
        fd.append('media', file);
      }

      const res = await apiFetch('/api/reports', { method: 'POST', body: fd });
      e.target.reset();
      cb.checked = false;
      state.selectedMediaFiles = [];
      renderMediaQueue();
      syncReportTermsState();
      showGlobalAlert(`Murojaatingiz qabul qilindi! Kuzatuv kodi: ${res.report.trackingCode}`, 'success');
      navigateTo('muammolar');
    } catch (err) {
      showGlobalAlert(err.message, 'warning');
      syncReportTermsState();
    }
  });

  // Admin: role toggle for mahalla field + add hokim
  document.getElementById('new-hokim-role')?.addEventListener('change', (e) => {
    document.getElementById('new-hokim-mahalla-wrap').hidden = e.target.value === 'tuman_hokimi';
  });

  document.getElementById('add-hokim-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msgBox = document.getElementById('add-hokim-msg');
    msgBox.hidden = true;
    try {
      const payload = {
        role: document.getElementById('new-hokim-role').value,
        fullName: document.getElementById('new-hokim-name').value,
        email: document.getElementById('new-hokim-email').value,
        phone: document.getElementById('new-hokim-phone').value,
        password: document.getElementById('new-hokim-password').value,
        tuman: document.getElementById('new-hokim-tuman').value,
        mahalla: document.getElementById('new-hokim-mahalla').value,
      };
      await apiFetch('/api/admin/hokims', { method: 'POST', body: JSON.stringify(payload) });
      e.target.reset();
      showGlobalAlert("Yangi hokim muvaffaqiyatli qo'shildi.", 'success');
      loadAdminHokims();
    } catch (err) {
      msgBox.textContent = err.message;
      msgBox.hidden = false;
    }
  });
}

function effectivenessColor(pct) {
  if (pct >= 75) return '#16a34a';
  if (pct >= 40) return '#d97706';
  return '#dc2626';
}

function renderMahallaEffectivenessChart(effData) {
  const el = document.getElementById('mahalla-effectiveness-chart');
  if (!el) return;
  const item = (effData?.items || [])[0];
  if (!item) {
    el.innerHTML = '<p class="hint">Samaradorlik ma\'lumotlari mavjud emas.</p>';
    return;
  }

  const bars = [
    { label: 'Hal qilingan', val: item.resolved, color: '#16a34a' },
    { label: "Aholi tasdig'ida", val: item.awaiting, color: '#0284c7' },
    { label: 'Jarayonda', val: item.inProgress, color: '#d97706' },
    { label: 'Kutilmoqda', val: item.pending, color: '#64748b' },
    { label: 'Rad etilgan', val: item.rejected, color: '#dc2626' },
  ];
  const maxVal = Math.max(1, ...bars.map((b) => b.val));

  el.innerHTML = `
    <div class="chart-card-head">
      <div>
        <h2>${escapeHtml(item.mahalla)} — Samaradorlik grafigi</h2>
        <p class="hint">Faqat o'z mahallangiz (${escapeHtml(item.tuman)}, ${escapeHtml(item.mahalla)}) bo'yicha rasmiy ko'rsatkichlar</p>
      </div>
      <div class="eff-score-badge" style="border-color:${effectivenessColor(item.effectiveness)};color:${effectivenessColor(item.effectiveness)}">
        <span>${item.effectiveness}%</span>
        <small>Samaradorlik</small>
      </div>
    </div>
    <div class="eff-kpi-row">
      <div class="eff-kpi"><strong>${item.total}</strong><span>Jami murojaat</span></div>
      <div class="eff-kpi"><strong>${item.resolved}</strong><span>Tasdiqlangan</span></div>
      <div class="eff-kpi"><strong>${item.inProgress + item.pending + item.awaiting}</strong><span>Faol jarayonda</span></div>
      <div class="eff-kpi"><strong>${item.rejected}</strong><span>Qayta ko'rishda</span></div>
    </div>
    <div class="eff-bar-list">
      ${bars
        .map(
          (b) => `
        <div class="eff-bar-row">
          <div class="eff-bar-label">${escapeHtml(b.label)}</div>
          <div class="eff-bar-track">
            <div class="eff-bar-fill" style="width:${Math.round((b.val / maxVal) * 100)}%;background:${b.color}"></div>
          </div>
          <div class="eff-bar-value">${b.val}</div>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function renderTumanEffectivenessChart(effData) {
  const el = document.getElementById('tuman-effectiveness-chart');
  if (!el) return;
  const items = effData?.items || [];
  if (!items.length) {
    el.innerHTML = '<p class="hint">Mahallalar bo\'yicha samaradorlik ma\'lumotlari topilmadi.</p>';
    return;
  }

  const avg = Math.round(items.reduce((acc, x) => acc + x.effectiveness, 0) / items.length);

  el.innerHTML = `
    <div class="chart-card-head">
      <div>
        <h2>${escapeHtml(effData.tuman || 'Tuman')} — Barcha mahallalar samaradorligi grafigi</h2>
        <p class="hint">Tuman bo'yicha barcha mahallalar kesimida bajarilgan ishlar samaradorligi (${items.length} ta mahalla)</p>
      </div>
      <div class="eff-score-badge" style="border-color:${effectivenessColor(avg)};color:${effectivenessColor(avg)}">
        <span>${avg}%</span>
        <small>O'rtacha</small>
      </div>
    </div>
    <div class="eff-bar-list">
      ${items
        .map(
          (m) => `
        <div class="eff-bar-row">
          <div class="eff-bar-label">
            <strong>${escapeHtml(m.mahalla)}</strong>
            <small>${escapeHtml(m.tuman)} • ${m.resolved}/${m.total}</small>
          </div>
          <div class="eff-bar-track">
            <div class="eff-bar-fill" style="width:${m.effectiveness}%;background:${effectivenessColor(m.effectiveness)}"></div>
          </div>
          <div class="eff-bar-value"><strong>${m.effectiveness}%</strong></div>
        </div>`
        )
        .join('')}
    </div>
  `;
}

async function loadHokimDashboard() {
  if (!state.user) return navigateTo('kirish');
  const params = new URLSearchParams();
  if (state.user.role === 'mahalla_hokimi' && state.user.mahalla) {
    params.set('mahalla', state.user.mahalla);
  } else if (state.user.role === 'tuman_hokimi' && state.user.tuman) {
    params.set('tuman', state.user.tuman);
  }
  const [data, effData] = await Promise.all([
    apiFetch(`/api/reports?${params.toString()}`),
    apiFetch('/api/effectiveness'),
  ]);
  state.reports = data.reports || [];
  document.getElementById('hokim-dash-subtitle').textContent =
    `${state.user.fullName} (${state.user.tuman || ''} — ${state.user.mahalla || ''}) — Samaradorlik va murojaatlar`;
  renderMahallaEffectivenessChart(effData);
  renderReportCards('hokim-reports-list', state.reports);
}

async function loadTumanMonitoring() {
  if (!state.user) return navigateTo('kirish');
  const [monData, repData, effData] = await Promise.all([
    apiFetch('/api/tuman/monitoring'),
    apiFetch(`/api/reports${state.user.role === 'tuman_hokimi' ? `?tuman=${encodeURIComponent(state.user.tuman)}` : ''}`),
    apiFetch('/api/effectiveness'),
  ]);

  renderTumanEffectivenessChart(effData);

  const tbody = document.getElementById('tuman-monitoring-tbody');
  tbody.innerHTML = (monData.mahallaHokimlari || [])
    .map(
      (h) => `
      <tr>
        <td><strong>${escapeHtml(h.fullName)}</strong><br><small>${escapeHtml(h.email)}</small></td>
        <td>${escapeHtml(h.tuman)}<br><strong>${escapeHtml(h.mahalla)}</strong></td>
        <td>${escapeHtml(h.phone)}</td>
        <td>${h.totalReports}</td>
        <td>${h.verifiedResolved}</td>
        <td>${h.activePending + h.awaitingResident}</td>
        <td>${h.rejectedByResident}</td>
        <td><strong>${h.completionRate}%</strong></td>
      </tr>
    `
    )
    .join('');

  state.reports = repData.reports || [];
  renderReportCards('tuman-reports-list', state.reports);
}

async function loadAdminHokims() {
  if (!state.user?.isSuperAdmin) return navigateTo('kirish');
  const data = await apiFetch('/api/admin/hokims');
  const listEl = document.getElementById('admin-hokims-list');
  listEl.innerHTML = (data.hokims || [])
    .map(
      (h) => `
      <div class="hokim-item">
        <strong>${escapeHtml(h.fullName)}</strong> (${escapeHtml(ROLE_LABELS[h.role] || h.role)})<br>
        <small>Pochta: ${escapeHtml(h.email)} | Telefon: ${escapeHtml(h.phone || 'Talab etilmaydi')}</small><br>
        <small>Hudud: ${escapeHtml(h.tuman)} — ${escapeHtml(h.mahalla)}</small>
      </div>
    `
    )
    .join('');
}

// ---------- BOOTSTRAP ----------
async function init() {
  await setupPlatformEnhancements();
  setupEventListeners();
  await loadMetaAndSession();
  const initialHash = window.location.hash.replace('#', '');
  navigateTo(initialHash || 'bosh-sahifa');
}

init();
