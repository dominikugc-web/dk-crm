// Angebote und Rechnungen bei FastBill. Der Zugang kommt aus dem geschützten Konto und bleibt hier im Arbeitsspeicher.
// Diese Datei legt nur an und liest. Abschließen und verschicken macht Dominik in FastBill.
const ADRESSE = 'https://my.fastbill.com/api/1.0/api.php';
const fehler = (code, text) => Object.assign(new Error(text), { code });
// Kleinunternehmer nach § 19 UStG. Fällt das weg, müssen Steuerfall und Steuersatz hier angepasst werden
const STEUERFALL = 'small_business_regulation', STEUERSATZ = 0;

export const ANGEBOT = { created: 'Erstellt', sent: 'Gesendet', negotiation: 'In Verhandlung', accepted: 'Angenommen', rejected: 'Abgelehnt', invoiced: 'Abgerechnet' };
export const RECHNUNG = { draft: 'Entwurf', unpaid: 'Offen', overdue: 'Überfällig', paid: 'Bezahlt', canceled: 'Storniert', issued: 'Erstellt' };

// Betreuung und Leads zählt das CRM schon selbst mit. Von einer bezahlten Rechnung kommt deshalb nur der Rest dazu
export function einmalig(r) {
  const summe = l => l.reduce((x, p) => x + Number(p.COMPLETE_NET), 0), alle = summe(r.ITEMS);
  const rest = summe(r.ITEMS.filter(p => !/^\s*(betreuung|leads?\b)/i.test(p.DESCRIPTION)));
  return alle ? Math.round(Number(r.SUB_TOTAL) * rest / alle * 100) / 100 : 0;
}
// "Hauptstr. 1, 56307 Dernbach" in die Felder von FastBill zerlegen
export function anschrift(adresse = '', ort = '') {
  const m = /^(.*?)[\s,]*\b(\d{5})\s+(.+)$/.exec(adresse.trim());
  return m ? { strasse: m[1], plz: m[2], ort: m[3] } : { strasse: adresse.trim(), plz: '', ort };
}

export class FastBill {
  #kopf;
  constructor({ email, schluessel }) { this.#kopf = 'Basic ' + btoa(`${email}:${schluessel}`); }

  async #ruf(SERVICE, rest = {}) {
    const liest = SERVICE.endsWith('.get');
    let r;
    try { r = await fetch(ADRESSE, { method: 'POST', cache: 'no-store', headers: { Authorization: this.#kopf, 'Content-Type': 'application/json' }, body: JSON.stringify({ SERVICE, ...rest }) }); }
    catch { throw fehler(0, liest ? 'FastBill ist gerade nicht erreichbar.' : 'FastBill hat nicht geantwortet. Sieh dort nach, ob der Eintrag schon da ist, bevor du es nochmal versuchst.'); }
    if (r.status === 401) throw fehler(401, 'FastBill lehnt den Zugang ab. Prüfe E-Mail und API-Schlüssel.');
    if (r.status === 429) throw fehler(429, 'FastBill lässt gerade keine weiteren Anfragen zu. Versuche es in einer Stunde wieder.');
    const j = await r.json().catch(() => ({})), e = j.RESPONSE?.ERRORS;
    if (e || !r.ok || !j.RESPONSE) throw fehler(r.status, `FastBill meldet einen Fehler: ${e ? [e].flat().join(' ') : r.status}`);
    return j.RESPONSE;
  }
  async #alle(SERVICE, liste) {
    const alles = [];
    for (let OFFSET = 0; OFFSET < 2000; OFFSET += 100) {
      const l = (await this.#ruf(SERVICE, { LIMIT: 100, OFFSET }))[liste] || [];
      alles.push(...l);
      if (l.length < 100) break;
    }
    return alles;
  }

  pruefe() { return this.#ruf('customer.get', { LIMIT: 1 }); }
  async belege() {
    const [angebote, rechnungen] = await Promise.all([this.#alle('estimate.get', 'ESTIMATES'), this.#alle('invoice.get', 'INVOICES')]);
    return { angebote, rechnungen };
  }
  leistungen() { return this.#alle('article.get', 'ARTICLES'); }

  // Gibt es die Firma schon, wird sie genommen statt doppelt angelegt
  async kunde({ firma, strasse, plz, ort, email }) {
    const da = (await this.#ruf('customer.get', { FILTER: { TERM: firma }, LIMIT: 100 })).CUSTOMERS.find(k => k.ORGANIZATION === firma && k.ZIPCODE === plz);
    return String((da || await this.#ruf('customer.create', { DATA: { CUSTOMER_TYPE: 'business', ORGANIZATION: firma, ADDRESS: strasse, ZIPCODE: plz, CITY: ort, COUNTRY_CODE: 'DE', EMAIL: email } })).CUSTOMER_ID);
  }
  async angebot(kunde, positionen, gueltigBis) {
    const r = await this.#ruf('estimate.create', { DATA: { CUSTOMER_ID: kunde, DUE_DATE: gueltigBis, ITEMS: positionen.map(p => ({ DESCRIPTION: p.text, QUANTITY: p.menge, UNIT: p.einheit, UNIT_PRICE: p.preis, VAT_PERCENT: STEUERSATZ })) } });
    // Beim Anlegen landet das Datum nur im PDF, im Angebot selbst erst mit diesem Schritt. Das Angebot steht dann schon, ein Fehler hier darf nicht zum zweiten führen
    await this.#ruf('estimate.update', { DATA: { ESTIMATE_ID: r.ESTIMATE_ID, DUE_DATE: gueltigBis } }).catch(() => {});
    return String(r.INVOICE_NUMBER);
  }
  // Legt einen Entwurf an. Er bekommt erst eine Rechnungsnummer, wenn Dominik ihn in FastBill abschließt
  async rechnung(a) {
    const rabatt = Number(a.DISCOUNT_PERCENT) ? { DISCOUNT_PERCENT: a.DISCOUNT_PERCENT } : Number(a.DISCOUNT_AMOUNT) ? { DISCOUNT_AMOUNT: a.DISCOUNT_AMOUNT } : {};
    await this.#ruf('invoice.create', { DATA: { CUSTOMER_ID: a.CUSTOMER_ID, VAT_CASE: STEUERFALL, IS_GROSS: a.IS_GROSS, ...rabatt,
      ITEMS: a.ITEMS.map(p => ({ DESCRIPTION: p.DESCRIPTION, QUANTITY: Number(p.QUANTITY), UNIT: p.UNIT, UNIT_PRICE: Number(p.UNIT_PRICE), VAT_PERCENT: STEUERSATZ })) } });
    await this.#ruf('estimate.update', { DATA: { ESTIMATE_ID: a.ESTIMATE_ID, STATE: 'invoiced' } });
  }
}
