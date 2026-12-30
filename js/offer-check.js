/* Anchor Down: "Is the offer enough?" pay check.
   Compares two cities with the federal regional price figures and rent ranges
   already in data/cities.json. Runs in the browser; nothing is sent. */
(function () {
    'use strict';
    const T = window.AnchorTools;
    if (!T) return;
    const $ = s => document.querySelector(s);
    const START = { from: 'columbus-oh', to: 'boston' };
    let byId = {};

    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const near = (n, step) => Math.round(n / step) * step;
    const price = c => 100 + c.costOfLiving.vsUS;

    function readPay() {
        const n = Number($('#offerPay').value.replace(/[^0-9.]/g, ''));
        return n >= 10000 && n <= 2000000 ? n : 0;
    }

    function render() {
        const out = $('#offerResult');
        const from = byId[$('#offerFrom').value];
        const to = byId[$('#offerTo').value];
        const pay = readPay();
        if (!from || !to) { out.innerHTML = '<p class="offer-empty">Pick both cities to see what the offer is worth.</p>'; return; }
        if (!pay) { out.innerHTML = '<p class="offer-empty">Type the yearly pay before tax, like 65,000.</p>'; return; }
        const feels = near(pay * price(from) / price(to), 500);
        const gap = Math.round((price(to) / price(from) - 1) * 100);
        const rent = to.rent.studio;
        const share = rent.map(r => Math.round(r * 12 / pay * 100));
        const cap = near(pay / 40, 25);
        const same = from.id === to.id;
        const line = same ? 'Same city, same prices. The rent numbers below still apply.'
            : gap === 0 ? `Prices are about the same in both places.`
            : `Everyday prices in the ${esc(to.name)} area run about ${Math.abs(gap)}% ${gap > 0 ? 'higher' : 'lower'} than around ${esc(from.name)}.`;
        const verdict = cap >= rent[1] ? 'That covers the whole range.' : cap >= rent[0] ? 'That covers the cheaper end of the range.' : 'That is below the range, so plan on roommates or a guarantor.';
        out.innerHTML = `
            <p class="offer-big"><span>${T.money(pay)} in ${esc(to.name)} feels like</span><b>${T.money(feels)}</b><span>in ${esc(from.name)}</span></p>
            <p class="offer-line">${line}</p>
            <dl class="offer-facts">
                <div><dt>Studio or 1BR rent</dt><dd>${esc(T.range(rent))}<small>${share[0]}% to ${share[1]}% of your pay before tax</small></dd></div>
                <div><dt>Rent many landlords will approve</dt><dd>Up to ${T.money(cap)}<small>From the common "40 times the rent" rule. ${verdict}</small></dd></div>
                <div><dt>Cash to get the keys</dt><dd>${esc(T.range([rent[0] * 2, rent[1] * 2]))}<small>First month plus a one-month deposit, before movers</small></dd></div>
            </dl>
            <button type="button" class="btn-hero accent-gradient offer-cta" data-pdf-city="${esc(to.id)}">Plan my move to ${esc(to.name)}</button>`;
    }

    function init() {
        const box = $('#offer-check');
        if (!box) return;
        T.loadCities().then(d => {
            byId = d.byId;
            const groups = {};
            d.cities.forEach(c => { const R = T.stateRules(c.state); const n = R ? R.name : c.state; (groups[n] = groups[n] || []).push(c); });
            const options = Object.keys(groups).sort().map(n => `<optgroup label="${esc(n)}">${groups[n].slice().sort((a, b) => a.name.localeCompare(b.name))
                .map(c => `<option value="${esc(c.id)}">${esc(c.name)}, ${esc(c.state)}</option>`).join('')}</optgroup>`).join('');
            ['from', 'to'].forEach(k => {
                const el = $(k === 'from' ? '#offerFrom' : '#offerTo');
                el.innerHTML = options;
                if (byId[START[k]]) el.value = START[k];
                el.addEventListener('change', render);
            });
            const pay = $('#offerPay');
            pay.addEventListener('input', render);
            pay.addEventListener('blur', () => { const n = readPay(); if (n) pay.value = Math.round(n).toLocaleString('en-US'); });
            render();
        }).catch(() => { box.hidden = true; });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
