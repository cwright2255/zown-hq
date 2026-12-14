// data/stretchRoutines.js
//
// The stretches and the guided routines made from them (Workouts, Stretch & Mobility). Written for this app; nothing here is copied.
// Read it through lib/stretchRoutines.js, which builds the timed steps a routine plays and finds routines by focus and length.
// __tests__/stretchRoutines.test.js fails if an entry leaves a field out, a routine names a stretch that is not here, or a number is not sane.
//
// A stretch:
//   id        lowercase words joined by hyphens; never changes once the app has stored it somewhere
//   name      what the person sees
//   areas     the main places it works, one or more of: legs, hips, back, upper (neck, shoulders, chest, arms and wrists). A routine's
//             areas are these put together, so a stretch lists only what it is mainly for.
//   kind      'hold' (settle into it) or 'move' (slow, easy movement, as for a warm-up)
//   seconds   how long to hold or move; for a stretch done on both sides this is the time for each side
//   perSide   true when it is done on the left and then the right
//   cue       one short sentence that is spoken and shown while it runs
//   how       the instructions, a few short lines
//
// A routine: id, title, description (one or two sentences), and stretches (ids, in the order they are done).
// The tone is gentle on purpose: no stretch is a test, and none promises a result.

export const STRETCH_AREAS = [
  { id: 'legs', label: 'Legs' },
  { id: 'hips', label: 'Hips' },
  { id: 'back', label: 'Back' },
  { id: 'upper', label: 'Upper body' },
];

