// lib/instacartOrder.js
//
// Ordering the grocery list through Instacart (the "Order with Instacart" button in components/GroceryList.jsx). The lines still to buy are
// sent to the createInstacartLink cloud function (functions/src/index.js), which asks Instacart for a shopping list page and sends back its
// address; the person picks a store and checks out on Instacart. Only each line's name and amount go, nothing about the person or the recipes.
//
// Pure functions: no store, no screen, nothing sent from here.

/** Most lines the page takes (the same figure as functions/src/instacartList.js). Lines past it are left off and the person is told. */
export const MOST_LINES = 100;

/** The lines still to buy, as the function wants them: { name, quantity, unit }. Ticked lines and lines with no name are left out. */
export function orderItems(list) {
  const out = [];
  (Array.isArray(list) ? list : []).forEach((line) => {
    if (!line || line.checked) return;
    const name = typeof line.ingredient === 'string' ? line.ingredient.trim() : '';
    if (!name) return;
    const amount = typeof line.amount === 'number' && Number.isFinite(line.amount) && line.amount > 0 ? line.amount : null;
    out.push({ name, quantity: amount, unit: amount !== null && typeof line.unit === 'string' ? line.unit : '' });
  });
  return out;
}

/** What the person is about to send, for the line under the button: "3 items" or "1 item". */
export function orderLabel(list) {
  const n = orderItems(list).length;
  return `${n} ${n === 1 ? 'item' : 'items'}`;
}

/** Whether an address is an https address on one of Instacart's own sites (the phone opens nothing else). */
export function isInstacartUrl(value) {
  if (typeof value !== 'string' || value.length > 2000) return false;
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return ['instacart.com', 'instacart.tools'].some((d) => host === d || host.endsWith(`.${d}`));
}

/** The words to show when ordering did not work. */
export function orderErrorText(error) {
  const code = String((error && error.code) || '').replace(/^functions\//, '');
  if (code === 'unauthenticated') return 'Sign in to order with Instacart.';
  if (code === 'failed-precondition') return 'Ordering with Instacart is not set up yet.';
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'Instacart could not be reached. Check your connection and try again.';
  return 'Something went wrong opening Instacart. Please try again in a moment.';
}

/** The note shown when the list was longer than one page takes. */
export function trimmedNote(sent) {
  return `Instacart takes up to ${MOST_LINES} items at a time, so the first ${sent} are on the page. Order again once those are ticked off to get the rest.`;
}
