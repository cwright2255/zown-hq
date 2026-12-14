// functions/src/instacartList.js
//
// What the createInstacartLink function (index.js) sends to Instacart and takes back: the app's grocery list made into the body of
// Instacart's "create shopping list page" request (Developer Platform, POST /idp/v1/products/products_link), and the link it answers
// with checked before it goes to the phone.
//
// The app sends lines as { name, quantity, unit }, the unit being one of the app's own (lib/groceryList.js: cup, tbsp, tsp, oz, lb, g,
// kg, ml, l, can, clove, slice, pinch). Instacart wants the unit spelled out, and tells a product apart by its name, so:
//   - a line is { name, line_item_measurements: [{ quantity, unit }] } when it has an amount, and just { name } when it has none
//   - a unit Instacart is not known to accept (clove, slice, pinch, or anything else) is left off, and with it the amount: "3 cloves
//     of garlic" must not become 3 heads of garlic, so Instacart's own default of one is used instead
// Instacart says an unsupported unit only stops the quantity from matching, so a wrong spelling here costs a quantity, never the order.
// The spellings are the ones in Instacart's own examples and its list of units of measurement; if that list changes, UNITS is the
// one place to change.
//
// Nothing the app sends can change where the request goes or what it asks for: the title, the kind of page and how long the link lasts
// are fixed here, and every line is cut down to a name and an amount.

export const INSTACART_TITLE = 'Zown grocery list';
/** Days the link stays good. Instacart allows up to 365. */
export const LINK_DAYS = 30;
/** The most lines sent in one page. Instacart does not say how many it takes. */
export const MOST_ITEMS = 100;
export const MOST_NAME = 100;
export const MOST_QUANTITY = 1000;

const UNITS = {
  cup: 'cup',
  tbsp: 'tablespoon',
  tsp: 'teaspoon',
  oz: 'ounce',
  lb: 'pound',
  g: 'gram',
  kg: 'kilogram',
  ml: 'milliliter',
  l: 'liter',
  can: 'can',
};

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;

/** An ingredient name to search by: whitespace made single, no control characters, at most MOST_NAME characters. Null when nothing is left. */
export function lineName(value) {
  if (typeof value !== 'string') return null;
  const text = value.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  return text.length > MOST_NAME ? text.slice(0, MOST_NAME).trim() : text;
}

/** An amount above 0 and up to MOST_QUANTITY, to two places, or null. A number or text that holds one. */
export function lineQuantity(value) {
  const isNumber = typeof value === 'number';
  const isText = typeof value === 'string' && value.trim() !== '';
  if (!isNumber && !isText) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > MOST_QUANTITY) return null;
  const rounded = Math.round(n * 100) / 100;
  return rounded > 0 ? rounded : null;
}

/** The unit as Instacart spells it, or null for one it is not known to take. */
export function lineUnit(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(UNITS, key) ? UNITS[key] : null;
}

/** One line of the page, or null when the line has no name. */
export function lineItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = lineName(raw.name);
  if (name === null) return null;
  const quantity = lineQuantity(raw.quantity);
  const hasUnit = typeof raw.unit === 'string' && raw.unit.trim() !== '';
  const unit = lineUnit(raw.unit);
  if (quantity === null || (hasUnit && unit === null)) return { name };
  return { name, line_item_measurements: [unit === null ? { quantity } : { quantity, unit }] };
}

/**
 * The request body for Instacart, from the lines the app sent: { request, count, trimmed }, or null when there is no line with a name.
 * `count` is how many lines are in the page and `trimmed` whether some were left out for being over MOST_ITEMS.
 */
export function instacartBody(items) {
  if (!Array.isArray(items)) return null;
  const lines = [];
  let usable = 0;
  for (const raw of items) {
    const line = lineItem(raw);
    if (line === null) continue;
    usable += 1;
    if (lines.length < MOST_ITEMS) lines.push(line);
  }
  if (lines.length === 0) return null;
  return {
    request: {
      title: INSTACART_TITLE,
      link_type: 'shopping_list',
      expires_in: LINK_DAYS,
      line_items: lines,
    },
    count: lines.length,
    trimmed: usable > lines.length,
  };
}

/** The page address from Instacart's answer, only when it is an https address on one of Instacart's own sites. Otherwise null. */
export function instacartLink(answer) {
  const raw = answer && typeof answer === 'object' ? answer.products_link_url : null;
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  const ok = ['instacart.com', 'instacart.tools'].some((d) => host === d || host.endsWith(`.${d}`));
  return ok ? url.toString() : null;
}
