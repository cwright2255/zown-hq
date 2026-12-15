// lib/demoBackdrop.js
//
// What fills the video box of the workout screen (app/workout/active.jsx) beside the clip. The clip is shown whole and centered (a tall or square
// clip is not cropped), and the space left on either side is made to look like more of the clip's own studio: a copy of the clip's picture, blurred
// and stretched over the whole box (components/DemoBackdrop.jsx), over a flat light grey that is shown until that picture has loaded, or when the
// exercise has none. The grey is the middle of the backdrop of YMove's studio clips (measured from a recording of the screen: near white at the top
// of a frame, a little darker toward the bottom, a faint pink in the grey).
export const DEMO_BACKDROP_COLOR = '#EDE9EB';

/** How blurred the picture is. A blur this strong shows only the colour of the studio, not the person or the mat, so no shape shows beside the clip. */
export const DEMO_POSTER_BLUR = 30;
