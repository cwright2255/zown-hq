// services/instacartService.js
//
// Asks the createInstacartLink cloud function for an Instacart shopping list page for the lines still to buy (lib/instacartOrder.js has
// the lines and the words for a failure). The function holds Instacart's key; the app only ever receives the page's address, and refuses
// to open anything that is not an Instacart address. A failure is thrown, and the screen decides what to show.
import { callProxy } from '@/services/callProxy';
import { isInstacartUrl } from '@/lib/instacartOrder';

/** { url, count, trimmed } for the lines (see lib/instacartOrder.js orderItems). */
export async function createOrderLink(items) {
  const answer = await callProxy('createInstacartLink', { items });
  const url = answer && answer.url;
  if (!isInstacartUrl(url)) throw new Error('Instacart sent no usable link');
  const count = Number(answer.count);
  return { url, count: Number.isFinite(count) && count > 0 ? count : items.length, trimmed: answer.trimmed === true };
}