export const STRETCHES = [
  // ---- legs ----
  {
    id: 'calf-wall', name: 'Calf Stretch at a Wall', areas: ['legs'], kind: 'hold', seconds: 30, perSide: true,
    cue: 'Back heel down, press your hips toward the wall.',
    how: [
      'Stand facing a wall with your hands on it at chest height.',
      'Step one foot back, keeping that leg straight and the heel on the floor.',
      'Bend the front knee and lean in until you feel the back of your lower leg.',
    ],
  },
  {
    id: 'standing-quad', name: 'Standing Quad Stretch', areas: ['legs'], kind: 'hold', seconds: 30, perSide: true,
    cue: 'Heel toward your glute, knees together.',
    how: [
      'Stand tall and hold a wall or chair for balance.',
      'Bend one knee and hold that foot behind you.',
      'Keep your knees side by side and your hips tucked slightly under until you feel the front of your thigh.',
    ],
  },
  {
    id: 'standing-hamstring', name: 'Standing Hamstring Stretch', areas: ['legs'], kind: 'hold', seconds: 30, perSide: true,
    cue: 'Long back, hinge from your hips.',
    how: [
      'Place one heel a step in front of you with the toes pointing up.',
      'Soften the back knee and hinge forward from the hips, keeping your back long.',
      'Stop when you feel the back of the front thigh.',
    ],
  },
  {
    id: 'seated-forward-fold', name: 'Seated Forward Fold', areas: ['legs'], kind: 'hold', seconds: 40, perSide: false,
    cue: 'Reach long, then fold from your hips.',
    how: [
      'Sit with your legs straight out in front of you, knees slightly soft.',
      'Reach toward your feet, folding from the hips rather than rounding your back.',
      'Rest your hands wherever they land and breathe slowly.',
    ],
  },
  {
    id: 'ankle-circles', name: 'Ankle Circles', areas: ['legs'], kind: 'move', seconds: 20, perSide: true,
    cue: 'Slow, full circles with your foot.',
    how: [
      'Stand holding something steady, or sit, and lift one foot off the floor.',
      'Draw slow circles with your toes, as big as feels comfortable.',
      'Change direction halfway through the time.',
    ],
  },
  {
    id: 'leg-swings', name: 'Leg Swings', areas: ['legs', 'hips'], kind: 'move', seconds: 20, perSide: true,
    cue: 'Swing front to back, loose and easy.',
    how: [
      'Stand tall and hold a wall or post for balance.',
      'Swing one leg forward and back like a pendulum, a little higher each time.',
      'Keep your upper body still and stop short of anything that feels forced.',
    ],
  },
  {
    id: 'deep-squat', name: 'Deep Squat Hold', areas: ['hips'], kind: 'hold', seconds: 40, perSide: false,
    cue: 'Sit low, press your knees out with your elbows.',
    how: [
      'Stand with your feet a little wider than your hips and your toes turned out.',
      'Sink into a squat as low as is comfortable, holding a post or doorframe if you need to.',
      'Press your elbows against your knees to open the hips, and keep your chest up.',
    ],
  },
  {
    id: 'legs-up-wall', name: 'Legs Up the Wall', areas: ['legs'], kind: 'hold', seconds: 60, perSide: false,
    cue: 'Let your legs rest up the wall and breathe slowly.',
    how: [
      'Sit sideways next to a wall, then swing your legs up it as you lie back.',
      'Let your arms rest out to the sides with your palms up.',
      'Breathe slowly and let your legs be heavy.',
    ],
  },

  // ---- hips ----
  {
    id: 'kneeling-hip-flexor', name: 'Kneeling Hip Flexor Stretch', areas: ['hips'], kind: 'hold', seconds: 30, perSide: true,
    cue: 'Tuck your tailbone and lean gently forward.',
    how: [
      'Kneel on one knee on a mat or folded towel, with the other foot flat in front of you.',
      'Tuck your tailbone under and squeeze the glute of the back leg.',
      'Shift your weight forward a little until you feel the front of the back hip.',
    ],
  },
  {
    id: 'figure-four', name: 'Figure-Four Stretch', areas: ['hips'], kind: 'hold', seconds: 30, perSide: true,
    cue: 'Ankle on your knee, draw the thigh toward you.',
    how: [
      'Lie on your back with both knees bent and your feet flat.',
      'Cross one ankle over the opposite knee, then lift that foot off the floor.',
      'Hold behind the lower thigh and draw it toward your chest until you feel the outside of the hip.',
    ],
  },
  {
    id: 'ninety-ninety', name: '90/90 Hip Switch', areas: ['hips'], kind: 'move', seconds: 40, perSide: false,
    cue: 'Rotate both knees from one side to the other.',
    how: [
      'Sit on the floor with both knees bent and dropped to the same side, like two right angles.',
      'Lift your knees and rotate them over to the other side, using your hands for support.',
      'Move slowly and keep your chest tall.',
    ],
  },
  {
    id: 'butterfly', name: 'Butterfly Stretch', areas: ['hips'], kind: 'hold', seconds: 40, perSide: false,
    cue: 'Soles together, let your knees fall open.',
    how: [
      'Sit tall with the soles of your feet together and your knees out to the sides.',
      'Hold your feet or ankles and let your knees relax toward the floor.',
      'Hinge forward slightly from the hips for more, keeping your back long.',
    ],
  },
  {
    id: 'hip-circles', name: 'Standing Hip Circles', areas: ['hips'], kind: 'move', seconds: 30, perSide: false,
    cue: 'Big, slow circles with your hips.',
    how: [
      'Stand with your feet hip-width apart and your hands on your hips.',
      'Draw large, slow circles with your hips.',
      'Switch direction halfway through the time.',
    ],
  },
  {
    id: 'happy-baby', name: 'Happy Baby', areas: ['hips'], kind: 'hold', seconds: 40, perSide: false,
    cue: 'Knees wide, hold your feet, rock gently.',
    how: [
      'Lie on your back and bring your knees toward your armpits.',
      'Hold the outsides of your feet, or your shins, with your knees wide.',
      'Let your lower back rest on the floor and rock gently from side to side if that feels good.',
    ],
  },
  {
    id: 'lunge-rotation', name: 'Lunge with Rotation', areas: ['hips', 'back', 'legs'], kind: 'move', seconds: 30, perSide: true,
    cue: 'Deep lunge, then open your chest to the ceiling.',
    how: [
      'Step into a long lunge with both hands on the floor, inside your front foot.',
      'Lift the inside hand and turn your chest open, reaching toward the ceiling.',
      'Return your hand to the floor and repeat slowly for the time.',
    ],
  },

  // ---- back ----
  {
    id: 'cat-cow', name: 'Cat–Cow', areas: ['back'], kind: 'move', seconds: 40, perSide: false,
    cue: 'Arch and round with your breath.',
    how: [
      'Start on your hands and knees, hands under your shoulders and knees under your hips.',
      'Breathe in as you lift your chest and tailbone and let your belly drop.',
      'Breathe out as you round your spine toward the ceiling, and keep flowing.',
    ],
  },
  {
    id: 'childs-pose', name: 'Child’s Pose', areas: ['back'], kind: 'hold', seconds: 40, perSide: false,
    cue: 'Sit back toward your heels and rest.',
    how: [
      'Kneel with your big toes together and your knees apart.',
      'Sit your hips back toward your heels and walk your hands forward.',
      'Rest your forehead down and breathe into your back.',
    ],
  },
  {
    id: 'knees-to-chest', name: 'Knees to Chest', areas: ['back'], kind: 'hold', seconds: 30, perSide: false,
    cue: 'Hug both knees in and relax.',
    how: [
      'Lie on your back and bring both knees toward your chest.',
      'Hold your shins or knees with your hands.',
      'Keep your head and shoulders relaxed on the floor.',
    ],
  },
  {
    id: 'supine-twist', name: 'Lying Spinal Twist', areas: ['back'], kind: 'hold', seconds: 30, perSide: true,
    cue: 'Drop your knees to one side, shoulders stay down.',
    how: [
      'Lie on your back with your knees bent and your arms out to the sides.',
      'Let both knees fall to one side while both shoulders stay on the floor.',
      'Turn your head the other way if that feels good.',
    ],
  },
  {
    id: 'sphinx', name: 'Sphinx Pose', areas: ['back'], kind: 'hold', seconds: 30, perSide: false,
    cue: 'Prop up on your forearms and lengthen forward.',
    how: [
      'Lie on your stomach with your elbows under your shoulders and your forearms flat.',
      'Press gently into your forearms to lift your chest, keeping your hips on the floor.',
      'Keep your neck long, and ease off if you feel any pinching in your lower back.',
    ],
  },
  {
    id: 'thread-needle', name: 'Thread the Needle', areas: ['back', 'upper'], kind: 'hold', seconds: 30, perSide: true,
    cue: 'Slide one arm under and rest your shoulder down.',
    how: [
      'Start on your hands and knees.',
      'Slide one arm along the floor under your chest, palm up, and rest that shoulder and ear on the floor.',
      'Press the other hand into the floor and sit your hips back slightly.',
    ],
  },
  {
    id: 'seated-twist', name: 'Seated Spinal Twist', areas: ['back'], kind: 'hold', seconds: 25, perSide: true,
    cue: 'Sit tall and turn from your middle.',
    how: [
      'Sit tall on a chair or on the floor.',
      'Place one hand on the opposite knee and the other hand behind you.',
      'Turn gently toward the back hand, lengthening your spine as you breathe out.',
    ],
  },
  {
    id: 'reach-side-bend', name: 'Overhead Reach and Side Bend', areas: ['back', 'upper'], kind: 'hold', seconds: 20, perSide: true,
    cue: 'Reach up and over, and lengthen your side.',
    how: [
      'Stand tall and reach one arm overhead.',
      'Lean gently to the other side, as if you were between two panes of glass.',
      'Breathe into the side that is stretching.',
    ],
  },

  // ---- upper body ----
  {
    id: 'neck-side', name: 'Neck Side Stretch', areas: ['upper'], kind: 'hold', seconds: 20, perSide: true,
    cue: 'Ear toward your shoulder, no pulling.',
    how: [
      'Sit or stand tall with your shoulders relaxed.',
      'Tilt one ear toward the same shoulder until you feel a gentle stretch along the side of your neck.',
      'Keep the other shoulder down, and do not pull with your hand.',
    ],
  },
  {
    id: 'shoulder-rolls', name: 'Shoulder Rolls', areas: ['upper'], kind: 'move', seconds: 30, perSide: false,
    cue: 'Roll your shoulders up, back and down.',
    how: [
      'Stand or sit tall with your arms relaxed.',
      'Lift your shoulders toward your ears, roll them back and let them drop.',
      'Change direction halfway through the time.',
    ],
  },
  {
    id: 'cross-body-shoulder', name: 'Cross-Body Shoulder Stretch', areas: ['upper'], kind: 'hold', seconds: 25, perSide: true,
    cue: 'Draw your arm across and keep your shoulder down.',
    how: [
      'Bring one arm straight across your chest.',
      'Hold it just above the elbow with your other hand and draw it gently toward you.',
      'Keep your shoulders level and relaxed.',
    ],
  },
  {
    id: 'triceps-overhead', name: 'Overhead Triceps Stretch', areas: ['upper'], kind: 'hold', seconds: 25, perSide: true,
    cue: 'Elbow up and back, hand down your spine.',
    how: [
      'Raise one arm and bend the elbow so your hand reaches down your upper back.',
      'Use the other hand to press the elbow gently back and toward the other side.',
      'Keep your ribs down and your neck relaxed.',
    ],
  },
  {
    id: 'doorway-chest', name: 'Doorway Chest Stretch', areas: ['upper'], kind: 'hold', seconds: 30, perSide: false,
    cue: 'Forearms on the frame, lean through gently.',
    how: [
      'Stand in a doorway and place your forearms on the frame, elbows a little below shoulder height.',
      'Step one foot forward and lean gently through the doorway.',
      'Stop when you feel your chest open, and keep your ribs down.',
    ],
  },
  {
    id: 'wrist-flexor', name: 'Wrist Stretch', areas: ['upper'], kind: 'hold', seconds: 20, perSide: true,
    cue: 'Arm out, palm up, ease your fingers back.',
    how: [
      'Reach one arm out in front of you with the palm up.',
      'With the other hand, gently draw your fingers down toward the floor.',
      'Keep the elbow straight, and ease off if it feels sharp.',
    ],
  },

  // ---- whole body ----
  {
    id: 'downward-dog', name: 'Downward Dog', areas: ['legs', 'back', 'upper'], kind: 'hold', seconds: 40, perSide: false,
    cue: 'Hips high, press the floor away.',
    how: [
      'Start on your hands and knees, then lift your hips up and back.',
      'Press your hands into the floor and lengthen your spine, keeping your knees slightly bent if your hamstrings are tight.',
      'Let your head hang between your arms.',
    ],
  },
  {
    id: 'forward-fold', name: 'Standing Forward Fold', areas: ['legs', 'back'], kind: 'hold', seconds: 30, perSide: false,
    cue: 'Soft knees, hang heavy.',
    how: [
      'Stand with your feet hip-width apart and soften your knees.',
      'Fold forward from the hips and let your head and arms hang.',
      'Hold opposite elbows, or rest your hands on your shins.',
    ],
  },
];

