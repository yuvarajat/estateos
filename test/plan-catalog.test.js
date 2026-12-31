import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { CATALOG_URL, loadCatalog, planModel, renderCatalog, showUnavailable } from "../plan-catalog.js";

const trial = (days = 14) => ({ code: "pilot", name: "Pilot", pricing_model: "trial", trial_days: days, minimum_users: 2, limits: { properties: 25, users: 2 }, features: { properties: true, payroll: false } });
const paid = { code: "essential", name: "Essential", pricing_model: "per_user", minimum_users: 3, price_monthly: 1499, price_yearly: 17988, limits: { properties: 200, users: 3 }, features: { leads: true } };

test("trial duration, renamed plans and edited capacities follow the snapshot", () => {
    for (const days of [7, 14, 21, 45, "14"]) {
        const model = planModel({ ...trial(days), name: "Launch", limits: { properties: 80, users: 5 } });
        assert.equal(model.status, `${days}-day trial`);
        assert.equal(model.cta, `Start ${days}-day trial`);
        assert.match(model.description, new RegExp(`${days}-day`));
        assert.deepEqual(model.capacity.map((item) => item.text), ["80 properties", "5 team seats"]);
        assert.equal(model.name, "Launch");
        assert.doesNotMatch(JSON.stringify(model), /100 properties|30-day|one employee/);
    }
});

test("zero, unlimited and missing capacities stay distinct", () => {
    const model = planModel({ ...trial(), limits: { properties: 0, users: -1, customers: null, leads: "", appointments: "invalid" } });
    assert.deepEqual(model.capacity.map((item) => item.text), ["0 properties", "Unlimited team seats"]);
    for (const days of [null, undefined, "", -1, 0, 1.5, Infinity]) {
        assert.equal(planModel({ ...trial(), trial_days: days }).days, null);
        assert.doesNotMatch(planModel({ ...trial(), trial_days: days }).status, /\d+-day/);
    }
});

test("annual pricing, opted-in monthly billing and checkout overrides use saved values", () => {
    const model = planModel(paid);
    assert.equal(model.billing.length, 1);
    assert.equal(model.billing[0].cycle, "yearly");
    assert.equal(model.offers[0].price, "17988");
    const withCheckout = planModel({ ...paid, checkout: { annual_unit_amount: 24000, monthly_unit_amount: 2500, minimum_seats: 6, monthly_enabled: true } });
    assert.deepEqual(withCheckout.billing.map((item) => item.amount), [24000, 2500]);
    assert.equal(withCheckout.checkoutMinimum, 6);
    const byInvitation = planModel({ ...paid, checkout: { annual_unit_amount: 24000, monthly_unit_amount: 2500, minimum_seats: 3, monthly_enabled: false } });
    assert.equal(byInvitation.billing.length, 1);
    assert.equal(byInvitation.monthlyByInvitation, true);
    assert.equal(planModel({ ...paid, price_yearly: null }).primary, "Request pricing");
});

// Minimal DOM fixture: production renders text nodes, never HTML from API values.
class Element {
    constructor(tag) { this.tagName = tag; this.children = []; this.attributes = {}; this.dataset = {}; this._text = ""; }
    set textContent(value) { this._text = String(value); this.children = []; }
    get textContent() { return this._text + this.children.map((node) => node.textContent).join(" "); }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this._text = ""; this.children = children; }
    setAttribute(key, value) { this.attributes[key] = String(value); }
}
function documentFixture() {
    const deck = new Element("div"), picker = new Element("div"), faq = new Element("p"), schema = new Element("script"), status = new Element("p");
    schema.textContent = JSON.stringify({ "@type": "SoftwareApplication", name: "EstateOS" });
    const nodes = { "pricing-cards": deck, "software-schema": schema, "pricing-status": status };
    return { deck, picker, faq, schema, status, createElement: (tag) => new Element(tag), getElementById: (id) => nodes[id], querySelector: () => picker, querySelectorAll: () => [faq] };
}

test("cards, FAQ, selector and SEO offers are updated together without interpreting HTML", () => {
    const doc = documentFixture();
    const payload = { success: true, data: { plans: [{ ...trial(21), name: '<img src=x onerror="bad()">', limits: { properties: 45, users: 4 } }, paid] } };
    renderCatalog(doc, payload);
    assert.equal(doc.deck.children.length, 2);
    assert.equal(doc.picker.children.length, 2);
    assert.match(doc.deck.textContent, /21-day trial/);
    assert.match(doc.deck.textContent, /45 properties/);
    assert.match(doc.faq.textContent, /21-day/);
    assert.match(doc.faq.textContent, /4 team seats/);
    assert.equal(doc.deck.children[0].children[1].textContent, payload.data.plans[0].name);
    const schema = JSON.parse(doc.schema.textContent);
    assert.match(schema.offers[0].description, /21-day.*45 properties/);
    assert.equal(schema.offers[1].price, "17988");
    assert.equal(doc.deck.attributes["aria-busy"], "false");
    assert.throws(() => renderCatalog(doc, { success: false }), /Invalid catalogue/);
});

test("failure removes previously rendered numeric promises and stale SEO offers", () => {
    const doc = documentFixture();
    renderCatalog(doc, { success: true, data: { plans: [trial()] } });
    showUnavailable(doc);
    assert.doesNotMatch(doc.deck.textContent + doc.faq.textContent, /14-day|25 properties|2 team seats/);
    assert.equal(JSON.parse(doc.schema.textContent).offers, undefined);
    assert.match(doc.status.textContent, /unavailable/);
    assert.equal(doc.picker.children.length, 0);
});

test("public fetch sends no credentials and failures do not manufacture a catalogue", async () => {
    const doc = documentFixture();
    await loadCatalog(doc, async (url, options) => {
        assert.equal(url, CATALOG_URL);
        assert.equal(options.credentials, "omit");
        assert.equal(options.cache, "no-cache");
        return { ok: true, json: async () => ({ success: true, data: { plans: [trial()] } }) };
    });
    await assert.rejects(loadCatalog(doc, async () => ({ ok: false })), /unavailable/);
    assert.equal(doc.deck.children.length, 1);
});

test("static HTML has no numeric trial/capacity/price promises while scripts load", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    assert.doesNotMatch(html, /\d+-day trial|free for \d+ days|(?:Up to|up to) \d+ properties|Minimum \d+ users|1,499|1,799/);
    const schema = JSON.parse(html.match(/<script id="software-schema" type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(schema.offers, undefined);
    assert.match(html, /plan-catalog.js/);
    assert.match(html, /data-trial-summary/);
    assert.match(html, /<noscript>/);
});
