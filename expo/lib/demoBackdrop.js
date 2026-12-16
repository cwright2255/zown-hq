// lib/demoBackdrop.js
//
// What fills the video box of the workout screen (app/workout/active.jsx) beside the clip, and the cards and rows that show an exercise's picture
// (components/ThumbImage.jsx). The clip or picture is shown whole and centered (it is never zoomed or cropped), and the space left beside it is made by
// extending its own studio outward, the way a background is extended in a photo editor: the outermost sliver of the picture along the edge is
// stretched out to the edge of the box. The studio's colour and its gradient then carry straight on from the edge, so there is no join to see
// (components/EdgePieces.jsx draws it; components/DemoBackdrop.jsx and components/ThumbImage.jsx use it). A flat light grey is under it, shown until
// the picture and the clip's size are known, or when the exercise has no picture. The grey is the middle of the backdrop of YMove's studio clips
// (measured from a recording of the screen: near white at the top of a frame, a little darker toward the bottom, a faint pink in the grey).
export const DEMO_BACKDROP_COLOR = '#EDE9EB';

/** How much of the clip's picture, along the edge, is stretched out: this share of the clip's width (or height), and never less than 2 points. */
export const DEMO_EDGE_SLICE = 0.02;

/** A small blur on the stretched sliver, so a mark or a letter right at the edge of the clip is smoothed instead of drawn as a streak. */
export const DEMO_EDGE_BLUR = 8;

/** The same for an exercise's small picture in a card (components/ThumbImage.jsx), where the picture itself is small, so the blur is smaller. */
export const THUMB_EDGE_BLUR = 3;

/** Less than this much space beside the clip (in points) is not worth drawing. */
const MIN_GAP = 0.5;

const positive = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** Where the whole clip sits in the box when it is fitted and centered: {x, y, width, height}, or null when either size is not known. */
export function fitClip(box, clip) {
  if (!box || !clip || !positive(box.width) || !positive(box.height) || !positive(clip.width) || !positive(clip.height)) return null;
  const scale = Math.min(box.width / clip.width, box.height / clip.height);
  const width = clip.width * scale;
  const height = clip.height * scale;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}

/**
 * The pieces that extend the clip's studio into the space beside it. Each piece is a frame in the box that clips what it holds, and in it a copy of the
 * clip's picture laid over the clip's own place (`image`, the size of the fitted clip), stretched about its centre along one axis so that the sliver of
 * the picture along the clip's edge covers the whole frame: `scale` is the stretch ({scaleX} or {scaleY}), and `left` or `top` is where the picture is
 * put so that the clip's outermost line lands on the outer edge of the frame and the sliver's inner line lands on the clip. Space at the sides gives a
 * left and a right piece, space above and below gives a top and a bottom one, and a clip that fills the box gives none.
 */
export function edgeExtensions(box, clip) {
  const fit = fitClip(box, clip);
  if (!fit) return [];
  const out = [];
  const sideGap = fit.x;
  const endGap = fit.y;
  if (sideGap > MIN_GAP) {
    const sliver = Math.min(fit.width / 2, Math.max(2, DEMO_EDGE_SLICE * fit.width));
    const k = sideGap / sliver;
    const image = { top: fit.y, width: fit.width, height: fit.height };
    out.push({
      side: 'left',
      frame: { left: 0, top: 0, width: sideGap, height: box.height },
      image: { ...image, left: ((k - 1) * fit.width) / 2 },
      scale: { scaleX: k },
    });
    out.push({
      side: 'right',
      frame: { left: fit.x + fit.width, top: 0, width: sideGap, height: box.height },
      image: { ...image, left: -fit.width / 2 - k * (fit.width / 2 - sliver) },
      scale: { scaleX: k },
    });
  }
  if (endGap > MIN_GAP) {
    const sliver = Math.min(fit.height / 2, Math.max(2, DEMO_EDGE_SLICE * fit.height));
    const k = endGap / sliver;
    const image = { left: fit.x, width: fit.width, height: fit.height };
    out.push({
      side: 'top',
      frame: { left: 0, top: 0, width: box.width, height: endGap },
      image: { ...image, top: ((k - 1) * fit.height) / 2 },
      scale: { scaleY: k },
    });
    out.push({
      side: 'bottom',
      frame: { left: 0, top: fit.y + fit.height, width: box.width, height: endGap },
      image: { ...image, top: -fit.height / 2 - k * (fit.height / 2 - sliver) },
      scale: { scaleY: k },
    });
  }
  return out;
}
