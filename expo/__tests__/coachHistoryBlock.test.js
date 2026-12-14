// What the model is shown of the chat so far (lib/coachActions.js chatForModel). The replies it is shown are examples of how it answers, so a reply that came with
// buttons is shown with its block, the form the Coach is told to write. Cutting the block out of every earlier reply showed it questions with no block.
import {
  ACTION_TAG, BLOCKS_SHOWN, MAX_KEPT_BLOCK, blockToKeep, chatForModel, extractCoachAction,
} from '../lib/coachActions';

const WATER = [{ type: 'log_water', glasses: 3 }];
const WATER_JSON = JSON.stringify(WATER);
const user = (content) => ({ id: `u-${content}`, role: 'user', content });
const coach = (content, block) => ({ id: `a-${content}`, role: 'assistant', content, ...(block ? { block } : {}) });

describe('blockToKeep: the actions of a reply, as one line of JSON', () => {
  it('is the actions the model wrote, written out again', () => {
    expect(blockToKeep(WATER)).toBe(WATER_JSON);
    expect(JSON.parse(blockToKeep([{ type: 'goal', goals: [{ title: 'Run 5k', target: 5, unit: 'km' }] }, ...WATER]))).toEqual([
      { type: 'goal', goals: [{ title: 'Run 5k', target: 5, unit: 'km' }] }, ...WATER,
    ]);
  });

  it('is nothing for no actions, or something that is not a list of them', () => {
    [null, undefined, [], {}, 'x', 3, { type: 'log_water' }].forEach((v) => expect(blockToKeep(v)).toBe(''));
  });

  it('is nothing for a block too long to keep whole, since half a block would teach a broken one', () => {
    const big = [{ type: 'workout_plan', workouts: [{ name: 'x'.repeat(MAX_KEPT_BLOCK) }] }];
    expect(blockToKeep(big)).toBe('');
    const justFits = [{ type: 'goal', goals: [{ title: '' }] }];
    const pad = MAX_KEPT_BLOCK - JSON.stringify(justFits).length;
    justFits[0].goals[0].title = 'y'.repeat(pad);
    expect(JSON.stringify(justFits)).toHaveLength(MAX_KEPT_BLOCK);
    expect(blockToKeep(justFits)).toBe(JSON.stringify(justFits));
    justFits[0].goals[0].title += 'y';
    expect(blockToKeep(justFits)).toBe('');
  });

  it('is nothing for what cannot be written as JSON', () => {
    expect(blockToKeep([{ type: 'log_water', glasses: 1n }])).toBe('');
  });
});

describe('chatForModel: the chat the model is shown', () => {
  it('is each message as { role, content }, with nothing else of it', () => {
    const chat = [
      user('hi'),
      { ...coach('Hello.'), rateable: true, feedbackKind: 'chat', actionTypes: 'none', action: { status: 'done', actions: WATER } },
    ];
    expect(chatForModel(chat)).toEqual([{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'Hello.' }]);
  });

  it('puts the block back at the start of a reply that came with buttons: the block on its own line, then the words', () => {
    const words = "Nice work staying hydrated. I'll log 3 glasses of water for today. Want me to do that?";
    const [, shown] = chatForModel([user('I drank 3 glasses of water'), coach(words, WATER_JSON)]);
    expect(shown.role).toBe('assistant');
    expect(shown.content).toBe(`<${ACTION_TAG}>${WATER_JSON}</${ACTION_TAG}>\n${words}`);
    expect(shown.content.startsWith(`<${ACTION_TAG}>`)).toBe(true);
  });

  it('shows the reply in a form the app reads back as the same actions and the same words', () => {
    const words = 'I will log 3 glasses of water. Want me to do that?';
    const [shown] = chatForModel([coach(words, WATER_JSON)]);
    expect(extractCoachAction(shown.content)).toEqual({ text: words, actions: WATER });
  });

  it('leaves a reply with no block as the words it said', () => {
    expect(chatForModel([coach('Eat more protein.')])).toEqual([{ role: 'assistant', content: 'Eat more protein.' }]);
  });

  it('shows the block only on the latest few replies that have one, and the earlier ones as words', () => {
    const chat = [];
    for (let i = 1; i <= BLOCKS_SHOWN + 2; i += 1) {
      chat.push(user(`ask ${i}`), coach(`reply ${i}`, WATER_JSON), coach(`result ${i}`));
    }
    const shown = chatForModel(chat);
    const withBlock = shown.filter((m) => m.content.startsWith(`<${ACTION_TAG}>`));
    expect(withBlock.map((m) => m.content.split('\n')[1])).toEqual(['reply 3', 'reply 4', 'reply 5']);
    expect(withBlock).toHaveLength(BLOCKS_SHOWN);
    expect(shown.find((m) => m.content === 'reply 1')).toBeTruthy();
    expect(shown.find((m) => m.content === 'reply 2')).toBeTruthy();
    // The replies without a block between them are not counted, and nothing is dropped from the chat.
    expect(shown).toHaveLength(chat.length);
  });

  it('shows no block at all when it is told to show none (not all of them, as a slice from minus zero would)', () => {
    const chat = [coach('a', WATER_JSON), coach('b', WATER_JSON)];
    expect(chatForModel(chat, { shown: 0 }).every((m) => !m.content.includes(ACTION_TAG))).toBe(true);
    expect(chatForModel(chat, { shown: 1 }).map((m) => m.content.startsWith(`<${ACTION_TAG}>`))).toEqual([false, true]);
  });

  it('never puts a block on what the person said', () => {
    const [shown] = chatForModel([{ ...user('log water'), block: WATER_JSON }]);
    expect(shown).toEqual({ role: 'user', content: 'log water' });
  });

  it('leaves out a block that is not a list of JSON, so nothing it is shown can teach it a block the app cannot read', () => {
    ['', 'not json', '[{"type":"log_water","glasses":3}', '{"type":"log_water"}', '"x"', '7', null, 12, ['x']].forEach((block) => {
      const [shown] = chatForModel([{ id: 'a', role: 'assistant', content: 'Ok.', block }]);
      expect(shown).toEqual({ role: 'assistant', content: 'Ok.' });
    });
    const [tooLong] = chatForModel([coach('Ok.', JSON.stringify([{ type: 'goal', note: 'z'.repeat(MAX_KEPT_BLOCK) }]))]);
    expect(tooLong.content).toBe('Ok.');
  });

  it('does not change the chat it is given', () => {
    const chat = [user('x'), coach('y', WATER_JSON)];
    const copy = JSON.parse(JSON.stringify(chat));
    chatForModel(chat);
    expect(chat).toEqual(copy);
  });

  it('copes with a chat that is not a list, and with holes in it', () => {
    expect(chatForModel(undefined)).toEqual([]);
    expect(chatForModel(null)).toEqual([]);
    expect(chatForModel([null, undefined, 'x', user('hi')])).toEqual([{ role: 'user', content: 'hi' }]);
  });
});
