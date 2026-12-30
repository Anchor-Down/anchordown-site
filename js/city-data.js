/* Anchor Down: shared helpers for the free tools.
   Loads data/cities.json once, and lazy-loads third-party libraries
   (Leaflet, jsPDF) from jsDelivr only when a tool needs them.

   To add a city, edit data/cities.json only. See README-TOOLS.md. */
(function () {
    'use strict';

    // Same ?v= as this script, so a browser never pairs new code with old data.
    const VERSION = ((document.currentScript && document.currentScript.src) || '').split('?')[1] || '';
    const CITIES_URL = 'data/cities.json' + (VERSION ? '?' + VERSION : '');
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

    /* Match free text like "denver", "Denver, CO" or "NYC" to a city. A state,
       when given, must match; a bare name shared by two cities (Portland,
       Columbus) returns null so nobody gets the wrong city's page. */
    const normCity = s => String(s || '').toLowerCase().replace(/\./g, '').replace(/^saint /, 'st ').replace(/^ft /, 'fort ').replace(/\s+/g, ' ').trim();
    function stateCode(text) {
        const t = String(text || '').replace(/[.\d]/g, '').trim();
        if (!t) return '';
        if (/^[a-z]{2}$/i.test(t)) return t.toUpperCase();
        const S = (window.AnchorDown && window.AnchorDown.RULES && window.AnchorDown.RULES.states) || {};
        return Object.keys(S).find(k => String(S[k].name || '').toLowerCase() === t.toLowerCase()) || '?';
    }
    function findCity(data, text) {
        const parts = String(text || '').split(',');
        let head = normCity(parts[0]);
        if (!head || !data) return null;
        let st = stateCode(parts[1]);
        const tail = !st && head.match(/^(.+) ([a-z]{2})$/); // "columbus oh"
        if (tail && data.cities.some(c => normCity(c.name) === tail[1] && c.state === tail[2].toUpperCase())) { head = tail[1]; st = tail[2].toUpperCase(); }
        const alias = { nyc: 'new-york', 'new york': 'new-york', manhattan: 'new-york', brooklyn: 'new-york', philly: 'philadelphia', atl: 'atlanta',
            'washington dc': 'washington-dc', dc: 'washington-dc', la: 'los-angeles-ca', sf: 'san-francisco-ca', nola: 'new-orleans-la', vegas: 'las-vegas-nv' };
        const known = data.byId[alias[head]];
        if (known && (!st || st === known.state)) return known;
        const hits = data.cities.filter(c => normCity(c.name) === head && (!st || c.state === st));
        return hits.length === 1 ? hits[0] : null;
    }

    const money = n => '$' + Math.round(n).toLocaleString('en-US');
    const range = r => (Array.isArray(r) && r.length === 2) ? money(r[0]) + '–' + money(r[1]) : '';
    function vsUSLabel(v) {
        if (typeof v !== 'number') return '';
        if (Math.abs(v) < 3) return 'About the US average';
        return 'About ' + Math.abs(v) + '% ' + (v > 0 ? 'above' : 'below') + ' the US average';
    }

    /* Cities with a "census" block: the rent ranges are built from the Census median. */
    const CENSUS_NOTE = 'The low end is the Census Bureau median for people already renting here (2020-2024, utilities included). New listings usually cost more, so the high end adds 35% for a studio or 1BR and 50% for bigger places.';
    function rentVsUS(v) {
        if (typeof v !== 'number') return '';
        if (Math.abs(v) < 3) return 'about the same as the US median';
        return 'about ' + Math.abs(v) + '% ' + (v > 0 ? 'above' : 'below') + ' the US median';
    }

    /* State renter rules come from the main page's verified table. */
    function stateRules(code) {
        const R = window.AnchorDown && window.AnchorDown.RULES;
        if (!R || !R.states || !code) return null;
        const s = R.states[code];
        return s ? Object.assign({ code, verified: R.verified }, s) : null;
    }

    window.AnchorTools = {
        loadCities, loadScript, loadStyle, findCity, money, range, vsUSLabel, rentVsUS, CENSUS_NOTE, stateRules,
        LIBS: {
            jspdf: 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js',
            leafletJs: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js',
            leafletCss: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'
        }
    };
})();
