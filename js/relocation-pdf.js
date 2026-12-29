/* Anchor Down: free relocation PDF generator.
   The PDF is always built in the browser with jsPDF (lazy-loaded from jsDelivr).
   For the free checklist, nothing the visitor types is sent anywhere. For the
   paid personal plan, the answers go to the plan writer after checkout.

   Public API:
     window.AnchorPDF.prefill({ destinationId, destination, moveDate, housing })
     window.AnchorPDF.generate(values)        // values as returned by readForm()
     window.trackPdfDownload(cityPair, housingType)   // analytics hook */
(function () {
    'use strict';

    const T = window.AnchorTools;
    if (!T) return;

    /* ------------------------------------------------------------------
       Recommended tools: placeholder slots for future, clearly labeled,
       non-spammy partner links. The PDF leaves the whole section out until at
       least one slot has a url. To fill one:
       { category: 'Moving quotes', name: 'Acme Movers', url: 'https://…',
         note: 'Why we picked it', affiliate: true }
       ------------------------------------------------------------------ */
    const RECOMMENDED_TOOLS = [
        { category: 'Moving quotes', name: null, url: null, note: 'Compare at least three written quotes.', affiliate: false },
        { category: 'Renters insurance', name: null, url: null, note: 'Buy what your lease requires, starting on move-in day.', affiliate: false },
        { category: 'Storage', name: null, url: null, note: 'Only if your dates leave a gap between leases.', affiliate: false }
    ];

    const HOUSING = {
        studio: { label: 'Studio / 1BR', moving: [300, 2500], furnish: [300, 1500] },
        twoBr: { label: '2BR+', moving: [800, 5000], furnish: [500, 2500] },
        house: { label: 'House / Sublet', moving: [150, 9000], furnish: [200, 3000] }
    };

    /* ================= ANALYTICS HOOK =================
       Analytics-ready: replace window.trackPdfDownload before this file
       loads, or wire Plausible / GA / GTM and it forwards automatically.
       A per-visitor count is kept in this browser only. */
    if (typeof window.trackPdfDownload !== 'function') {
        window.trackPdfDownload = function (cityPair, housingType) {
            let count = 1;
            try {
                count = Number(localStorage.getItem('anchordown.pdfDownloads') || 0) + 1;
                localStorage.setItem('anchordown.pdfDownloads', String(count));
            } catch (e) { /* private mode: count stays 1 */ }
            const data = { cityPair, housingType, visitorDownloads: count };
            try {
                if (typeof window.plausible === 'function') window.plausible('PDF Download', { props: data });
                if (typeof window.gtag === 'function') window.gtag('event', 'pdf_download', data);
                (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: 'pdf_download' }, data));
            } catch (e) { /* analytics must never break the download */ }
            console.info('[Anchor Down] PDF download', data);
        };
    }

    /* ================= DATES ================= */
    const DAY = 86400000;
    function parseDate(v) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ''));
        if (!m) return null;
        const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        return isNaN(d) ? null : d;
    }
    function today() { const t = new Date(); t.setHours(0, 0, 0, 0); return t; }
    function addDays(d, n) { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
    function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    const fmtShort = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const fmtLong = d => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const daysBetween = (a, b) => Math.round((b - a) / DAY);

    function countdownText(days) {
        if (days > 13) { const w = Math.floor(days / 7), r = days % 7; return w + ' weeks' + (r ? ', ' + r + ' day' + (r === 1 ? '' : 's') : '') + ' to go'; }
        if (days > 7) return '1 week and ' + (days - 7) + ' day' + (days - 7 === 1 ? '' : 's') + ' to go';
        if (days > 1) return days + ' days to go';
        if (days === 1) return 'Moving tomorrow';
        if (days === 0) return 'Moving today';
        return 'Moved ' + Math.abs(days) + ' day' + (days === -1 ? '' : 's') + ' ago';
    }

    /* ================= PLAN CONTENT ================= */
    function stateFrom(text, city) {
        if (city) return city.state;
        const m = /,\s*([A-Za-z]{2})\b/.exec(String(text || ''));
        if (m) return m[1].toUpperCase();
        const AD = window.AnchorDown;
        try { return AD && AD.stateFor ? AD.stateFor(text) : null; } catch (e) { return null; }
    }

    function buildPhases(v, ctx) {
        const h = v.housing;
        const dest = ctx.destName;
        const local = Boolean(ctx.city && ctx.city.localIncomeTax);
        const p = [];
        p.push({
            key: 'w8', title: '8 weeks out', start: addDays(v.move, -56), end: addDays(v.move, -29),
            tasks: [
                'Set your budget: first month, deposit and moving costs (see the move-in budget page).',
                'Shortlist 2-3 neighborhoods in ' + dest + ' by commute, at the hour you will actually travel.',
                h === 'house' ? 'Book movers or a truck now if you are moving a house; summer weekends sell out.' : 'Get at least 3 written moving quotes, or price a truck rental.',
                'Check your current lease for the notice period (often 30-60 days) and give notice in writing.',
                'Start selling or donating what you will not move. Every box costs money to ship.',
                'Gather application documents: photo ID, offer letter or pay stubs, references, a recent credit report.'
            ].concat(h === 'twoBr' ? ['Agree with roommates on budget, move-in date and who signs the lease.'] : [])
             .concat(h === 'house' ? ['Sublet? Confirm the landlord allows it, and get the permission in writing.'] : [])
        });
        p.push({
            key: 'w4', title: '4 weeks out', start: addDays(v.move, -28), end: addDays(v.move, -8),
            tasks: [
                'Sign the lease only after reading the fee list, lease-break terms and who fixes what.',
                'Book movers or a truck and get the date, price and insurance in writing.',
                'Schedule utilities: stop at the old place, start at the new one (use the tracker in this PDF).',
                'Buy renters insurance that starts on move-in day; many leases require it.',
                'File your USPS change of address (you can schedule it ahead).',
                'Order boxes, tape and labels; pack rooms and things you rarely use.'
            ].concat(h === 'twoBr' ? ['Put the deposit and bill split with roommates in writing.'] : [])
             .concat(h === 'house' ? ['Ask who handles lawn, snow, trash and pests, and get it in the lease.'] : [])
        });
        p.push({
            key: 'w1', title: '1 week out', start: addDays(v.move, -7), end: addDays(v.move, -1),
            tasks: [
                'Confirm the movers, the elevator or loading-dock booking, and truck parking at both ends.',
                'Pack an "open first" box: chargers, toiletries, sheets, towel, box cutter, toilet paper, medications.',
                'Refill prescriptions and keep IDs, the lease and important papers with you.',
                'Clean the old place and book the move-out walkthrough.',
                'Give your old landlord a forwarding address in writing so the deposit can come back.',
                'Use up the food; defrost the freezer.'
            ]
        });
        p.push({
            key: 'day', title: 'Move day', start: v.move, end: v.move,
            tasks: [
                'Photograph and video every room before you unload a single box.',
                'Test heat or AC, hot water, smoke and CO alarms, locks and windows.',
                'Get every key, including mailbox and building fobs; photograph the meter readings.',
                'At the old place: final photos, meter readings, and hand in the keys.'
            ]
        });
        p.push({
            key: 'd30', title: 'First 30 days', start: addDays(v.move, 1), end: addDays(v.move, 30),
            tasks: [
                'Update your address with your bank, cards, employer (payroll) and insurance.',
                'Switch your driver\'s license and car registration; many states give 30-60 days' + (ctx.state ? ' (check ' + ctx.state + '\'s rules for exact deadlines)' : '') + '.',
                'Return the move-in condition checklist by the deadline your lease gives, with photos.',
                local ? 'Check your first paystub: ' + dest + ' has a local income or wage tax that should be withheld.' : 'Check your first paystub for the right state tax withholding.',
                'Register to vote at your new address.',
                'Find an in-network doctor and dentist; move prescriptions to a nearby pharmacy.',
                'Pick one weekly thing (a run club, a league, a class) and go three times.'
            ]
        });
        const t = today();
        p.forEach(ph => {
            ph.status = ph.end < t ? 'passed' : (ph.start <= t ? 'now' : 'upcoming');
        });
        return p;
    }

    function packing(h) {
        const base = ['Open-first box (chargers, toiletries, sheets, meds)', 'Important papers folder: IDs, lease, offer letter', 'Box cutter, tape, markers, trash bags', 'Basic toolkit and a power strip', 'Cleaning kit for move-out and move-in'];
        if (h === 'studio') return base.concat(['Measure the new space before moving big furniture', 'Vacuum bags for bedding and winter clothes', 'Label boxes by room AND by "first week / later"']);
        if (h === 'twoBr') return base.concat(['Shared-items list: who brings the couch, kitchen and Wi-Fi router', 'Color-code boxes per person', 'Measure doorways and stairs for big furniture', 'Disassemble beds; bag and tape the hardware to the frame']);
        return base.concat(['Garage, yard and outdoor gear (drain fuel from mowers)', 'Appliance moving: disconnect, defrost, secure doors', 'Spare keys and garage remotes for the next occupant', 'Sublet: photograph the host\'s belongings and agree on shelf space']);
    }

    /* With roommates, the plan writer prices your share; use that, not the whole unit. */
    function sharedRent(v, ctx) {
        return ctx.advice && ctx.advice.rent && v.household === 'With roommates' ? ctx.advice.rent : null;
    }

    function budgetRows(v, ctx) {
        const h = HOUSING[v.housing];
        const share = sharedRent(v, ctx);
        const cityRent = share ? null : (ctx.city && ctx.city.rent ? ctx.city.rent[v.housing] : null);
        const rent = share || cityRent || (ctx.advice && ctx.advice.rent) || null;
        const r = rent || [1200, 2500];
        const R = ctx.rules;
        const capM = R && typeof R.cap_months === 'number' ? R.cap_months : null;
        const depLow = Math.round(r[0] * (capM ? Math.min(1, capM) : 1));
        const depHigh = Math.round(r[1] * (capM ? capM : 1.5));
        const rows = [
            [share ? 'Your share of first month\'s rent' : 'First month\'s rent', r, cityRent ? (ctx.city.census ? 'Census median for ' + ctx.destName + ', plus room for new-listing prices' : 'Estimated range in ' + ctx.destName) : rent ? 'Estimated for the neighborhoods in this plan' : 'Typical US range; check local listings'],
            ['Security deposit', [depLow, depHigh], R ? (capM ? R.name + ' caps it at ' + capM + ' month' + (capM === 1 ? '' : 's') : 'No statewide cap in ' + R.name) : 'Often 1 month\'s rent'],
            ['Moving (truck or movers)', h.moving, 'Depends on distance and how much you own'],
            ['Application and admin fees', [50, 300], 'Ask for every fee in writing'],
            ['Utility setup and deposits', [0, 300], 'Some providers waive deposits with good credit'],
            ['Furniture and first groceries', h.furnish, 'Bed, basics and a first stock-up'],
            ['Renters insurance (first month)', [10, 30], 'Often required by the lease']
        ];
        const total = rows.reduce((a, row) => [a[0] + row[1][0], a[1] + row[1][1]], [0, 0]);
        return { rows, total };
    }

    /* Advice from the plan writer arrives as JSON. Trust nothing: keep only
       the expected fields, as plain strings and sane numbers, in sane amounts. */
    function normalizeAdvice(a) {
        if (!a || typeof a !== 'object') return null;
        const s = (x, max) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max || 400) : '');
        const list = (x, n, max) => (Array.isArray(x) ? x : []).map(t => s(t, max)).filter(Boolean).slice(0, n);
        const arr = (x, n) => (Array.isArray(x) ? x : []).filter(o => o && typeof o === 'object').slice(0, n);
        const num = x => (typeof x === 'number' && isFinite(x) && x >= 0 && x < 100000 ? Math.round(x) : null);
        const range = (lo, hi) => { const l = num(lo), h = num(hi); return l != null && h != null && h >= l && h > 0 ? [l, h] : null; };
        const local = a.local && typeof a.local === 'object' ? a.local : {};
        const out = {
            summary: s(a.summary, 700),
            priorities: arr(a.priorities, 3).map(p => ({ title: s(p.title, 80), detail: s(p.detail, 320) })).filter(p => p.title),
            neighborhoods: arr(a.neighborhoods, 4).map(n => ({ name: s(n.name, 60), bestFor: s(n.bestFor, 32), rentRange: s(n.rentRange, 80), commute: s(n.commute, 130), why: s(n.why, 340), watchOut: s(n.watchOut, 260) })).filter(n => n.name),
            rent: a.rentEstimate && typeof a.rentEstimate === 'object' ? range(a.rentEstimate.low, a.rentEstimate.high) : null,
            monthly: arr(a.monthly, 8).map(m => ({ item: s(m.item, 50), range: range(m.low, m.high), note: s(m.note, 90) })).filter(m => m.item && m.range),
            forYou: arr(a.forYou, 4).map(f => ({ title: s(f.title, 70), tips: list(f.tips, 4, 300) })).filter(f => f.title && f.tips.length),
            worry: a.worry && typeof a.worry === 'object' ? { headline: s(a.worry.headline, 240), steps: list(a.worry.steps, 5, 300) } : null,
            extraTasks: {},
            scripts: arr(a.scripts, 2).map(x => ({ title: s(x.title, 70), to: s(x.to, 70), message: s(x.message, 1100) })).filter(x => x.title && x.message),
            redFlags: list(a.redFlags, 6, 260),
            gotchas: list(local.gotchas, 5, 260),
            firstWeek: list(local.firstWeek, 5, 260)
        };
        ['w8', 'w4', 'w1', 'day', 'd30'].forEach(k => { out.extraTasks[k] = list(a.extraTasks && a.extraTasks[k], 3, 260); });
        if (out.worry && !out.worry.steps.length) out.worry = null;
        return out.summary || out.neighborhoods.length || out.forYou.length ? out : null;
    }

    const TRACKER = ['Electricity', 'Gas / heat', 'Water, sewer, trash', 'Internet', 'Renters insurance', 'USPS mail forwarding',
        'Bank and credit cards', 'Employer / payroll address', 'Driver\'s license', 'Car registration and insurance',
        'Voter registration', 'Doctor, dentist, pharmacy', 'Subscriptions and deliveries'];

    /* ================= PDF DRAWING =================
       Bold blueprint style: a navy cover with a lit skyline and countdown
       badge, a colour for every section (full-bleed band with an icon),
       stat tiles, phase cards, a cost range chart and fillable rounded
       checkboxes. Standard Helvetica, so nothing extra to download. */
    const C = {
        navy: [15, 31, 51], navy2: [24, 46, 74], skyline: [26, 50, 78], skylineLit: [252, 196, 84], skylineDim: [40, 68, 100],
        ink: [17, 24, 39], text: [55, 65, 81], heading: [35, 58, 86],
        teal: [18, 138, 138], tealBright: [79, 197, 190],
        sky: [37, 125, 230], violet: [118, 86, 214], coral: [232, 88, 74], green: [20, 156, 104],
        amber: [245, 163, 25], amberDark: [214, 116, 8], warn: [194, 86, 12],
        grey: [148, 156, 168], greyDark: [107, 114, 128], line: [228, 232, 236], track: [236, 239, 243],
        coverText: [214, 224, 234], white: [255, 255, 255]
    };
    const tint = (c, t) => c.map(v => Math.round(v + (255 - v) * t));
    const shade = (c, t) => c.map(v => Math.round(v * (1 - t)));
    const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
    const PHASE_COLORS = { w8: C.sky, w4: C.violet, w1: C.coral, day: C.amber, d30: C.green };
    const CHECK_LH = 14.2;
    const PHASE_SHORT = { w8: '8 WEEKS', w4: '4 WEEKS', w1: '1 WEEK', day: 'MOVE DAY', d30: 'FIRST 30' };

    /* Helvetica in PDFs only knows Windows-1252, so swap characters it can't draw. */
    function clean(s) {
        return String(s == null ? '' : s)
            .replace(/[→⟶]/g, 'to').replace(/[≥]/g, '>=').replace(/[≤]/g, '<=').replace(/[×]/g, 'x')
            .replace(/\u00a0/g, ' ').replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, '');
    }

    /* Cover skyline, in a 952 x 1233 design grid: [x, width, height, antennaHeight] */
    const SKYLINE = [[0, 71, 222], [72, 51, 163], [129, 61, 266, 34], [193, 87, 155], [290, 83, 120], [382, 82, 176],
        [471, 92, 200, 45], [570, 61, 235], [640, 72, 163], [717, 66, 179], [786, 47, 163], [834, 64, 232], [908, 44, 132, 25]];

    function makeDoc(jsPDF) {
        // compress stays off: jsPDF drops the fillable checkboxes from compressed files.
        const doc = new jsPDF({ unit: 'pt', format: 'letter', compress: false });
        const W = doc.internal.pageSize.getWidth();
        const H = doc.internal.pageSize.getHeight();
        const M = 60;
        const st = { doc, W, H, M, cw: W - M * 2, top: 86, y: 86, bottom: H - 70, fields: 0, accent: C.teal, sections: [],
            canForm: typeof doc.AcroFormCheckBox === 'function' };

        st.color = (c, kind) => { if (kind === 'fill') doc.setFillColor(c[0], c[1], c[2]); else if (kind === 'draw') doc.setDrawColor(c[0], c[1], c[2]); else doc.setTextColor(c[0], c[1], c[2]); };
        st.font = (size, weight) => { doc.setFont('helvetica', weight || 'normal'); doc.setFontSize(size); };
        st.newPage = () => { doc.addPage(); st.y = st.top; };
        st.ensure = h => { if (st.y + h > st.bottom) st.newPage(); };
        st.poly = (pts, style) => {
            const d = []; for (let i = 1; i < pts.length; i += 1) d.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
            doc.lines(d, pts[0][0], pts[0][1], [1, 1], style, true);
        };

        st.anchor = (cx, top, s, col, lw) => {
            st.color(col, 'draw'); doc.setLineWidth(lw);
            doc.setLineCap('round'); doc.setLineJoin('round');
            const r = s * 0.11;
            doc.circle(cx, top + r, r, 'S');
            doc.line(cx, top + 2 * r, cx, top + s);
            doc.line(cx - s * 0.24, top + s * 0.37, cx + s * 0.24, top + s * 0.37);
            const a = s * 0.42, y0 = top + s * 0.6;
            doc.lines([[0, s * 0.24, a * 0.45, s * 0.4, a, s * 0.4], [a * 0.55, 0, a, -s * 0.16, a, -s * 0.4]], cx - a, y0, [1, 1], 'S', false);
            doc.line(cx - a - s * 0.07, y0 + s * 0.07, cx - a, y0);
            doc.line(cx + a + s * 0.07, y0 + s * 0.07, cx + a, y0);
            doc.setLineCap('butt'); doc.setLineJoin('miter');
        };

        /* Small line icons, drawn in `col` inside an s x s box centred on (cx, cy). */
        st.icon = (name, cx, cy, s, col) => {
            st.color(col, 'draw'); st.color(col, 'fill'); doc.setLineWidth(Math.max(1.2, s * 0.08));
            doc.setLineCap('round'); doc.setLineJoin('round');
            const P = (x, y) => [cx + x * s, cy + y * s];
            const L = (a, b) => doc.line(a[0], a[1], b[0], b[1]);
            if (name === 'pin') {
                doc.circle(cx, cy - s * 0.12, s * 0.27, 'S');
                L(P(-0.25, 0.0), P(0, 0.44)); L(P(0.25, 0.0), P(0, 0.44));
                doc.circle(cx, cy - s * 0.12, s * 0.08, 'F');
            } else if (name === 'calendar') {
                doc.roundedRect(cx - s * 0.4, cy - s * 0.3, s * 0.8, s * 0.7, 2, 2, 'S');
                L(P(-0.4, -0.1), P(0.4, -0.1));
                L(P(-0.2, -0.44), P(-0.2, -0.22)); L(P(0.2, -0.44), P(0.2, -0.22));
                [[-0.22, 0.07], [0, 0.07], [0.22, 0.07], [-0.22, 0.24], [0, 0.24]].forEach(p => doc.rect(cx + p[0] * s - 1.3, cy + p[1] * s - 1.3, 2.6, 2.6, 'F'));
            } else if (name === 'money') {
                doc.circle(cx, cy, s * 0.42, 'S');
                st.font(s * 0.62, 'bold'); st.color(col); doc.text('$', cx, cy + s * 0.22, { align: 'center' });
            } else if (name === 'box') {
                doc.rect(cx - s * 0.38, cy - s * 0.1, s * 0.76, s * 0.5, 'S');
                st.poly([P(-0.38, -0.1), P(-0.26, -0.36), P(0.26, -0.36), P(0.38, -0.1)], 'S');
                L(P(0, -0.36), P(0, 0.08));
            } else if (name === 'bolt') {
                st.poly([P(0.1, -0.46), P(-0.28, 0.06), P(-0.02, 0.06), P(-0.1, 0.46), P(0.28, -0.08), P(0.02, -0.08)], 'F');
            } else if (name === 'city') {
                doc.rect(cx - s * 0.42, cy - s * 0.02, s * 0.24, s * 0.44, 'S');
                doc.rect(cx - s * 0.14, cy - s * 0.42, s * 0.28, s * 0.84, 'S');
                doc.rect(cx + s * 0.18, cy - s * 0.16, s * 0.24, s * 0.58, 'S');
            } else if (name === 'star') {
                const pts = [];
                for (let i = 0; i < 10; i += 1) { const r = i % 2 ? s * 0.2 : s * 0.46, a = -Math.PI / 2 + i * Math.PI / 5; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
                st.poly(pts, 'F');
            } else if (name === 'chat') {
                doc.roundedRect(cx - s * 0.42, cy - s * 0.34, s * 0.84, s * 0.56, 3, 3, 'S');
                st.poly([P(-0.2, 0.22), P(-0.3, 0.42), P(-0.02, 0.22)], 'S');
                [-0.18, 0, 0.18].forEach(x => doc.circle(cx + x * s, cy - s * 0.06, s * 0.05, 'F'));
            } else {
                [-0.26, 0, 0.26].forEach(y => { doc.circle(cx - s * 0.32, cy + y * s, s * 0.06, 'F'); L(P(-0.16, y), P(0.4, y)); });
            }
            doc.setLineCap('butt'); doc.setLineJoin('miter');
        };

        /* A new section: a full-bleed colour band with an icon and a big number.
           A fresh page when there isn't room for a good start. */
        st.section = (title, opts) => {
            const o = opts || {};
            const accent = o.accent || C.teal;
            if (st.y > st.top && (o.newPage || st.y + (o.need || 230) > st.bottom)) st.newPage();
            const atTop = st.y <= st.top;
            const num = st.sections.length + 1;
            const bandY = atTop ? 60 : st.y + 20;
            const bandH = atTop ? 76 : 60;
            const mid = bandY + bandH / 2;
            st.color(accent, 'fill'); doc.rect(0, bandY, W, bandH, 'F');
            st.color(shade(accent, 0.22), 'fill'); doc.rect(0, bandY + bandH, W, 3, 'F');
            st.font(atTop ? 70 : 56, 'bold'); st.color(shade(accent, 0.1));
            doc.text(String(num).padStart(2, '0'), W - M + 6, bandY + bandH - 6, { align: 'right' });
            const r = atTop ? 19 : 16;
            st.color(C.white, 'fill'); doc.circle(M + r, mid, r, 'F');
            st.icon(o.icon || 'list', M + r, mid, r * 1.05, accent);
            st.font(7.5, 'bold'); st.color(tint(accent, 0.62));
            doc.text('SECTION ' + String(num).padStart(2, '0'), M + r * 2 + 13, mid - (atTop ? 9 : 7));
            st.font(atTop ? 21 : 18, 'bold'); st.color(C.white);
            doc.text(clean(title), M + r * 2 + 13, mid + (atTop ? 12 : 10));
            st.y = bandY + bandH + 30;
            st.accent = accent;
            const page = doc.getNumberOfPages();
            st.sections.push({ title, page, accent, icon: o.icon || 'list', num });
            return page;
        };
        st.para = (text, opts) => {
            const o = Object.assign({ size: 10.4, weight: 'normal', color: C.text, gap: 10, indent: 0, lh: 1.55 }, opts || {});
            st.font(o.size, o.weight); st.color(o.color);
            const lines = doc.splitTextToSize(clean(text), st.cw - o.indent);
            const lh = o.size * o.lh;
            lines.forEach(line => { st.ensure(lh); doc.text(line, M + o.indent, st.y); st.y += lh; });
            st.y += o.gap - (lh - o.size);
        };
        st.h2 = (text, right, col) => {
            const a = col || st.accent;
            st.ensure(80);
            st.y += 14;
            st.color(a, 'fill'); doc.roundedRect(M, st.y - 11, 4.5, 14, 2, 2, 'F');
            st.font(13.5, 'bold'); st.color(shade(a, 0.18));
            doc.text(clean(text), M + 13, st.y);
            if (right) right(M + 13 + doc.getTextWidth(clean(text)) + 10, st.y);
            st.y += 20;
        };
        st.pill = (text, xRight, yTop, col) => {
            st.font(7.4, 'bold');
            const w = doc.getTextWidth(clean(text)) + 14;
            st.color(col, 'fill'); doc.roundedRect(xRight - w, yTop, w, 15, 7.5, 7.5, 'F');
            st.color(C.white); doc.text(clean(text), xRight - w / 2, yTop + 10.4, { align: 'center' });
            return w;
        };
        st.checkbox = (x, yTop, col) => {
            const s = 12, a = col || st.accent;
            st.color(C.white, 'fill'); st.color(a, 'draw'); doc.setLineWidth(1.3);
            doc.roundedRect(x, yTop, s, s, 2.8, 2.8, 'FD');
            if (!st.canForm) return;
            try {
                const cb = new doc.AcroFormCheckBox();
                cb.fieldName = 'check_' + (st.fields += 1);
                cb.Rect = [x + 1.5, yTop + 1.5, s - 3, s - 3];
                cb.appearanceState = 'Off';
                try { cb.color = hex(shade(a, 0.15)); } catch (e) { /* colour is cosmetic */ }
                doc.addField(cb);
            } catch (e) { st.canForm = false; }
        };
        st.checkLines = (text, width) => { st.font(10.2, 'normal'); return doc.splitTextToSize(clean(text), width - 22); };
        /* Draws a checkbox item at (x, baseline y) with no page logic; returns its height. */
        st.checkAt = (x, y, text, width, col) => {
            const lines = st.checkLines(text, width);
            st.checkbox(x, y - 9.6, col);
            st.font(10.2, 'normal'); st.color(C.text);
            lines.forEach((l, i) => doc.text(l, x + 21, y + i * CHECK_LH));
            return lines.length * CHECK_LH + 7.5;
        };
        st.check = (text, opts) => {
            const o = opts || {};
            const x = M + (o.indent || 0), w = (o.width || st.cw) - (o.indent || 0);
            st.ensure(st.checkLines(text, w).length * CHECK_LH + 6);
            st.y += st.checkAt(x, st.y, text, w, o.color);
        };
        st.bullet = text => {
            st.font(10.2, 'normal');
            const lines = doc.splitTextToSize(clean(text), st.cw - 16);
            const lh = 14.6;
            st.ensure(lines.length * lh + 4);
            st.color(st.accent, 'fill'); doc.circle(M + 3.5, st.y - 3.4, 2.8, 'F');
            st.color(C.white, 'fill'); doc.circle(M + 3.5, st.y - 3.4, 1, 'F');
            st.color(C.text);
            lines.forEach((l, i) => doc.text(l, M + 14, st.y + i * lh));
            st.y += lines.length * lh + 6;
        };

        /* A tinted card with a coloured edge: optional title row, then checklist items. */
        st.card = o => {
            const a = o.color || st.accent;
            const inner = st.cw - 40;
            const itemsH = o.items.reduce((h, t) => h + st.checkLines(t, inner).length * CHECK_LH + 7.5, 0);
            const headH = o.title ? 34 : 8;
            const total = headH + itemsH + 14;
            if (total < st.bottom - st.top) st.ensure(total);
            const y0 = st.y;
            st.color(tint(a, 0.93), 'fill'); doc.roundedRect(M, y0, st.cw, total, 7, 7, 'F');
            st.color(a, 'fill'); doc.roundedRect(M, y0, 12, total, 6, 6, 'F');
            st.color(tint(a, 0.93), 'fill'); doc.rect(M + 6, y0, 6, total, 'F');
            if (o.title) {
                st.font(13, 'bold'); st.color(shade(a, 0.22)); doc.text(clean(o.title), M + 24, y0 + 23);
                if (o.when) { const tw = doc.getTextWidth(clean(o.title)); st.font(9.5, 'normal'); st.color(C.greyDark); doc.text(clean(o.when), M + 24 + tw + 9, y0 + 23); }
                if (o.tag) st.pill(o.tag, M + st.cw - 14, y0 + 12, o.tagColor || a);
            }
            let y = y0 + headH + 12;
            o.items.forEach(t => { y += st.checkAt(M + 24, y, t, inner, a); });
            st.y = y0 + total + 14;
        };

        /* cols: [{ label, w (share of width) }]; cells: string or { t, bold, link, check, color } */
        st.table = (cols, rows, opts) => {
            const o = opts || {};
            const a = o.accent || st.accent;
            const pad = 10, fs = 9.4, lh = 13.2;
            const widths = cols.map(c => c.w * st.cw);
            const xs = []; let acc = M; widths.forEach(w => { xs.push(acc); acc += w; });
            const header = () => {
                st.ensure(28 + 34);
                st.color(a, 'fill'); doc.roundedRect(M, st.y, st.cw, 28, 5, 5, 'F'); doc.rect(M, st.y + 14, st.cw, 14, 'F');
                st.font(8.4, 'bold'); st.color(C.white);
                cols.forEach((c, i) => doc.text(clean(c.label).toUpperCase(), xs[i] + pad, st.y + 17.5));
                st.y += 28;
            };
            header();
            rows.forEach((row, ri) => {
                const total = o.boldLast && ri === rows.length - 1;
                const cells = row.map((cell, i) => {
                    const c = cell && typeof cell === 'object' ? Object.assign({}, cell) : { t: cell };
                    if (total && c.bold !== false) c.bold = true;
                    st.font(fs, c.bold ? 'bold' : 'normal');
                    c.lines = c.check ? [''] : doc.splitTextToSize(clean(c.t == null ? '' : c.t), widths[i] - pad * 2);
                    return c;
                });
                const hgt = Math.max(o.minRow || 0, Math.max.apply(null, cells.map(c => c.lines.length)) * lh + 17);
                if (st.y + hgt > st.bottom) { st.newPage(); header(); }
                const y0 = st.y;
                if (ri % 2 === 1 || total) { st.color(tint(a, total ? 0.85 : 0.94), 'fill'); doc.rect(M, y0, st.cw, hgt, 'F'); }
                cells.forEach((c, i) => {
                    const x = xs[i] + pad;
                    if (c.check) { st.checkbox(x, y0 + (hgt - 12) / 2, a); return; }
                    st.font(fs, c.bold ? 'bold' : 'normal');
                    st.color(c.link ? shade(a, 0.1) : (c.color || (c.bold ? C.ink : C.text)));
                    c.lines.forEach((l, k) => {
                        const ty = y0 + 9 + fs * 0.8 + k * lh;
                        if (c.link) {
                            doc.textWithLink(l, x, ty, { url: c.link });
                            st.color(shade(a, 0.1), 'draw'); doc.setLineWidth(0.6);
                            doc.line(x, ty + 1.6, x + doc.getTextWidth(l), ty + 1.6);
                        } else doc.text(l, x, ty);
                    });
                });
                st.color(C.line, 'draw'); doc.setLineWidth(0.5); doc.line(M, y0 + hgt, M + st.cw, y0 + hgt);
                st.y += hgt;
            });
            st.y += o.after == null ? 22 : o.after;
        };
        return st;
    }

    function drawCover(st, v, ctx, budget) {
        const { doc, W, H, M } = st;
        const sx = W / 952, sy = H / 1233;
        st.color(C.navy, 'fill'); doc.rect(0, 0, W, H, 'F');
        // A soft glow behind the countdown badge.
        [[0.05, 260], [0.09, 190], [0.13, 120]].forEach(g => { st.color(tint(C.navy, g[0]), 'fill'); doc.circle(W - M - 58, 300, g[1], 'F'); });
        // Skyline with lit windows.
        SKYLINE.forEach((b, bi) => {
            const x = b[0] * sx, w = b[1] * sx, h = b[2] * sy, top = H - h;
            st.color(C.skyline, 'fill'); doc.rect(x, top, w, h + 1, 'F');
            if (b[3]) { st.color(C.skyline, 'draw'); doc.setLineWidth(3); const ax = x + w / 2; doc.line(ax, top, ax, top - b[3] * sy); st.color(C.amber, 'fill'); doc.circle(ax, top - b[3] * sy, 2, 'F'); }
            for (let wy = top + 10, row = 0; wy < H - 14; wy += 12, row += 1) {
                for (let wx = x + 6, col = 0; wx + 4 < x + w - 4; wx += 9, col += 1) {
                    const lit = (bi * 7 + row * 5 + col * 3) % 7 === 0;
                    st.color(lit ? C.skylineLit : C.skylineDim, 'fill'); doc.rect(wx, wy, 3.4, 4.6, 'F');
                }
            }
        });
        st.color(C.amber, 'fill'); doc.rect(0, 0, W, 6, 'F');

        st.anchor(M + 12, 62, 28, C.amber, 2.6);
        st.font(15, 'bold'); st.color(C.white); doc.text('Anchor Down', M + 40, 78);
        st.font(9.5, 'normal'); st.color(C.tealBright); doc.text('Move smarter. Settle faster.', M + 40, 92);

        // Countdown badge.
        const days = daysBetween(today(), v.move);
        const bx = W - M - 58, by = 300;
        st.color(shade(C.amber, 0.45), 'fill'); doc.circle(bx + 3, by + 4, 58, 'F');
        st.color(C.amber, 'fill'); doc.circle(bx, by, 58, 'F');
        st.color(C.navy, 'draw'); doc.setLineWidth(1); doc.setLineDashPattern([2, 3], 0); doc.circle(bx, by, 50, 'S'); doc.setLineDashPattern([], 0);
        st.color(C.navy);
        if (days > 0) {
            st.font(days > 99 ? 34 : 42, 'bold'); doc.text(String(days), bx, by + 8, { align: 'center' });
            st.font(7.5, 'bold'); doc.text(days === 1 ? 'DAY TO GO' : 'DAYS TO GO', bx, by + 24, { align: 'center' });
        } else {
            st.font(18, 'bold'); doc.text(days === 0 ? 'MOVE' : 'DAY', bx, by + 1, { align: 'center' });
            doc.text(days === 0 ? 'DAY' : String(Math.abs(days)), bx, by + 21, { align: 'center' });
        }

        st.font(10, 'bold'); st.color(C.amber);
        doc.text(ctx.advice ? 'YOUR PERSONAL RELOCATION PLAN' : 'FREE RELOCATION PLAN', M, 236);
        st.color(C.amber, 'fill'); doc.rect(M, 244, 34, 3, 'F');
        let lines;
        const who = ctx.advice && v.name ? clean(v.name.split(' ')[0]) + '\u2019s move' : 'Your move';
        if (days > 1) lines = [[who, C.white], ['to ' + ctx.destName + ',', C.amber], ['in ' + days + ' days', C.white]];
        else if (days === 1) lines = [[who, C.white], ['to ' + ctx.destName + ',', C.amber], ['is tomorrow', C.white]];
        else if (days === 0) lines = [[who, C.white], ['to ' + ctx.destName + ',', C.amber], ['is today', C.white]];
        else lines = [['Settling in', C.white], ['to ' + ctx.destName + ',', C.amber], ['day ' + Math.abs(days), C.white]];
        st.font(36, 'bold');
        let y = 290;
        lines.forEach(l => doc.splitTextToSize(clean(l[0]), W - M * 2 - 140).forEach(part => { st.color(l[1]); doc.text(part, M, y); y += 41; }));

        // Route: origin dot, dashed arc, destination pin.
        y += 22;
        const x0 = M + 6, x1 = M + 300, ry = y + 22;
        st.color(C.tealBright, 'draw'); doc.setLineWidth(1.8); doc.setLineDashPattern([5, 5], 0);
        doc.lines([[90, -34, 204, -34, x1 - x0, 0]], x0, ry, [1, 1], 'S', false);
        doc.setLineDashPattern([], 0);
        st.color(C.tealBright, 'fill'); doc.circle(x0, ry, 5.5, 'F');
        st.color(C.navy, 'fill'); doc.circle(x0, ry, 2.2, 'F');
        st.color(C.amber, 'fill'); doc.circle(x1, ry - 6, 8, 'F'); st.poly([[x1 - 7, ry - 2], [x1 + 7, ry - 2], [x1, ry + 9]], 'F');
        st.color(C.navy, 'fill'); doc.circle(x1, ry - 6, 3, 'F');
        st.font(9.5, 'bold'); st.color(C.white);
        doc.text(clean(v.originLabel), x0 - 6, ry + 24);
        doc.text(clean(ctx.destLabel), x1 + 8, ry + 24, { align: 'right' });
        y = ry + 52;

        st.font(11.5, 'normal'); st.color(C.coverText);
        doc.splitTextToSize(clean(fmtLong(v.move)), st.cw).forEach(l => { doc.text(l, M, y); y += 17; });
        st.font(10.5, 'normal'); st.color([160, 178, 198]);
        doc.text(clean(HOUSING[v.housing].label + '  ·  about ' + T.range(budget.total) + ' cash to move in (estimate)'), M, y + 2);

        st.color(C.navy, 'fill'); doc.rect(0, H - 44, W, 44, 'F');
        st.color(C.amber, 'fill'); doc.rect(0, H - 44, W, 2, 'F');
        st.font(8, 'normal'); st.color([170, 184, 200]);
        doc.text(clean('Prepared ' + iso(today()) + '  ·  anchordown.org  ·  ' + (ctx.advice ? 'local advice written with AI from your answers' : 'built in your browser, nothing was uploaded')), M, H - 30);
    }

    function drawContents(st, sections) {
        const { doc, M } = st;
        doc.setPage(2);
        let y = 92;
        st.font(26, 'bold'); st.color(C.ink); doc.text('Contents', M, y);
        st.color(C.amber, 'fill'); doc.rect(M, y + 9, 40, 3.5, 'F');
        y += 36;
        st.font(10.4, 'normal'); st.color(C.text);
        const intro = 'Every entry below is a link: click to jump straight to that section. ' +
            (st.canForm ? 'The checkboxes throughout are fillable: tick them in any PDF reader and save the file to keep your progress.' : 'Print it and tick the boxes as you go.');
        doc.splitTextToSize(intro, st.cw).forEach(l => { doc.text(l, M, y); y += 16; });
        y += 20;
        const step = Math.max(32, Math.min(44, (st.bottom - y - 190) / Math.max(1, sections.length)));
        sections.forEach(s => {
            st.color(s.accent, 'fill'); doc.roundedRect(M, y - 19, 30, 30, 7, 7, 'F');
            st.icon(s.icon, M + 15, y - 4, 16, C.white);
            st.font(7, 'bold'); st.color(s.accent); doc.text('SECTION ' + String(s.num).padStart(2, '0'), M + 44, y - 8);
            st.font(12.5, 'bold'); st.color(C.ink); doc.text(clean(s.title), M + 44, y + 6);
            const tEnd = M + 44 + doc.getTextWidth(clean(s.title)) + 10;
            st.font(11, 'bold');
            const pn = String(s.page - 1), pw = doc.getTextWidth(pn);
            st.color([205, 211, 219], 'fill');
            for (let dx = tEnd; dx < M + st.cw - pw - 12; dx += 6) doc.circle(dx, y + 3, 0.8, 'F');
            st.color(s.accent); doc.text(pn, M + st.cw, y + 6, { align: 'right' });
            doc.link(M, y - 20, st.cw, Math.min(34, step - 4), { pageNumber: s.page });
            y += step;
        });
        y += 6;
        // How to use it.
        const tips = ['Tap any line above to jump to that section.', 'Tick the boxes in any PDF reader, then save to keep them.', 'Print it: every page works on paper too.'];
        const ch = 40 + tips.length * 20;
        st.color(tint(C.amber, 0.88), 'fill'); doc.roundedRect(M, y, st.cw, ch, 8, 8, 'F');
        st.font(8, 'bold'); st.color(C.amberDark); doc.text('HOW TO USE THIS PLAN', M + 18, y + 22);
        tips.forEach((t, i) => {
            const ty = y + 42 + i * 20;
            st.color(C.amber, 'fill'); doc.circle(M + 24, ty - 3.5, 5.5, 'F');
            st.color(C.white, 'draw'); doc.setLineWidth(1.3); doc.lines([[2, 2], [4, -4.4]], M + 21, ty - 3.6, [1, 1], 'S', false);
            st.font(9.8, 'normal'); st.color(C.text); doc.text(clean(t), M + 38, ty);
        });
        y += ch + 22;
        st.font(8.5, 'normal'); st.color(C.greyDark);
        doc.splitTextToSize('Costs are estimates for planning, not quotes. Rules change: check the official source before you rely on one. This is general information, not legal or financial advice.', st.cw)
            .forEach(l => { doc.text(l, M, y); y += 12.5; });
    }

    function drawGlance(st, v, ctx, budget, phases) {
        const { doc, M } = st;
        const page = st.section('Your move at a glance', { newPage: true, accent: C.teal, icon: 'pin' });
        const days = daysBetween(today(), v.move);
        const c = ctx.city;
        const share = sharedRent(v, ctx);
        const rent = share || (c && c.rent ? c.rent[v.housing] : null) || (ctx.advice && ctx.advice.rent) || null;
        const R = ctx.rules;

        // Route strip.
        const y0 = st.y - 8;
        st.color(C.navy, 'fill'); doc.roundedRect(M, y0, st.cw, 60, 8, 8, 'F');
        const ox = M + 24, dx = M + st.cw - 24, ly = y0 + 23;
        st.color(C.tealBright, 'draw'); doc.setLineWidth(1.6); doc.setLineDashPattern([4, 4], 0); doc.line(ox + 8, ly, dx - 10, ly); doc.setLineDashPattern([], 0);
        st.color(C.tealBright, 'fill'); doc.circle(ox, ly, 5, 'F');
        st.color(C.amber, 'fill'); doc.circle(dx, ly, 7, 'F'); st.color(C.navy, 'fill'); doc.circle(dx, ly, 2.6, 'F');
        st.font(8, 'bold'); const ct = clean(countdownText(days).toUpperCase()); const cw2 = doc.getTextWidth(ct) + 16;
        st.color(C.amber, 'fill'); doc.roundedRect(M + st.cw / 2 - cw2 / 2, ly - 8, cw2, 16, 8, 8, 'F');
        st.color(C.navy); doc.text(ct, M + st.cw / 2, ly + 3, { align: 'center' });
        st.font(9.5, 'bold'); st.color(C.white);
        doc.text(clean(v.originLabel), M + 16, y0 + 47);
        doc.text(clean(ctx.destLabel), M + st.cw - 16, y0 + 47, { align: 'right' });
        st.font(8.5, 'normal'); st.color([170, 188, 206]);
        doc.text(clean(fmtShort(v.move)), M + st.cw / 2, y0 + 47, { align: 'center' });
        st.y = y0 + 60 + 16;

        // Stat tiles, 2 x 3.
        const capM = R && typeof R.cap_months === 'number' ? R.cap_months : null;
        const tiles = [
            ['DAYS TO GO', days > 0 ? String(days) : (days === 0 ? 'Move day' : 'Day ' + Math.abs(days)), C.amberDark, 'calendar'],
            ['CASH TO MOVE IN (EST.)', T.range(budget.total), C.green, 'money'],
            ['HOUSING', HOUSING[v.housing].label, C.violet, 'box'],
            [share ? 'YOUR RENT SHARE (EST.)' : 'TYPICAL RENT (EST.)', rent ? T.range(rent) + '/mo' : T.range([1200, 2500]) + ' (US)', C.sky, 'city'],
            !(c && c.costOfLiving) && ctx.advice && ctx.advice.monthly.length
                ? ['MONTHLY BUDGET (EST.)', T.range(ctx.advice.monthly.reduce((a, m) => [a[0] + m.range[0], a[1] + m.range[1]], [0, 0])), C.teal, 'star']
                : c && c.census ? ['RENT VS. THE US MEDIAN', Math.abs(c.census.vsUS) < 3 ? 'About the same' : Math.abs(c.census.vsUS) + '% ' + (c.census.vsUS > 0 ? 'above' : 'below'), C.teal, 'star']
                : ['COST OF LIVING', c && c.costOfLiving ? (T.vsUSLabel(c.costOfLiving.vsUS) || 'See city page') : 'Look it up locally', C.teal, 'star'],
            ['DEPOSIT CAP', R ? (capM ? capM + ' month' + (capM === 1 ? '' : 's') + '\u2019 rent' : 'No state cap') : 'Check local law', C.coral, 'pin']
        ];
        const tw = (st.cw - 12) / 2, th = 54;
        tiles.forEach((t, i) => {
            const x = M + (i % 2) * (tw + 12), y = st.y + Math.floor(i / 2) * (th + 10);
            st.color(tint(t[2], 0.9), 'fill'); doc.roundedRect(x, y, tw, th, 7, 7, 'F');
            st.color(t[2], 'fill'); doc.circle(x + 26, y + th / 2, 15, 'F');
            st.icon(t[3], x + 26, y + th / 2, 15, C.white);
            st.font(7.2, 'bold'); st.color(shade(t[2], 0.1)); doc.text(t[0], x + 50, y + 21);
            st.font(14.5, 'bold'); st.color(shade(t[2], 0.45));
            doc.text(doc.splitTextToSize(clean(t[1]), tw - 60)[0], x + 50, y + 40);
        });
        st.y += 3 * th + 20 + 22;

        let summary = 'You\'re moving from ' + v.originLabel + ' to ' + ctx.destLabel + ' on ' + fmtLong(v.move) + ', into a ' + HOUSING[v.housing].label + ' place. ' +
            (days >= 0 ? 'That\'s ' + countdownText(days).replace(/ to go$/, '') + ' away. ' : 'You moved ' + Math.abs(days) + ' days ago, so the first-30-days list matters most now. ');
        if (ctx.advice && ctx.advice.summary) summary = ctx.advice.summary + ' ';
        else if (c && c.tagline) summary += c.tagline + ' ';
        summary += 'By our estimates you\'ll want ' + T.range(budget.total) + ' in cash before your first paycheck; the cost page breaks that down line by line.';
        st.para(summary);

        const now = phases.find(p => p.status === 'now') || phases.find(p => p.status === 'upcoming') || phases[phases.length - 1];
        const behind = phases.filter(p => p.status === 'passed' && p.key !== 'd30' && p.key !== 'day' && days >= 0).length;
        if (behind) st.para('Your move is closer than 8 weeks, so ' + behind + ' timeline phase' + (behind > 1 ? 's are' : ' is') + ' marked "catch up". Do those first.', { size: 9.6, color: C.warn, gap: 8 });
        if (ctx.advice && ctx.advice.priorities.length) { drawDecisions(st, ctx.advice.priorities); return page; }
        st.y += 4;
        st.card({ title: 'Start here', when: 'from ' + now.title.toLowerCase(), tag: 'DO THESE FIRST', tagColor: C.amberDark, color: C.teal, items: now.tasks.slice(0, 4) });
        return page;
    }

    /* ---------- personal-plan pages (only when the plan writer answered) ---------- */
    function drawDecisions(st, items) {
        const { doc, M } = st;
        st.h2('The three decisions that matter most', null, C.teal);
        items.forEach((p, i) => {
            const col = [C.teal, C.sky, C.violet][i % 3];
            st.font(10, 'normal');
            const lines = p.detail ? doc.splitTextToSize(clean(p.detail), st.cw - 40) : [];
            const h = 20 + lines.length * 14.4 + 10;
            st.ensure(h);
            const y = st.y;
            st.color(col, 'fill'); doc.circle(M + 12, y - 4, 12, 'F');
            st.font(11.5, 'bold'); st.color(C.white); doc.text(String(i + 1), M + 12, y, { align: 'center' });
            st.font(11.5, 'bold'); st.color(C.ink); doc.text(clean(p.title), M + 34, y);
            st.font(10, 'normal'); st.color(C.text); lines.forEach((l, k) => doc.text(l, M + 34, y + 17 + k * 14.4));
            st.y = y + h;
        });
        st.y += 4;
    }

    function drawNeighborhoods(st, v, ctx) {
        const { doc, M } = st;
        const A = ctx.advice;
        const page = st.section('Neighborhoods, ranked for you', { need: 330, accent: C.violet, icon: 'pin' });
        st.para('Ranked for your commute' + (v.work ? ' to ' + v.work : '') + ', your budget and what you said matters. Rents and travel times are estimates: check live listings, and try the commute at rush hour before you sign.', { gap: 16 });
        const cols = [C.violet, C.sky, C.teal, C.coral];
        A.neighborhoods.forEach((n, i) => {
            const col = cols[i % cols.length];
            const tx = M + 66, inner = st.cw - 66 - 16;
            const statW = (inner - 10) / 2;
            st.font(9.4, 'bold');
            const rentL = doc.splitTextToSize(clean(n.rentRange || 'Check live listings'), statW - 20);
            const comL = doc.splitTextToSize(clean(n.commute || 'Try it at rush hour'), statW - 20);
            const statH = 24 + Math.max(rentL.length, comL.length) * 12.4;
            st.font(10, 'normal');
            const why = n.why ? doc.splitTextToSize(clean(n.why), inner) : [];
            st.font(9.6, 'normal');
            const watch = n.watchOut ? doc.splitTextToSize(clean('Watch out: ' + n.watchOut), inner) : [];
            const h = 46 + statH + 20 + why.length * 14.4 + (watch.length ? 4 + watch.length * 13.6 : 0) + 8;
            st.ensure(h + 12);
            const y0 = st.y;
            st.color(tint(col, 0.93), 'fill'); doc.roundedRect(M, y0, st.cw, h, 9, 9, 'F');
            st.color(col, 'fill'); doc.roundedRect(M + 14, y0 + 14, 40, 44, 9, 9, 'F');
            st.font(6.4, 'bold'); st.color(tint(col, 0.65)); doc.text(i === 0 ? 'BEST FIT' : 'RANK', M + 34, y0 + 27, { align: 'center' });
            st.font(19, 'bold'); st.color(C.white); doc.text(String(i + 1), M + 34, y0 + 50, { align: 'center' });
            let pw = 0;
            if (n.bestFor) pw = st.pill(n.bestFor.toUpperCase(), M + st.cw - 14, y0 + 16, col);
            st.font(14.5, 'bold'); st.color(shade(col, 0.4));
            doc.text(doc.splitTextToSize(clean(n.name), st.cw - 66 - pw - 30)[0], tx, y0 + 30);
            let y = y0 + 44;
            [['TYPICAL RENT', rentL], ['YOUR COMMUTE', comL]].forEach((b, k) => {
                const sx = tx + k * (statW + 10);
                st.color(C.white, 'fill'); doc.roundedRect(sx, y, statW, statH, 6, 6, 'F');
                st.font(6.8, 'bold'); st.color(shade(col, 0.05)); doc.text(b[0], sx + 10, y + 13);
                st.font(9.4, 'bold'); st.color(C.ink); b[1].forEach((l, j) => doc.text(l, sx + 10, y + 27 + j * 12.4));
            });
            y += statH + 20;
            st.font(10, 'normal'); st.color(C.text); why.forEach((l, k) => doc.text(l, tx, y + k * 14.4));
            y += why.length * 14.4;
            if (watch.length) { y += 4; st.font(9.6, 'normal'); st.color(C.warn); watch.forEach((l, k) => doc.text(l, tx, y + k * 13.6)); }
            st.y = y0 + h + 12;
        });
        return page;
    }

    function drawForYou(st, v, ctx) {
        const A = ctx.advice;
        const page = st.section('Made for your move', { need: 380, accent: C.amberDark, icon: 'star' });
        if (A.worry) {
            if (v.worry) st.para('You told us: "' + v.worry + '"', { size: 9.6, color: C.greyDark, gap: 8 });
            if (A.worry.headline) st.para(A.worry.headline, { size: 12.5, weight: 'bold', color: C.ink, gap: 12 });
            st.card({ title: 'Your biggest worry', tag: v.worry ? 'YOU ASKED' : 'MOST COMMON', tagColor: C.amberDark, color: C.amber, items: A.worry.steps });
        }
        const prev = st.accent;
        A.forYou.forEach((f, i) => {
            const col = [C.sky, C.violet, C.teal, C.coral][i % 4];
            st.accent = col;
            st.font(10.2, 'normal');
            const h = 34 + f.tips.reduce((a, t) => a + st.doc.splitTextToSize(clean(t), st.cw - 16).length * 14.6 + 6, 0);
            if (h < 320) st.ensure(h + 14);
            st.h2(f.title, null, col);
            f.tips.forEach(t => st.bullet(t));
        });
        st.accent = prev;
        return page;
    }

    function drawScripts(st, ctx) {
        const { doc, M } = st;
        const A = ctx.advice;
        const page = st.section('Scripts and red flags', { need: 380, accent: C.sky, icon: 'chat' });
        if (A.scripts.length) st.para('Copy these, fill in the [brackets] and send. Short, polite and specific gets answers.', { gap: 14 });
        A.scripts.forEach(sc => {
            st.font(10, 'normal');
            const lines = doc.splitTextToSize(clean(sc.message), st.cw - 40);
            const h = 54 + lines.length * 14.6 + 6;
            st.ensure(h + 14);
            const y0 = st.y;
            st.color(tint(C.sky, 0.93), 'fill'); doc.roundedRect(M, y0, st.cw, h, 8, 8, 'F');
            st.color(C.sky, 'fill'); doc.roundedRect(M, y0, 12, h, 6, 6, 'F');
            st.color(tint(C.sky, 0.93), 'fill'); doc.rect(M + 6, y0, 6, h, 'F');
            st.font(12, 'bold'); st.color(shade(C.sky, 0.4)); doc.text(clean(sc.title), M + 24, y0 + 23);
            if (sc.to) st.pill('TO: ' + sc.to.toUpperCase(), M + st.cw - 14, y0 + 11, C.sky);
            st.font(10, 'normal'); st.color(C.ink); lines.forEach((l, k) => doc.text(l, M + 24, y0 + 46 + k * 14.6));
            st.y = y0 + h + 14;
        });
        if (A.redFlags.length) {
            const prev = st.accent;
            st.accent = C.coral;
            st.h2('Red flags: slow down if you see these', null, C.coral);
            A.redFlags.forEach(t => st.bullet(t));
            st.accent = prev;
        }
        return page;
    }

    function drawTimeline(st, v, ctx, phases) {
        const { doc, M } = st;
        const page = st.section('Your timeline', { newPage: !st.personal, need: 380, accent: C.sky, icon: 'calendar' });
        // Progress strip: one segment per phase, a marker on the current one.
        const gap = 4, segW = (st.cw - gap * (phases.length - 1)) / phases.length;
        const sy = st.y + 8;
        phases.forEach((ph, i) => {
            const x = M + i * (segW + gap), col = PHASE_COLORS[ph.key] || C.teal;
            st.color(ph.status === 'passed' ? tint(col, 0.55) : col, 'fill'); doc.roundedRect(x, sy, segW, 9, 4.5, 4.5, 'F');
            st.font(7, 'bold'); st.color(shade(col, 0.15)); doc.text(PHASE_SHORT[ph.key] || ph.title.toUpperCase(), x, sy + 22);
            st.font(7.5, 'normal'); st.color(C.greyDark); doc.text(clean(fmtShort(ph.start)), x, sy + 33);
            if (ph.status === 'now') {
                st.color(C.ink, 'fill'); st.poly([[x + segW / 2 - 5, sy - 9], [x + segW / 2 + 5, sy - 9], [x + segW / 2, sy - 2]], 'F');
                st.font(6.8, 'bold'); st.color(C.ink); doc.text('YOU ARE HERE', x + segW / 2, sy - 12, { align: 'center' });
            }
        });
        st.y = sy + 56;
        st.para('Every date counts back from your move on ' + fmtLong(v.move) + '. Each card is one stretch of time; tick things off as you go.', { gap: 12 });
        phases.forEach(ph => {
            const col = PHASE_COLORS[ph.key] || C.teal;
            const when = ph.key === 'day' ? fmtShort(ph.start) : fmtShort(ph.start) + ' – ' + fmtShort(ph.end);
            const moved = daysBetween(today(), v.move) < 0;
            const tag = ph.status === 'passed' ? (ph.key === 'd30' || moved ? 'DONE?' : 'CATCH UP NOW') : ph.status === 'now' ? 'YOU ARE HERE' : 'BY ' + fmtShort(ph.end).toUpperCase();
            st.card({ title: ph.title, when, tag, tagColor: ph.status === 'passed' ? C.warn : ph.status === 'now' ? C.amberDark : col, color: col, items: ph.tasks });
        });
        return page;
    }

    function drawCosts(st, v, ctx, budget) {
        const { doc, M } = st;
        const page = st.section('What this actually costs', { accent: C.green, icon: 'money', need: 420 });
        st.para('What you need liquid before your first paycheck, for a ' + HOUSING[v.housing].label + ' in ' + ctx.destName + '. Each bar runs from the low to the high estimate. Estimates, not quotes.', { gap: 16 });
        const max = Math.max.apply(null, budget.rows.map(r => r[1][1]));
        const labelW = 168, rangeW = 98;
        const bx0 = M + labelW, bx1 = M + st.cw - rangeW;
        budget.rows.forEach((r, i) => {
            st.font(7.8, 'normal');
            const note = doc.splitTextToSize(clean(r[2]), labelW - 14);
            const hgt = Math.max(36, 20 + note.length * 10);
            st.ensure(hgt);
            const y = st.y;
            if (i % 2 === 0) { st.color(tint(C.green, 0.95), 'fill'); doc.roundedRect(M - 8, y - 14, st.cw + 16, hgt, 5, 5, 'F'); }
            st.font(9.8, 'bold'); st.color(C.ink); doc.text(clean(r[0]), M, y);
            st.font(7.8, 'normal'); st.color(C.greyDark); note.forEach((l, k) => doc.text(l, M, y + 12 + k * 10));
            st.color(C.track, 'fill'); doc.roundedRect(bx0, y - 7, bx1 - bx0, 9, 4.5, 4.5, 'F');
            const span = bx1 - bx0, xa = bx0 + (r[1][0] / max) * span, wb = Math.max(9, ((r[1][1] - r[1][0]) / max) * span);
            st.color(C.green, 'fill'); doc.roundedRect(Math.min(xa, bx1 - wb), y - 7, wb, 9, 4.5, 4.5, 'F');
            st.font(9.8, 'bold'); st.color(shade(C.green, 0.35)); doc.text(clean(T.range(r[1])), M + st.cw, y, { align: 'right' });
            st.y += hgt;
        });
        st.y += 8;
        st.ensure(78);
        const y0 = st.y;
        st.color(C.navy, 'fill'); doc.roundedRect(M, y0, st.cw, 72, 9, 9, 'F');
        st.color(C.amber, 'fill'); doc.roundedRect(M, y0, 8, 72, 4, 4, 'F'); st.color(C.navy, 'fill'); doc.rect(M + 4, y0, 6, 72, 'F');
        st.font(8, 'bold'); st.color(C.amber); doc.text('CASH NEEDED UP FRONT', M + 24, y0 + 26);
        st.font(23, 'bold'); st.color(C.white); doc.text(clean(T.range(budget.total)), M + 24, y0 + 52);
        st.font(8.8, 'normal'); st.color([190, 204, 220]);
        doc.splitTextToSize('Before your first paycheck. The low end assumes a self-move and secondhand furniture.', 200).forEach((l, k) => doc.text(l, M + st.cw - 220, y0 + 32 + k * 12.5));
        st.y = y0 + 72 + 22;
        const A = ctx.advice;
        if (A && A.monthly.length) {
            st.h2('Your monthly budget after the move', null, C.green);
            const tot = A.monthly.reduce((a, m) => [a[0] + m.range[0], a[1] + m.range[1]], [0, 0]);
            st.table([{ label: 'Each month', w: 0.34 }, { label: 'Estimate', w: 0.24 }, { label: 'Notes', w: 0.42 }],
                A.monthly.map(m => [{ t: m.item, bold: true }, T.range(m.range), m.note]).concat([[{ t: 'Total' }, T.range(tot), { t: 'Compare this with your take-home pay', bold: false }]]),
                { boldLast: true, accent: C.green, after: 8 });
        }
        return page;
    }

    function drawPacking(st, v) {
        const { doc, M } = st;
        const page = st.section('Packing checklist', { need: 260, accent: C.violet, icon: 'box' });
        st.para('Sized for a ' + HOUSING[v.housing].label + ' move. Tick each one off as it goes in a box.', { gap: 16 });
        const items = packing(v.housing);
        const colW = (st.cw - 12) / 2;
        for (let i = 0; i < items.length; i += 2) {
            const pair = items.slice(i, i + 2);
            const hs = pair.map(t => st.checkLines(t, colW - 22).length * CHECK_LH + 16);
            const hgt = Math.max.apply(null, hs);
            st.ensure(hgt + 8);
            pair.forEach((t, k) => {
                const x = M + k * (colW + 12);
                st.color(tint(C.violet, 0.92), 'fill'); doc.roundedRect(x, st.y, colW, hgt, 6, 6, 'F');
                st.checkAt(x + 11, st.y + 17, t, colW - 22, C.violet);
            });
            st.y += hgt + 8;
        }
        st.y += 10;
        return page;
    }

    function drawTracker(st) {
        const page = st.section('Utility and address tracker', { need: 560, accent: C.amberDark, icon: 'bolt' });
        st.para('Stop the old, start the new, write down the confirmation number. Most of these take five minutes online.');
        st.table([{ label: 'What', w: 0.32 }, { label: 'Stop (old)', w: 0.16 }, { label: 'Start (new)', w: 0.16 }, { label: 'Done', w: 0.11 }, { label: 'Confirmation #', w: 0.25 }],
            TRACKER.map(item => [{ t: item, bold: true }, '', '', { check: true }, '']), { minRow: 30 });
        return page;
    }

    function drawCity(st, v, ctx) {
        const page = st.section('Moving to ' + ctx.destName, { newPage: true, accent: C.coral, icon: 'city' });
        const c = ctx.city;
        if (c) {
            if (c.tagline) st.para(c.tagline);
            const col = c.costOfLiving || {};
            const rent = c.rent || {};
            const rows = [];
            if (col.vsUS != null) rows.push([{ t: 'Cost of living', bold: true }, T.vsUSLabel(col.vsUS) || '', col.summary || '']);
            if (rent[v.housing]) rows.push([{ t: 'Rent, ' + HOUSING[v.housing].label, bold: true }, T.range(rent[v.housing]) + '/mo', (c.rentNotes && c.rentNotes[v.housing]) || (c.census ? T.CENSUS_NOTE : '') || 'Typical range for the main neighborhoods']);
            if (c.census) rows.push([{ t: 'Compared with the US', bold: true }, '', 'Rents here run ' + T.rentVsUS(c.census.vsUS) + ' (all apartment and house sizes).']);
            if (col.utilities) rows.push([{ t: 'Utilities', bold: true }, T.range(col.utilities) + '/mo', 'Electric, gas, water and internet for one household']);
            if (col.transitPass) rows.push([{ t: 'Transit', bold: true }, '', col.transitPass]);
            if (rows.length) st.table([{ label: 'At a glance', w: 0.25 }, { label: 'Estimate', w: 0.26 }, { label: 'Notes', w: 0.49 }], rows, { after: 8 });
            const cats = (ctx.data && ctx.data.categories) || {};
            Object.keys(c.nuances || {}).forEach(k => {
                const items = c.nuances[k];
                if (!items || !items.length) return;
                st.h2(cats[k] || (k.charAt(0).toUpperCase() + k.slice(1)));
                items.forEach(t => st.bullet(t));
            });
        } else if (ctx.advice && (ctx.advice.gotchas.length || ctx.advice.firstWeek.length)) {
            st.para('Local notes for ' + ctx.destName + ', written for your move. Check anything that affects money or a deadline with the official source.', { gap: 6 });
        } else {
            st.para('We don\'t have a local guide for ' + ctx.destName + ' yet, so here is what to look up before you sign anything there.', { gap: 14 });
            st.card({ title: 'Ask or look up', tag: 'BEFORE YOU SIGN', tagColor: C.coral, color: C.coral, items: [
                'Does the city or county have its own income or wage tax?', 'Do you need a residential parking permit, and does it require local car registration?',
                'What does a typical deposit and move-in fee look like, and is there a city cap?', 'When do most leases turn over (college towns often reset in August or September)?',
                'What weather should the unit handle: AC, heating costs, snow removal, storm prep?', 'How do people really commute, and what does a monthly transit pass cost?'] });
        }

        const A = ctx.advice;
        if (A && A.gotchas.length) { st.h2('What newcomers get wrong'); A.gotchas.forEach(t => st.bullet(t)); }
        if (A && A.firstWeek.length) { st.y += 6; st.card({ title: 'Your first week', tag: 'WEEK ONE', tagColor: C.coral, color: C.coral, items: A.firstWeek }); }
        const R = ctx.rules;
        if (R) {
            st.h2(R.name + ' renter rules');
            const rows = [[{ t: 'Deposit cap', bold: true }, R.cap], [{ t: 'Getting it back', bold: true }, R.return]];
            if (R.recent) rows.push([{ t: 'Recent change', bold: true }, R.recent]);
            const src = R.sources && R.sources[0];
            rows.push([{ t: 'Source', bold: true }, src ? { t: (R.citation || R.name + ' law') + ' (checked ' + R.verified + ')', link: src } : (R.citation || R.name + ' law') + ' (checked ' + R.verified + ')']);
            st.table([{ label: 'Rule', w: 0.26 }, { label: 'What it means for you', w: 0.74 }], rows, { after: 8 });
        }
        if (c && c.sources && c.sources.length) {
            st.h2('Official sites');
            st.table([{ label: 'Source', w: 0.4 }, { label: 'Link', w: 0.6 }], c.sources.map(s => [{ t: s.label, bold: true }, { t: s.url.replace(/^https?:\/\//, '').replace(/\/$/, ''), link: s.url }]), { after: 8 });
        }
        return page;
    }

    function drawTools(st) {
        const { doc, M } = st;
        const page = st.section('Recommended tools', { need: 250, accent: C.teal, icon: 'star' });
        st.para('Optional. If we ever add a paid or referral link here, it will be labeled right next to it, and nothing else in this plan changes because of it.', { gap: 16 });
        const n = RECOMMENDED_TOOLS.length, gap = 12, w = (st.cw - gap * (n - 1)) / n, h = 112;
        st.ensure(h + 10);
        const icons = ['box', 'pin', 'city'];
        RECOMMENDED_TOOLS.forEach((t, i) => {
            const x = M + i * (w + gap), y = st.y;
            st.color(tint(C.teal, 0.93), 'fill'); doc.roundedRect(x, y, w, h, 8, 8, 'F');
            st.color(C.teal, 'fill'); doc.circle(x + 24, y + 26, 13, 'F'); st.icon(icons[i % icons.length], x + 24, y + 26, 13, C.white);
            st.font(10.5, 'bold'); st.color(C.ink); doc.text(clean(t.category), x + 44, y + 30);
            if (t.name && t.url) {
                st.font(9.5, 'bold'); st.color(C.teal); doc.textWithLink(clean(t.name + (t.affiliate ? ' (referral link)' : '')), x + 14, y + 58, { url: t.url });
            } else { st.font(9, 'italic'); st.color(C.grey); doc.text('Slot reserved', x + 14, y + 58); }
            st.font(8.6, 'normal'); st.color(C.text);
            doc.splitTextToSize(clean(t.note || ''), w - 28).slice(0, 3).forEach((l, k) => doc.text(l, x + 14, y + 76 + k * 12));
        });
        st.y += h + 24;
        return page;
    }

    function drawClosing(st, cityPair) {
        const page = st.section('Anything we got wrong?', { need: st.personal ? 360 : 200, accent: C.navy2, icon: 'chat' });
        const { doc, M } = st;
        if (st.personal) st.para('This plan was put together on ' + fmtLong(today()) + ' from your answers. The neighborhoods, local tips and scripts were written with AI, so treat rents, drive times and local details as a starting point: check anything that affects money, a deadline or your safety before you rely on it. Legal figures come only from our verified rules table.', { gap: 10 });
        st.para((st.personal ? 'The checklists, costs and rules were' : 'This plan was') + ' built in your browser on ' + fmtLong(today()) + ' from ' + (st.personal ? 'your' : 'four') + ' answers. If something looks off (a rule that changed, a cost that seems wrong for your city, a step that doesn\'t apply), change your answers and make a fresh one, or tell us through the contact link on the site.', { gap: 16 });
        st.ensure(80);
        const y0 = st.y;
        st.color(tint(C.amber, 0.86), 'fill'); doc.roundedRect(M, y0, st.cw, 70, 9, 9, 'F');
        st.anchor(M + 30, y0 + 18, 34, C.amberDark, 2.4);
        st.font(12.5, 'bold'); st.color(C.ink); doc.text('Make a fresh plan any time', M + 62, y0 + 31);
        st.font(10, 'bold'); st.color(C.amberDark);
        doc.textWithLink('anchordown.org', M + 62, y0 + 49, { url: 'https://anchordown.org/' });
        st.color(C.amberDark, 'draw'); doc.setLineWidth(0.7); doc.line(M + 62, y0 + 51, M + 62 + doc.getTextWidth('anchordown.org'), y0 + 51);
        st.y = y0 + 70 + 22;
        st.font(8.5, 'normal'); st.color(C.grey);
        doc.text(clean(cityPair + '  ·  generated ' + iso(today()) + '  ·  anchordown.org'), M, st.y);
        st.y += 12;
        return page;
    }

    function drawChrome(st, ctx) {
        const { doc, W, H, M } = st;
        const n = doc.getNumberOfPages();
        for (let i = 2; i <= n; i += 1) {
            doc.setPage(i);
            st.color(C.navy, 'fill'); doc.rect(0, 0, W, 5, 'F');
            st.anchor(M + 6, 24, 14, C.teal, 1.3);
            st.font(9, 'bold'); st.color(C.navy); doc.text('Anchor Down', M + 19, 35);
            st.font(9, 'normal'); st.color(C.grey); doc.text(clean(ctx.destName + '  ·  ' + (ctx.advice ? 'Personal relocation plan' : 'Free relocation plan')), W - M, 35, { align: 'right' });
            st.color(C.line, 'draw'); doc.setLineWidth(0.6); doc.line(M, H - 48, W - M, H - 48);
            st.font(8, 'normal'); st.color(C.grey);
            doc.text('Anchor Down  ·  anchordown.org  ·  Estimates, not legal or financial advice', M, H - 31);
            const label = String(i - 1);
            st.font(8, 'bold'); const lw = Math.max(20, doc.getTextWidth(label) + 12);
            st.color(C.navy, 'fill'); doc.roundedRect(W - M - lw, H - 42, lw, 16, 8, 8, 'F');
            st.color(C.white); doc.text(label, W - M - lw / 2, H - 31, { align: 'center' });
        }
    }

    function slug(s) { return String(s || '').toLowerCase().split(',')[0].replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'city'; }

    async function generate(v, advice) {
        await T.loadScript(T.LIBS.jspdf);
        const jsPDF = window.jspdf && window.jspdf.jsPDF;
        if (!jsPDF) throw new Error('PDF engine unavailable');
        let data = null;
        try { data = await T.loadCities(); } catch (e) { data = null; }
        const city = data ? (v.destinationId ? data.byId[v.destinationId] : T.findCity(data, v.destinationText)) : null;
        const state = stateFrom(v.destinationText, city);
        const ctx = {
            data, city, state,
            rules: T.stateRules(state),
            destName: city ? city.name : String(v.destinationText).split(',')[0].trim(),
            destLabel: city ? city.name + ', ' + city.state : v.destinationText,
            advice: advice || null
        };
        const phases = buildPhases(v, ctx);
        if (ctx.advice) phases.forEach(ph => { const x = ctx.advice.extraTasks[ph.key]; if (x && x.length) ph.tasks = x.concat(ph.tasks); });
        const budget = budgetRows(v, ctx);
        const cityPair = clean(v.originLabel) + ' > ' + clean(ctx.destLabel);

        const st = makeDoc(jsPDF);
        st.personal = Boolean(ctx.advice);
        st.doc.setProperties({ title: 'Relocation plan: ' + clean(v.originLabel) + ' to ' + clean(ctx.destLabel), subject: ctx.advice ? 'Personal relocation plan' : 'Free relocation plan', author: 'Anchor Down (anchordown.org)', creator: 'anchordown.org' });
        drawCover(st, v, ctx, budget);
        st.newPage(); // contents, filled in once page numbers are known
        st.y = st.top + 1; // mark the reserved page as used
        drawGlance(st, v, ctx, budget, phases);
        if (ctx.advice && ctx.advice.neighborhoods.length) drawNeighborhoods(st, v, ctx);
        if (ctx.advice && (ctx.advice.worry || ctx.advice.forYou.length)) drawForYou(st, v, ctx);
        drawTimeline(st, v, ctx, phases);
        drawCosts(st, v, ctx, budget);
        drawPacking(st, v);
        drawTracker(st);
        drawCity(st, v, ctx);
        if (ctx.advice && (ctx.advice.scripts.length || ctx.advice.redFlags.length)) drawScripts(st, ctx);
        if (RECOMMENDED_TOOLS.some(t => t.url)) drawTools(st);
        drawClosing(st, cityPair);
        drawContents(st, st.sections);
        drawChrome(st, ctx);

        const name = 'anchor-down-' + (ctx.advice ? 'personal-plan-' : 'relocation-') + slug(v.originLabel) + '-to-' + slug(ctx.destName) + '-' + iso(v.move) + '.pdf';
        st.doc.save(name);
        try { window.trackPdfDownload(cityPair, v.housing); } catch (e) { /* never block */ }
        return { name, pages: st.doc.getNumberOfPages(), cityPair };
    }

    /* ================= FORM =================
       The free checklist PDF always works. With window.ANCHOR_API base and
       payLink set, a visitor can also choose the paid personal plan: the form
       asks a few more (optional) questions, Stripe's own page takes the
       payment, and the plan service writes advice for their move. */
    const $ = s => document.querySelector(s);
    const API = Object.assign({ base: '', payLink: '', price: '$9' }, window.ANCHOR_API || {});
    API.base = String(API.base || '').replace(/\/+$/, '');
    const PERSONAL = Boolean(API.base && API.payLink);
    const BUY_KEY = 'anchordown.purchase';
    const DRAFT_KEY = 'anchordown.planDraft';
    const DRAFT_MAX_MS = 14 * 86400000;
    let busy = false;
    let storageAnswer = '';
    let choice = 'free';
    let purchase = null; // { id, left, expires }

    const store = {
        get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
        del(k) { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } }
    };

    function showErr(id, on, text) {
        const el = document.getElementById('error-' + id);
        if (el) { el.classList.toggle('show', on); if (text) el.textContent = text; }
        const input = id === 'pdfDest' ? ($('#pdfDestSelect').value === '__other' ? $('#pdfDestOther') : $('#pdfDestSelect')) : document.getElementById(id);
        if (input) input.setAttribute('aria-invalid', on ? 'true' : 'false');
    }
    const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };

    function readForm() {
        const origin = $('#pdfOrigin').value.trim();
        const sel = $('#pdfDestSelect');
        const other = $('#pdfDestOther').value.trim();
        const isOther = sel.value === '__other';
        const destinationId = !isOther && sel.value ? sel.value : null;
        const destinationText = isOther ? other : (sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '');
        const move = parseDate($('#pdfDate').value);
        const housing = (document.querySelector('input[name="housing"]:checked') || {}).value || 'studio';
        return {
            originLabel: origin, destinationId, destinationText: destinationId ? destinationText : other, move, housing,
            name: val('pdfName'), work: val('pdfWork'), workStyle: val('pdfWorkStyle'), budget: val('pdfBudget'),
            commute: val('pdfCommute'), commuteTime: val('pdfCommuteTime'), household: val('pdfHousehold'), pets: val('pdfPets'),
            priorities: Array.from(document.querySelectorAll('input[name="pdfPriority"]:checked')).map(b => b.value),
            storage: storageAnswer, worry: val('pdfWorry')
        };
    }

    function validate(v, personal) {
        const errs = [];
        showErr('pdfOrigin', !v.originLabel); if (!v.originLabel) errs.push('pdfOrigin');
        let destOk = Boolean(v.destinationId || v.destinationText);
        let destMsg = 'Pick or type the city you\'re moving to';
        // The plan service needs the state to apply the right deposit rules.
        if (destOk && personal && !v.destinationId && !/,\s*[A-Za-z]{2,}\s*$/.test(v.destinationText)) {
            destOk = false; destMsg = 'Add the state, e.g. Raleigh, NC';
        }
        showErr('pdfDest', !destOk, destMsg); if (!destOk) errs.push('pdfDest');
        const t = today();
        const dateOk = v.move && v.move >= addDays(t, -60) && v.move <= addDays(t, 730);
        const de = $('#error-pdfDate');
        if (de && !dateOk) de.textContent = v.move ? 'Pick a date within the next two years' : 'Choose your move date';
        showErr('pdfDate', !dateOk); if (!dateOk) errs.push('pdfDate');
        return errs;
    }

    function focusFirst(errs) {
        const first = errs[0] === 'pdfDest' ? ($('#pdfDestSelect').value === '__other' ? $('#pdfDestOther') : $('#pdfDestSelect')) : document.getElementById(errs[0]);
        if (first) first.focus();
        setStatus('Please fix the highlighted field' + (errs.length > 1 ? 's' : '') + '.', true);
    }

    function setStatus(msg, isErr) {
        const s = $('#pdfStatus');
        if (!s) return;
        s.textContent = msg;
        s.classList.toggle('is-error', Boolean(isErr));
    }

    function updateWeeks() {
        const el = $('[data-pdf-weeks]');
        const d = parseDate($('#pdfDate').value);
        if (!el) return;
        if (!d) { el.textContent = ''; return; }
        const days = daysBetween(today(), d);
        el.textContent = days >= 0 ? countdownText(days) + (days < 56 && days >= 0 ? ' · your plan will flag what to catch up on' : '') : countdownText(days) + ' · your plan will focus on your first 30 days';
    }

    function setBusy(on, text) {
        busy = on;
        const btn = $('#pdfSubmit');
        const label = btn && btn.querySelector('[data-submit-label]');
        if (!btn) return;
        btn.disabled = on;
        if (on) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy');
        if (label) label.textContent = text || submitLabel();
        document.querySelectorAll('input[name="pdfPlan"]').forEach(r => { r.disabled = on; });
    }

    const canMake = () => Boolean(purchase && purchase.left > 0);
    function submitLabel() {
        if (choice !== 'personal') return 'Download my free PDF';
        return canMake() ? 'Make my personal plan' : 'Get my personal plan · ' + API.price;
    }

    /* Which plan the form is set to: 'free' or 'personal'. */
    function choose(plan) {
        choice = PERSONAL && plan === 'personal' ? 'personal' : 'free';
        document.documentElement.classList.toggle('plan-personal', choice === 'personal');
        const r = document.querySelector('input[name="pdfPlan"][value="' + choice + '"]');
        if (r) r.checked = true;
        const up = $('#pdfUpsell'); if (up) up.hidden = true;
        if (!busy) setBusy(false);
    }

    function showPurchase() {
        const box = $('#pdfPurchase');
        if (!box) return;
        box.hidden = !purchase;
        if (!purchase) return;
        const n = purchase.left;
        const d = parseDate(purchase.expires);
        box.querySelector('[data-purchase-text]').textContent = n > 0
            ? 'Paid. You can make ' + n + ' more version' + (n === 1 ? '' : 's') + ' of your plan' + (d ? ' until ' + d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : '') + '. Change your answers any time.'
            : 'You\'ve made every version included with this purchase.';
        const link = box.querySelector('[data-purchase-copy]');
        if (link) link.hidden = n < 1;
    }

    /* ---------- instant in-browser PDF ---------- */
    async function quickFlow(v) {
        setBusy(true, 'Building your PDF…');
        setStatus('Building your PDF…');
        try {
            const res = await generate(v);
            setStatus('Downloaded ' + res.name + ' (' + res.pages + ' pages). Check your downloads folder.');
            const up = $('#pdfUpsell'); if (up) up.hidden = !PERSONAL;
        } catch (err) {
            setStatus('We couldn\'t build the PDF. Check your connection and try again.', true);
            console.warn('[Anchor Down] PDF generation failed:', err);
        } finally {
            setBusy(false);
        }
    }

    /* ---------- checkout ----------
       Stripe hosts the payment page. The answers wait in this browser, and
       Stripe sends the customer back to /?paid=<checkout session id>. */
    function source() {
        const q = new URLSearchParams(location.search).get('from');
        const s = String(q || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
        try { if (s) sessionStorage.setItem('anchordown.from', s); return s || sessionStorage.getItem('anchordown.from') || ''; } catch (e) { return s; }
    }
    function goToCheckout(v) {
        store.set(DRAFT_KEY, { at: Date.now(), v: Object.assign({}, v, { move: iso(v.move) }) });
        const url = new URL(API.payLink);
        const from = source();
        if (from) url.searchParams.set('client_reference_id', from);
        setBusy(true, 'Opening secure checkout…');
        location.assign(url.toString());
    }
    function takeDraft() {
        const d = store.get(DRAFT_KEY);
        if (!d || !d.v || !(Date.now() - d.at < DRAFT_MAX_MS)) { store.del(DRAFT_KEY); return null; }
        const move = parseDate(d.v.move);
        return move ? Object.assign({}, d.v, { move }) : null;
    }

    /* Puts saved answers back in the form. */
    function fillForm(v) {
        const set = (id, value) => { const el = document.getElementById(id); if (el) el.value = value || ''; };
        set('pdfOrigin', v.originLabel);
        const sel = $('#pdfDestSelect');
        const known = v.destinationId && sel.querySelector('option[value="' + v.destinationId + '"]');
        sel.value = known ? v.destinationId : '__other';
        $('#pdfDestOther').hidden = Boolean(known);
        set('pdfDestOther', known ? '' : v.destinationText);
        set('pdfDate', iso(v.move)); updateWeeks();
        const h = document.querySelector('input[name="housing"][value="' + v.housing + '"]'); if (h) h.checked = true;
        [['pdfName', v.name], ['pdfWork', v.work], ['pdfWorkStyle', v.workStyle], ['pdfBudget', v.budget], ['pdfCommute', v.commute],
            ['pdfCommuteTime', v.commuteTime], ['pdfHousehold', v.household], ['pdfPets', v.pets], ['pdfWorry', v.worry]].forEach(([id, value]) => set(id, value));
        document.querySelectorAll('input[name="pdfPriority"]').forEach(b => { b.checked = (v.priorities || []).includes(b.value); });
        storageAnswer = v.storage || '';
    }

    /* Jumps to the spot that shows what is happening. Runs again once the page
       has finished loading, because late images and fonts move things around. */
    function reveal(sel) {
        const go = () => { const el = $(sel); if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' }); };
        go();
        if (document.readyState !== 'complete') window.addEventListener('load', () => setTimeout(go, 50), { once: true });
    }

    /* Cloudflare's bot check covers /api too. If a visitor's pass runs out while
       the page is open, only reloading the page renews it. */
    const CHECK_AGAIN = 'Your browser security check timed out. Reload this page, then try again. Your purchase is safe.';
    const challenged = res => res.headers.get('cf-mitigated') === 'challenge';

    async function checkPurchase(id) {
        const res = await fetch(API.base + '/purchase', { method: 'POST', mode: 'cors', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: id }) });
        let d = {};
        try { d = await res.json(); } catch (e) { /* not JSON */ }
        if (res.ok) return { id, left: d.plansLeft, expires: d.expires };
        if (challenged(res)) d.message = CHECK_AGAIN;
        throw Object.assign(new Error(d.message || 'HTTP ' + res.status), { code: d.error, friendly: d.message });
    }

    /* Back from Stripe, or an earlier purchase opened again in this browser. */
    async function restorePurchase(citiesReady) {
        const params = new URLSearchParams(location.search);
        const returned = params.get('paid');
        const saved = store.get(BUY_KEY);
        const id = returned || (saved && saved.id);
        if (!id) return;
        if (returned) {
            // Save it before anything else, so a closed tab never loses a payment.
            store.set(BUY_KEY, { id: returned });
            choose('personal');
            setStatus('Checking your payment…');
        }
        await citiesReady;
        const draft = returned ? takeDraft() : null;
        if (draft) fillForm(draft);
        if (returned) reveal('#pdfStatus');
        for (let tries = 0; ; tries += 1) {
            try { purchase = await checkPurchase(id); break; } catch (err) {
                // A payment can take a few seconds to settle, and phones drop requests.
                if (returned && tries < 3 && (!err.code || err.code === 'unpaid' || err.code === 'payment_check')) { await new Promise(r => setTimeout(r, 2500)); continue; }
                const gone = err.code === 'no_purchase' || err.code === 'expired';
                // A bad link must not replace a good purchase already saved here.
                if (gone) { if (returned && saved && saved.id !== returned) store.set(BUY_KEY, saved); else store.del(BUY_KEY); }
                if (returned) setStatus((err.friendly || 'We couldn\'t check your payment.') + (gone ? ' If you paid, email' : ' Reload this page to try again, or email') + ' support@anchordown.org and we\'ll sort it out.', true);
                return;
            }
        }
        store.set(BUY_KEY, purchase);
        if (returned) { params.delete('paid'); const q = params.toString(); history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); }
        showPurchase();
        if (!busy) setBusy(false);
        if (!returned) return;
        if (!canMake()) { setStatus(''); return; }
        if (draft && !validate(draft, true).length) { personalFlow(draft); reveal('#pdfProgress'); }
        else setStatus('Payment received, thank you. Fill in the form and press "Make my personal plan".');
    }

    /* TikTok, Instagram and similar apps open links in a built-in browser that
       often can't save files. Say so before anyone fills in the form or pays. */
    function inAppName() {
        const ua = navigator.userAgent || '';
        const m = [[/musical_ly|BytedanceWebview|TikTok/i, 'TikTok'], [/Instagram/i, 'Instagram'], [/FBAN|FBAV/i, 'Facebook'], [/LinkedInApp/i, 'LinkedIn'], [/Snapchat/i, 'Snapchat']].find(x => x[0].test(ua));
        return m ? m[1] : '';
    }
    async function copyText(text, btn) {
        const old = btn.textContent;
        try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; } catch (e) { window.prompt('Copy this link:', text); return; }
        setTimeout(() => { btn.textContent = old; }, 2000);
    }

    /* ---------- personal plan from the plan writer (a Cloudflare Worker) ----------
       The Worker checks the payment and the answers, then streams Claude's advice back as JSON.
       The PDF is still built right here in the browser, with that advice added. */
    const PLAN_TIMEOUT_MS = 4 * 60 * 1000;
    const EXPECTED_CHARS = 9000;
    let lastPlan = null;

    function progress(step, note) {
        const box = $('#pdfProgress');
        if (!box) return;
        box.hidden = false;
        const order = ['sent', 'writing', 'building', 'ready'];
        const at = order.indexOf(step);
        box.querySelectorAll('[data-step]').forEach(li => {
            const i = order.indexOf(li.dataset.step);
            li.classList.toggle('is-done', i < at || (step === 'ready' && i === at));
            li.classList.toggle('is-active', i === at && step !== 'ready');
        });
        const live = box.querySelector('[data-step="writing"] small');
        if (live && note) live.textContent = note;
    }
    function hideProgress() { const box = $('#pdfProgress'); if (box) box.hidden = true; }

    function answersFrom(v, destCity) {
        return {
            origin: v.originLabel, destination: destCity, moveDate: iso(v.move), housing: v.housing,
            name: v.name, work: v.work, workStyle: v.workStyle, budget: v.budget, commute: v.commute,
            commuteTime: v.commuteTime, household: v.household, pets: v.pets, priorities: v.priorities,
            storage: v.storage, worry: v.worry
        };
    }

    /* Reads Claude's server-sent events and returns the text it wrote. */
    async function readAdvice(res, onChars) {
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = '', out = '', stop = null, failed = null;
        for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += value;
            let i;
            while ((i = buf.indexOf('\n\n')) >= 0) {
                const evt = buf.slice(0, i); buf = buf.slice(i + 2);
                const line = evt.split('\n').find(l => l.startsWith('data:'));
                if (!line) continue;
                let d; try { d = JSON.parse(line.slice(5)); } catch (e) { continue; }
                if (d.type === 'content_block_delta' && d.delta && d.delta.type === 'text_delta') { out += d.delta.text; onChars(out.length); }
                else if (d.type === 'message_delta' && d.delta) stop = d.delta.stop_reason || stop;
                else if (d.type === 'error') failed = (d.error && d.error.type) || 'error';
            }
        }
        if (failed) throw Object.assign(new Error('Claude stream error: ' + failed), { kind: failed === 'overloaded_error' ? 'busy' : 'failed' });
        if (stop && stop !== 'end_turn') throw Object.assign(new Error('Plan stopped early: ' + stop), { kind: 'failed' });
        return out;
    }

    async function personalFlow(v) {
        let data = null;
        try { data = await T.loadCities(); } catch (e) { data = null; }
        const city = data ? (v.destinationId ? data.byId[v.destinationId] : T.findCity(data, v.destinationText)) : null;
        const destCity = city ? city.name + ', ' + city.state : v.destinationText;
        const body = { answers: answersFrom(v, destCity), sessionId: purchase && purchase.id };

        setBusy(true, 'Sending your answers…');
        setStatus('');
        const again = $('#pdfDownload'); if (again) again.hidden = true;
        progress('sent', 'usually under a minute');
        T.loadScript(T.LIBS.jspdf).catch(() => {});
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), PLAN_TIMEOUT_MS);
        try {
            const res = await fetch(API.base + '/plan', {
                method: 'POST', mode: 'cors', credentials: 'same-origin', signal: ctrl.signal,
                headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
            });
            if (!res.ok || !/event-stream/.test(res.headers.get('Content-Type') || '')) {
                let d = {};
                try { d = await res.json(); } catch (e) { /* not JSON */ }
                if (challenged(res)) d.message = CHECK_AGAIN;
                if (d.error === 'used_up' && purchase) { purchase.left = 0; store.set(BUY_KEY, purchase); showPurchase(); }
                if (d.error === 'expired') { purchase = null; store.del(BUY_KEY); showPurchase(); }
                throw Object.assign(new Error(d.message || 'HTTP ' + res.status), { kind: d.message ? 'told' : 'failed', friendly: d.message });
            }
            const left = res.headers.get('X-Plans-Left');
            if (purchase && left !== null && left !== '') { purchase.left = Number(left); store.set(BUY_KEY, purchase); showPurchase(); }
            progress('writing', 'starting…');
            setBusy(true, 'Writing your plan…');
            setStatus('Writing your plan. Keep this tab open; it usually takes under a minute.');
            const raw = await readAdvice(res, n => progress('writing', Math.min(95, Math.round(n / EXPECTED_CHARS * 100)) + '% written'));
            let advice;
            try { advice = normalizeAdvice(JSON.parse(raw)); } catch (e) { throw Object.assign(new Error('Advice was not valid JSON'), { kind: 'failed' }); }
            if (!advice) throw Object.assign(new Error('Advice was empty'), { kind: 'failed' });
            progress('building', 'done');
            setBusy(true, 'Designing your PDF…');
            const out = await generate(v, advice);
            lastPlan = { v, advice };
            store.del(DRAFT_KEY);
            progress('ready');
            if (again) again.hidden = false;
            setStatus('Downloaded ' + out.name + ' (' + out.pages + ' pages). Check your downloads folder.');
        } catch (err) {
            hideProgress();
            const tail = ' Your purchase is saved in this browser. If it keeps happening, email support@anchordown.org and we\'ll fix it or refund you.';
            if (err.kind === 'told') setStatus(err.friendly, true);
            else if (err.name === 'AbortError') setStatus('Writing your plan took too long this time. Try again in a minute.' + tail, true);
            else if (err.kind === 'busy') setStatus('The plan writer is busy right now. Try again in a minute.' + tail, true);
            else if (err.kind === 'failed') setStatus('Your plan didn\'t come out right this time. Try again in a minute.' + tail, true);
            else setStatus('We couldn\'t reach the plan writer. Check your connection and try again.' + tail, true);
            console.warn('[Anchor Down] personal plan failed:', err);
        } finally {
            clearTimeout(timer);
            setBusy(false);
        }
    }

    function prefill(opts) {
        const o = opts || {};
        const sel = $('#pdfDestSelect');
        if (!sel) return;
        const apply = (data) => {
            let id = o.destinationId || null;
            if (!id && o.destination && data) { const c = T.findCity(data, o.destination); if (c) id = c.id; }
            if (id && sel.querySelector('option[value="' + id + '"]')) {
                sel.value = id; $('#pdfDestOther').hidden = true;
            } else if (o.destination) {
                sel.value = '__other'; const other = $('#pdfDestOther'); other.hidden = false; other.value = o.destination;
            }
            showErr('pdfDest', false);
            if (o.moveDate && parseDate(o.moveDate)) { $('#pdfDate').value = o.moveDate; updateWeeks(); }
            if (o.housing) { const r = document.querySelector('input[name="housing"][value="' + o.housing + '"]'); if (r) r.checked = true; }
            // Answers from the on-page survey carry over to the personal-plan fields.
            const setText = (id, value) => { const el = document.getElementById(id); if (el && value && !el.value) el.value = String(value).slice(0, Number(el.maxLength) > 0 ? el.maxLength : 240); };
            const setSelect = (id, value) => {
                const el = document.getElementById(id);
                if (!el || !value || value === 'Other' || value === 'Flexible') return;
                let op = Array.from(el.options).find(x => (x.value || x.textContent) === value);
                if (!op) { op = document.createElement('option'); op.textContent = value; el.appendChild(op); }
                el.value = op.value || op.textContent;
            };
            setText('pdfName', (o.name || '').split(' ')[0]);
            setText('pdfWork', o.work);
            setText('pdfWorry', o.worry);
            setSelect('pdfBudget', o.budget);
            setSelect('pdfCommute', o.commute === 'Rideshare' ? 'Driving' : o.commute);
            setSelect('pdfCommuteTime', o.commuteTime);
            const PRIORITY_MAP = { 'Low-cost commute': 'Low cost', Walkability: 'Walkable', Nightlife: 'Nightlife', Quiet: 'Quiet' };
            (Array.isArray(o.priorities) ? o.priorities : []).forEach(p => {
                const box = document.querySelector('input[name="pdfPriority"][value="' + (PRIORITY_MAP[p] || p) + '"]');
                if (box) box.checked = true;
            });
            if (o.storage) storageAnswer = String(o.storage).slice(0, 40);
            const card = $('#pdfForm');
            const section = document.getElementById('generator');
            if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
            if (card) { card.classList.remove('gen-flash'); void card.offsetWidth; card.classList.add('gen-flash'); }
            const next = !$('#pdfOrigin').value ? $('#pdfOrigin') : (!$('#pdfDate').value ? $('#pdfDate') : $('#pdfSubmit'));
            setTimeout(() => { if (next) next.focus({ preventScroll: true }); }, 450);
            const label = sel.value === '__other' ? o.destination : (sel.selectedOptions[0] || {}).textContent;
            setStatus(label ? 'Destination set to ' + label + '. Fill in the rest' + (choice === 'personal' ? ' to make your plan.' : ' and download.') : '');
        };
        T.loadCities().then(apply, () => apply(null));
    }

    function fillOptions(data) {
        const sel = $('#pdfDestSelect');
        if (!sel) return;
        const other = sel.querySelector('option[value="__other"]');
        const group = document.createElement('optgroup');
        group.label = data.cities.length + ' cities, A to Z';
        data.cities.slice().sort((a, b) => a.name.localeCompare(b.name) || a.state.localeCompare(b.state)).forEach(c => {
            const op = document.createElement('option');
            op.value = c.id; op.textContent = c.name + ', ' + c.state;
            group.appendChild(op);
        });
        // "Other city" stays on top, so nobody scrolls the whole list to find it.
        if (other) other.after(group); else sel.appendChild(group);
    }

    function fillDatalist() {
        const dl = document.getElementById('pdfCityList');
        const list = (window.AnchorDown && window.AnchorDown.cityList) || [];
        if (!dl || !list.length) return;
        dl.innerHTML = list.map(c => '<option value="' + c.replace(/"/g, '&quot;') + '"></option>').join('');
    }

    window.addEventListener('anchor:personal', () => choose('personal'));

    function init() {
        const form = $('#pdfForm');
        if (!form) return;
        if (PERSONAL) document.documentElement.classList.add('ad-personal');
        document.querySelectorAll('[data-price]').forEach(el => { el.textContent = API.price; });
        source();
        choose('free');
        const dateInput = $('#pdfDate');
        dateInput.min = iso(addDays(today(), -60));
        dateInput.max = iso(addDays(today(), 730));
        fillDatalist();
        const citiesReady = T.loadCities().then(fillOptions).catch(() => {
            // Without the city file the generator still works with "Other".
            const sel = $('#pdfDestSelect');
            sel.value = '__other'; $('#pdfDestOther').hidden = false;
        });

        $('#pdfDestSelect').addEventListener('change', e => {
            const other = $('#pdfDestOther');
            other.hidden = e.target.value !== '__other';
            if (!other.hidden) other.focus();
            showErr('pdfDest', false);
        });
        form.addEventListener('input', e => {
            if (e.target.id === 'pdfDate') { updateWeeks(); showErr('pdfDate', false); }
            if (e.target.id === 'pdfOrigin') showErr('pdfOrigin', false);
            if (e.target.id === 'pdfDestOther') showErr('pdfDest', false);
        });
        // Warm up whatever this mode needs as soon as someone starts filling the form.
        form.addEventListener('focusin', () => {
            T.loadScript(T.LIBS.jspdf).catch(() => {});
        }, { once: true });

        form.addEventListener('submit', e => {
            e.preventDefault();
            if (busy) return;
            const v = readForm();
            const paid = choice === 'personal';
            const errs = validate(v, paid);
            if (errs.length) { focusFirst(errs); return; }
            if (!paid) quickFlow(v); else if (canMake()) personalFlow(v); else goToCheckout(v);
        });
        form.addEventListener('change', e => { if (e.target.name === 'pdfPlan') { choose(e.target.value); setStatus(''); } });
        document.querySelectorAll('[data-choose-personal]').forEach(b => b.addEventListener('click', e => {
            e.preventDefault();
            choose('personal'); setStatus('');
            const el = $('#pdfPlanPick'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }));
        const app = inAppName();
        const note = $('#pdfInApp');
        if (app && note) { note.hidden = false; note.querySelector('[data-app]').textContent = app; }
        document.querySelectorAll('[data-copy-page]').forEach(b => b.addEventListener('click', () => copyText(location.origin + '/' + (source() ? '?from=' + source() : ''), b)));
        document.querySelectorAll('[data-purchase-copy]').forEach(b => b.addEventListener('click', () => purchase && copyText(location.origin + '/?paid=' + purchase.id, b)));
        // Coming back from checkout with the Back button restores the page mid-"Opening…".
        window.addEventListener('pageshow', e => { if (e.persisted) setBusy(false); });
        if (PERSONAL) restorePurchase(citiesReady);
        const again = $('#pdfDownload');
        if (again) again.addEventListener('click', e => {
            e.preventDefault();
            if (lastPlan && !busy) generate(lastPlan.v, lastPlan.advice).catch(err => console.warn('[Anchor Down] PDF rebuild failed:', err));
        });
    }

    window.AnchorPDF = { prefill, generate, readForm, normalizeAdvice, RECOMMENDED_TOOLS, personal: PERSONAL };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
