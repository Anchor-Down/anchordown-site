/* Anchor Down: interactive US city map.
   Leaflet + CARTO light tiles are loaded only when the map section nears
   the screen. Cities, pins and the drawer all come from data/cities.json,
   so adding a city never needs a UI change. */
(function () {
    'use strict';

    const T = window.AnchorTools;
    if (!T) return;
    const $ = s => document.querySelector(s);

    let data = null;
    let map = null;
    let markers = {};
    let activeId = null;
    let mapRequested = false;

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    const RENT_LABELS = { studio: 'Studio / 1BR', twoBr: '2BR+', house: 'House / sublet' };

    function drawerHtml(c) {
        const col = c.costOfLiving || {};
        const rent = c.rent || {};
        const census = c.census || null;
        const cats = data.categories || {};
        const R = T.stateRules(c.state);
        const nuanceBlocks = Object.keys(c.nuances || {}).filter(k => (c.nuances[k] || []).length).map(k => `
            <div class="drawer-block">
                <h4>${esc(cats[k] || k)}</h4>
                <ul class="nuance-list">${c.nuances[k].map(t => `<li>${esc(t)}</li>`).join('')}</ul>
            </div>`).join('');
        return `
            <div class="drawer-head">
                <h3 id="drawerTitle">${esc(c.name)}<small>${esc(R ? R.name : c.state)}</small></h3>
                <button type="button" class="drawer-close" data-drawer-close aria-label="Close ${esc(c.name)} details">&times;</button>
            </div>
            <div class="drawer-scroll">
                <p class="drawer-tagline">${esc(c.tagline || '')}</p>
                <div class="drawer-block" style="border-top:0;margin-top:0;padding-top:0">
                    <h4>Cost of living <span class="est-badge">Estimate</span></h4>
                    <div class="col-row">
                        <div class="col-stat"><b>${typeof col.vsUS === 'number' ? (col.vsUS > 0 ? '+' : '') + col.vsUS + '%' : '—'}</b><span>vs. US average</span></div>
                        <div class="col-stat"><b>${col.utilities ? esc(T.range(col.utilities)) : '—'}</b><span>Utilities / mo</span></div>
                        <div class="col-stat"><b>${rent.studio ? esc(T.money(rent.studio[0])) + '+' : '—'}</b><span>Studio / 1BR rent</span></div>
                    </div>
                    ${col.summary ? `<p class="drawer-note">${esc(col.summary)}</p>` : ''}
                    ${col.metro ? `<p class="drawer-note" style="margin-top:.4rem">Cost of living is the 2025 federal figure for the ${esc(col.metro)} metro area. Utilities are electric, gas and water: about what the middle half of homes here pay.</p>` : ''}
                </div>
                <div class="drawer-block">
                    <h4>${census ? 'Rent to plan for' : 'Typical rent'} <span class="est-badge">Estimate</span></h4>
                    <table class="rent-table"><tbody>
                        ${Object.keys(RENT_LABELS).filter(k => rent[k]).map(k => `<tr><th scope="row">${RENT_LABELS[k]}${c.rentNotes && c.rentNotes[k] ? ' *' : ''}</th><td>${esc(T.range(rent[k]))}/mo</td></tr>`).join('')}
                    </tbody></table>
                    ${c.rentNotes ? Object.keys(c.rentNotes).map(k => `<p class="drawer-note" style="margin-top:.4rem">* ${esc(c.rentNotes[k])}</p>`).join('') : ''}
                    ${typeof c.rentVsUS === 'number' ? `<p class="drawer-note" style="margin-top:.5rem">Rents in the city run <strong>${esc(T.rentVsUS(c.rentVsUS))}</strong>.${census ? ' ' + esc(T.CENSUS_NOTE) : ''}</p>` : ''}
                    ${col.transitPass ? `<p class="drawer-note" style="margin-top:.5rem">Transit: ${esc(col.transitPass)}</p>` : ''}
                </div>
                ${nuanceBlocks}
                ${R ? `<div class="drawer-block"><h4>${esc(R.name)} deposit rules</h4>
                    <ul class="nuance-list"><li><strong>Cap:</strong> ${esc(R.cap)}</li><li><strong>Back within:</strong> ${esc(R.return)}</li></ul>
                    <p class="drawer-sources">${esc(R.citation || '')}${R.verified ? ' · checked ' + esc(R.verified) : ''}</p></div>` : ''}
                ${(c.sources || []).length ? `<p class="drawer-sources">Official: ${c.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(' · ')}</p>` : ''}
            </div>
            <button type="button" class="btn-hero accent-gradient drawer-cta" data-pdf-city="${esc(c.id)}">
                <svg class="icon icon-sm" aria-hidden="true" style="margin-right:.45rem"><use href="#i-download"/></svg>Generate Free PDF for ${esc(c.name)}
            </button>`;
    }

    function emptyHtml() {
        return `<div class="drawer-empty">
            <span class="est-badge">Pick a city</span>
            <h3>What's it really like to move there?</h3>
            <p>Choose a city on the map or from the list. You'll see estimated rent, the local rules newcomers miss, and a button that builds your free relocation PDF for that city.</p>
        </div>`;
    }

    function openCity(id, opts) {
        const c = data && data.byId[id];
        const drawer = $('#cityDrawer');
        if (!c || !drawer) return;
        activeId = id;
        drawer.innerHTML = drawerHtml(c);
        const picker = $('[data-city-select]'); if (picker) picker.value = id;
        Object.keys(markers).forEach(k => {
            const el = markers[k].getElement && markers[k].getElement();
            if (el) el.classList.toggle('is-active', k === id);
            if (k === id && markers[k].setZIndexOffset) markers[k].setZIndexOffset(1000); else if (markers[k].setZIndexOffset) markers[k].setZIndexOffset(0);
        });
        if (map && !(opts && opts.noPan)) map.flyTo([c.lat, c.lng], Math.max(map.getZoom(), 5), { duration: 0.6 });
        const hint = $('[data-map-hint]'); if (hint) hint.hidden = true;
        // On narrow screens the drawer sits under the map; bring it into view.
        if (window.matchMedia('(max-width: 959px)').matches && !(opts && opts.quiet)) drawer.scrollIntoView({ behavior: 'smooth', block: 'start' });
        try { (window.dataLayer = window.dataLayer || []).push({ event: 'city_map_open', city: id }); } catch (e) { /* ignore */ }
    }

    function closeDrawer() {
        activeId = null;
        const drawer = $('#cityDrawer');
        if (drawer) drawer.innerHTML = emptyHtml();
        const picker = $('[data-city-select]'); if (picker) picker.value = '';
        Object.keys(markers).forEach(k => { const el = markers[k].getElement && markers[k].getElement(); if (el) el.classList.remove('is-active'); });
    }

    function renderPicker() {
        const box = $('[data-city-select]');
        if (!box) return;
        // One dropdown, grouped by state.
        const groups = {};
        data.cities.forEach(c => { const R = T.stateRules(c.state); const n = R ? R.name : c.state; (groups[n] = groups[n] || []).push(c); });
        box.innerHTML = '<option value="">Choose a city</option>' + Object.keys(groups).sort().map(n =>
            `<optgroup label="${esc(n)}">${groups[n].sort((a, b) => a.name.localeCompare(b.name)).map(c => `<option value="${esc(c.id)}">${esc(c.name)}, ${esc(c.state)}</option>`).join('')}</optgroup>`).join('');
        box.addEventListener('change', () => { if (box.value) { openCity(box.value); initMap(); } else closeDrawer(); });
        document.querySelectorAll('[data-city-count]').forEach(el => { el.textContent = String(data.cities.length); });
        const disc = $('[data-map-disclaimer]');
        if (disc && data.disclaimer) disc.textContent = data.disclaimer + (data.updated ? ' Updated ' + data.updated + '.' : '');
    }

    async function initMap() {
        if (mapRequested) return;
        mapRequested = true;
        const el = $('#cityMap');
        if (!el) return;
        try {
            T.loadStyle(T.LIBS.leafletCss);
            await T.loadScript(T.LIBS.leafletJs);
            if (!data) data = await T.loadCities();
            const L = window.L;
            map = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, minZoom: 3, maxZoom: 12, attributionControl: true });
            // OpenStreetMap's standard tiles: free with attribution, no key.
            // tools.css desaturates them so the pins carry the colour.
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19, className: 'osm-tiles',
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
            }).addTo(map);
            const syncZoom = () => { el.classList.toggle('show-labels', map.getZoom() >= 5.5); el.classList.toggle('show-minor-labels', map.getZoom() >= 7); };
            map.on('zoomend', syncZoom);
            const bounds = [];
            data.cities.forEach(c => {
                const icon = L.divIcon({
                    className: 'city-pin' + (c.census ? ' is-minor' : ''),
                    html: `<button type="button" aria-label="${esc(c.name)}, ${esc(c.state)}: show local rules"><span class="dot"></span><span class="lbl">${esc(c.name)}</span></button>`,
                    iconSize: [14, 14], iconAnchor: [0, 0]
                });
                const m = L.marker([c.lat, c.lng], { icon, keyboard: false, title: c.name + ', ' + c.state }).addTo(map);
                m.on('click', () => openCity(c.id, { noPan: true }));
                markers[c.id] = m;
                // Open on the lower 48; Alaska and Hawaii are a pan or a search away.
                if (c.state !== 'AK' && c.state !== 'HI') bounds.push([c.lat, c.lng]);
            });
            map.fitBounds(bounds, { padding: [40, 40] });
            syncZoom();
            // Let the page scroll normally until someone interacts with the map.
            map.once('focus click', () => map.scrollWheelZoom.enable());
            if (activeId) openCity(activeId, { quiet: true });
        } catch (err) {
            const fb = $('[data-map-fallback]'); if (fb) fb.hidden = false;
            const hint = $('[data-map-hint]'); if (hint) hint.hidden = true;
            console.warn('[Anchor Down] map unavailable:', err.message);
        }
    }

    function init() {
        const section = document.getElementById('city-map');
        if (!section) return;
        T.loadCities().then(d => {
            data = d;
            renderPicker();
        }).catch(() => {
            const fb = $('[data-map-fallback]');
            if (fb) { fb.hidden = false; fb.textContent = 'City data couldn\'t load. If you opened this file directly, serve the folder over http (see README-TOOLS.md).'; }
        });

        if ('IntersectionObserver' in window) {
            const io = new IntersectionObserver(entries => {
                if (entries.some(e => e.isIntersecting)) { io.disconnect(); initMap(); }
            }, { rootMargin: '400px 0px' });
            io.observe(section);
        } else {
            initMap();
        }

        document.addEventListener('click', e => {
            if (e.target.closest('[data-drawer-close]')) { closeDrawer(); return; }
            const cta = e.target.closest('[data-pdf-city]');
            if (cta && window.AnchorPDF) { e.preventDefault(); window.AnchorPDF.prefill({ destinationId: cta.dataset.pdfCity }); }
        });
    }

    window.AnchorMap = { openCity, closeDrawer };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
