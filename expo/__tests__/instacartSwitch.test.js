// The switch that shows the Order with Instacart button. It is a plain true or false in one small file, so turning ordering on is one
// deliberate change; this does not pin its value, only that it is a real boolean and that the grocery list reads it.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

describe('the Instacart ordering switch', () => {
  it('is a boolean, set in one place', () => {
    const { INSTACART_ORDERING_ON } = require('../lib/instacartSwitch');
    expect(typeof INSTACART_ORDERING_ON).toBe('boolean');
    const source = fs.readFileSync(path.join(root, 'lib', 'instacartSwitch.js'), 'utf8');
    expect(source).toMatch(/^export const INSTACART_ORDERING_ON = (true|false);$/m);
  });

  it('is the only thing that decides whether the grocery list shows the button', () => {
    const list = fs.readFileSync(path.join(root, 'components', 'GroceryList.jsx'), 'utf8');
    expect(list).toContain("import { INSTACART_ORDERING_ON } from '@/lib/instacartSwitch';");
    expect(list).toMatch(/\{INSTACART_ORDERING_ON && toOrder\.length > 0 && !showRecipeSelector &&/);
  });

  it('is not read by any other screen or component, so the button cannot appear anywhere else', () => {
    const users = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(rel);
        else if (/\.(jsx?|tsx?)$/.test(entry.name) && fs.readFileSync(path.join(root, rel), 'utf8').includes('instacartSwitch')) users.push(rel);
      }
    };
    ['app', 'components', 'lib', 'services', 'store'].forEach(walk);
    expect(users).toEqual(['components/GroceryList.jsx']);
  });
});