export const STRETCH_ROUTINES = [
  {
    id: 'after-a-run', title: 'After a Run',
    description: 'Calves, quads, hamstrings and hips: the places a run leaves tight.',
    stretches: ['calf-wall', 'standing-quad', 'standing-hamstring', 'kneeling-hip-flexor', 'figure-four', 'knees-to-chest', 'childs-pose'],
  },
  {
    id: 'before-a-run', title: 'Before a Run',
    description: 'Easy movement for your ankles, hips and legs to warm up. Save the long holds for afterward.',
    stretches: ['ankle-circles', 'leg-swings', 'hip-circles', 'lunge-rotation', 'cat-cow'],
  },
  {
    id: 'after-upper-body', title: 'After an Upper-Body Workout',
    description: 'Chest, shoulders, arms and upper back, once the weights are down.',
    stretches: ['doorway-chest', 'cross-body-shoulder', 'triceps-overhead', 'wrist-flexor', 'thread-needle', 'neck-side', 'childs-pose'],
  },
  {
    id: 'after-leg-day', title: 'After a Leg Day',
    description: 'Quads, hamstrings, calves and hips, held long and slow.',
    stretches: ['standing-quad', 'standing-hamstring', 'calf-wall', 'kneeling-hip-flexor', 'figure-four', 'butterfly', 'seated-forward-fold'],
  },
  {
    id: 'desk-reset', title: 'Desk Reset',
    description: 'A few minutes to undo a long stretch of sitting. Most of it can be done right where you are.',
    stretches: ['neck-side', 'shoulder-rolls', 'cross-body-shoulder', 'wrist-flexor', 'seated-twist', 'kneeling-hip-flexor', 'forward-fold'],
  },
  {
    id: 'morning-wake-up', title: 'Morning Wake-Up',
    description: 'Ease into the day with some gentle movement from head to toe.',
    stretches: ['cat-cow', 'reach-side-bend', 'hip-circles', 'lunge-rotation', 'downward-dog', 'forward-fold'],
  },
  {
    id: 'before-bed', title: 'Before Bed',
    description: 'Slow stretches on the floor to help you wind down.',
    stretches: ['childs-pose', 'supine-twist', 'knees-to-chest', 'happy-baby', 'figure-four', 'legs-up-wall'],
  },
  {
    id: 'hip-opener', title: 'Hip Opener',
    description: 'Time spent on the hips, for anyone who sits a lot or trains legs hard.',
    stretches: ['ninety-ninety', 'butterfly', 'kneeling-hip-flexor', 'figure-four', 'deep-squat', 'happy-baby', 'lunge-rotation'],
  },
  {
    id: 'lower-back-ease', title: 'Lower Back Ease',
    description: 'Gentle movement for a stiff back. If pain does not ease, or it came from an injury, stop and ask a clinician.',
    stretches: ['cat-cow', 'childs-pose', 'knees-to-chest', 'supine-twist', 'sphinx', 'figure-four'],
  },
  {
    id: 'full-body-flow', title: 'Full-Body Flow',
    description: 'A longer session that works through every area, from your back to your shoulders to your hips and legs.',
    stretches: [
      'cat-cow', 'downward-dog', 'lunge-rotation', 'forward-fold', 'kneeling-hip-flexor', 'standing-quad', 'standing-hamstring',
      'figure-four', 'supine-twist', 'thread-needle', 'doorway-chest', 'childs-pose',
    ],
  },
  {
    id: 'three-minute-reset', title: '3-Minute Reset',
    description: 'The short version, for when you have a few minutes and want to feel looser.',
    stretches: ['forward-fold', 'reach-side-bend', 'shoulder-rolls', 'neck-side'],
  },
];
