/* Anchor Down: shared helpers for the free tools.
   Loads data/cities.json once, and lazy-loads third-party libraries
   (Leaflet, jsPDF) from jsDelivr only when a tool needs them.

   To add a city, edit data/cities.json only. See README-TOOLS.md. */
(function () {
    'use strict';

    const CITIES_URL = 'data/cities.json';
    let citiesPromise = null;
    const scriptPromises = {};

    function loadCities() {
        if (!citiesPromise) {
            citiesPromise = fetch(CITIES_URL, { cache: 'no-cache' })
                .then(r => {
                    if (!r.ok) throw new Error('cities.json returned ' + r.status);
                    return r.json();
                })
                .then(data => {
                    const list = Array.isArray(data.cities) ? data.cities : [];
                    // Keep only entries the UI can draw; skip half-written ones
                    // instead of breaking the map.
                    data.cities = list.filter(c => c && c.id && c.name && c.state &&
                        typeof c.lat === 'number' && typeof c.lng === 'number');
                    data.byId = {};
                    data.cities.forEach(c => { data.byId[c.id] = c; });
                    return data;
                })
                .catch(err => {
                    citiesPromise = null; // allow a retry
                    throw err;
                });
        }
        return citiesPromise;
    }

    function loadScript(src) {
        if (!scriptPromises[src]) {
            scriptPromises[src] = new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = src;
                s.async = true;
                s.crossOrigin = 'anonymous';
                s.onload = () => resolve();
                s.onerror = () => { delete scriptPromises[src]; s.remove(); reject(new Error('Could not load ' + src)); };
                document.head.appendChild(s);
            });
        }
        return scriptPromises[src];
    }

    function loadStyle(href) {
        if (document.querySelector('link[href="' + href + '"]')) return;
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = href;
        l.crossOrigin = 'anonymous';
        document.head.appendChild(l);
    }

    /* Match free text like "denver", "Denver, CO" or "NYC" to a city id. */
    function findCity(data, text) {
        const t = String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
        if (!t || !data) return null;
        const head = t.split(',')[0].trim();
        const alias = { nyc: 'new-york', 'new york': 'new-york', manhattan: 'new-york', brooklyn: 'new-york', philly: 'philadelphia', atl: 'atlanta' };
        if (alias[head] && data.byId[alias[head]]) return data.byId[alias[head]];
        return data.cities.find(c => c.name.toLowerCase() === head || c.id === head.replace(/ /g, '-')) || null;
    }

    const money = n => '$' + Math.round(n).toLocaleString('en-US');
    const range = r => (Array.isArray(r) && r.length === 2) ? money(r[0]) + '–' + money(r[1]) : '';
    function vsUSLabel(v) {
        if (typeof v !== 'number') return '';
        if (Math.abs(v) < 3) return 'About the US average';
        return 'About ' + Math.abs(v) + '% ' + (v > 0 ? 'above' : 'below') + ' the US average';
    }

    /* State renter rules come from the main page's verified table. */
    function stateRules(code) {
        const R = window.AnchorDown && window.AnchorDown.RULES;
        if (!R || !R.states || !code) return null;
        const s = R.states[code];
        return s ? Object.assign({ code, verified: R.verified }, s) : null;
    }

    window.AnchorTools = {
        loadCities, loadScript, loadStyle, findCity, money, range, vsUSLabel, stateRules,
        LIBS: {
            jspdf: 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js',
            leafletJs: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js',
            leafletCss: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'
        }
    };
})();
