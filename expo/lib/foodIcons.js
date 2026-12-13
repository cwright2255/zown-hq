// lib/foodIcons.js
//
// The small picture beside an ingredient ("🧄" for garlic, "🧈" for butter). It is picked from the words of the ingredient, so it works for
// anything a recipe, an import or a grocery line can say. An ingredient with no match gets the plain spoon, so every row in a list lines up.
//
// The pictures are the phone's own emoji: no image files to ship, and nothing to license. Only emoji that every current iPhone and most
// Android phones draw are used.

export const FALLBACK_FOOD_ICON = '\u{1F944}'; // 🥄

// Each rule is [picture, words]. The first rule with a matching word wins, so the order is the whole logic: a rule for a more specific
// phrase ("peanut butter", "chicken broth", "apple cider vinegar") sits above the rule for its plain word ("butter", "chicken", "apple").
// Words are matched whole, in lower case, with an optional "s" or "es" ("tomatoes"); a few plurals that are spelled differently are listed.
export const FOOD_ICON_RULES = [
  ['\u{1F964}', ['protein powder', 'whey', 'protein shake', 'collagen']], // 🥤

  // Liquids, sauces and jars. Above the meat, vegetables and fruit they are made from.
  ['\u{1F963}', ['broth', 'stock', 'bouillon', 'soup', 'consomme']], // 🥣
  ['\u{1F95C}', ['peanut butter', 'almond butter', 'nut butter', 'cashew butter', 'sunflower butter', 'tahini']], // 🥜
  ['\u{1F965}', ['coconut']], // 🥥
  ['\u{1F96B}', [ // 🥫
    'vinegar', 'tomato sauce', 'tomato paste', 'tomato puree', 'passata', 'marinara', 'salsa', 'ketchup', 'soy sauce', 'tamari',
    'fish sauce', 'hot sauce', 'sriracha', 'worcestershire', 'bbq sauce', 'barbecue sauce', 'teriyaki', 'hoisin', 'sauce', 'mustard',
    'mayo', 'mayonnaise', 'relish', 'canned',
  ]],
  ['\u{1F36B}', ['chocolate', 'cocoa', 'cacao']], // 🍫
  ['\u{1F36F}', ['honey', 'maple syrup', 'syrup', 'molasses', 'agave']], // 🍯
  ['\u{1F36C}', ['sugar', 'sweetener', 'stevia', 'candy', 'marshmallow', 'icing']], // 🍬
  ['\u{1F366}', ['ice cream', 'vanilla', 'gelato']], // 🍦

  // Pasta and noodles, above the cheese, egg and rice they are made with ("egg noodles", "cheese ravioli", "rice noodles").
  ['\u{1F35D}', ['pasta', 'spaghetti', 'penne', 'macaroni', 'noodle', 'linguine', 'fettuccine', 'lasagna', 'lasagne', 'ramen', 'orzo', 'vermicelli', 'gnocchi', 'rigatoni', 'fusilli', 'ravioli', 'tortellini']], // 🍝

  // Dairy and eggs. Cheese before cream and milk ("cream cheese"), butter before milk ("buttermilk" is its own word).
  ['\u{1F9C0}', ['cheese', 'parmesan', 'mozzarella', 'cheddar', 'feta', 'ricotta', 'gouda', 'halloumi', 'mascarpone', 'brie', 'paneer', 'gruyere', 'pecorino', 'provolone']], // 🧀
  ['\u{1F9C8}', ['butter', 'ghee', 'margarine']], // 🧈
  ['\u{1F95B}', ['milk', 'buttermilk', 'cream', 'half and half', 'yogurt', 'yoghurt', 'kefir', 'creamer']], // 🥛
  ['\u{1F95A}', ['egg', 'yolk', 'egg white', 'meringue']], // 🥚

  // Meat and fish.
  ['\u{1F357}', ['chicken', 'turkey', 'poultry', 'drumstick', 'duck', 'hen']], // 🍗
  ['\u{1F953}', ['bacon', 'pancetta', 'prosciutto', 'ham', 'pork', 'gammon']], // 🥓
  ['\u{1F32D}', ['sausage', 'chorizo', 'hot dog', 'bratwurst', 'salami', 'pepperoni', 'frankfurter']], // 🌭
  ['\u{1F969}', ['beef', 'steak', 'sirloin', 'ribeye', 'brisket', 'veal', 'lamb', 'mutton', 'venison', 'mince', 'ground meat', 'short rib', 'meatball', 'meat', 'roast']], // 🥩
  ['\u{1F364}', ['shrimp', 'prawn']], // 🍤
  ['\u{1F980}', ['crab', 'lobster', 'crawfish']], // 🦀
  ['\u{1F991}', ['squid', 'calamari', 'octopus']], // 🦑
  ['\u{1F9AA}', ['oyster', 'clam', 'mussel', 'scallop']], // 🦪
  ['\u{1F41F}', [ // 🐟
    'salmon', 'tuna', 'cod', 'tilapia', 'fish', 'trout', 'halibut', 'sardine', 'anchovy', 'anchovies', 'mackerel', 'haddock', 'bass',
    'snapper', 'mahi', 'seafood', 'swordfish',
  ]],

  ['\u{1F33E}', ['corn starch', 'corn flour']], // 🌾 above the corn below

  // Vegetables. Sweet potato above potato, garlic and onion above the dishes they flavour.
  ['\u{1F9C4}', ['garlic']], // 🧄
  ['\u{1F9C5}', ['onion', 'shallot', 'scallion', 'leek']], // 🧅
  ['\u{1F360}', ['sweet potato', 'yam']], // 🍠
  ['\u{1F954}', ['potato', 'tater']], // 🥔
  ['\u{1F955}', ['carrot', 'parsnip', 'beet', 'beetroot', 'radish', 'turnip']], // 🥕
  ['\u{1F345}', ['tomato']], // 🍅
  ['\u{1F966}', ['broccoli', 'cauliflower', 'broccolini']], // 🥦
  ['\u{1F96C}', ['lettuce', 'spinach', 'kale', 'cabbage', 'chard', 'arugula', 'rocket', 'greens', 'bok choy', 'romaine', 'celery', 'collard', 'salad']], // 🥬
  ['\u{1F952}', ['cucumber', 'zucchini', 'courgette', 'pickle', 'gherkin']], // 🥒
  ['\u{1F33D}', ['corn', 'cornmeal', 'polenta', 'grits']], // 🌽
  ['\u{1F344}', ['mushroom', 'shiitake', 'portobello', 'cremini']], // 🍄
  ['\u{1F346}', ['eggplant', 'aubergine']], // 🍆
  ['\u{1F951}', ['avocado', 'guacamole']], // 🥑
  ['\u{1F383}', ['pumpkin', 'squash', 'butternut']], // 🎃
  ['\u{1F331}', ['pea', 'green bean', 'edamame', 'asparagus', 'sprout', 'tofu', 'tempeh', 'fennel', 'okra']], // 🌱
  ['\u{1F96B}', ['bean', 'chickpea', 'garbanzo', 'lentil', 'legume', 'hummus']], // 🥫
  ['\u{1F33F}', ['basil', 'parsley', 'cilantro', 'coriander', 'mint', 'thyme', 'rosemary', 'oregano', 'sage', 'dill', 'herb', 'bay leaf', 'bay leaves', 'tarragon', 'chive', 'ginger', 'lemongrass']], // 🌿

  // Peppers and spice, below garlic and onion ("garlic cloves" is garlic, a clove on its own is a spice). Hot and bell peppers sit above the
  // "pepper" in salt and pepper.
  ['\u{1F336}\uFE0F', ['chili', 'chilli', 'chile', 'jalapeno', 'cayenne', 'habanero', 'serrano', 'bell pepper', 'red pepper', 'green pepper', 'chili pepper', 'capsicum', 'paprika', 'pepper flake', 'chipotle']], // 🌶️
  ['\u{1F9C2}', ['salt', 'pepper', 'peppercorn', 'seasoning', 'spice', 'cumin', 'turmeric', 'cinnamon', 'nutmeg', 'curry', 'garam masala', 'cardamom', 'allspice', 'msg', 'clove']], // 🧂

  // Fruit. Citrus first so "lemon juice" and "orange zest" stay citrus; the plain fruits last.
  ['\u{1F34B}', ['lemon', 'lime']], // 🍋
  ['\u{1F34A}', ['orange', 'tangerine', 'clementine', 'mandarin', 'grapefruit']], // 🍊
  ['\u{1F34C}', ['banana', 'plantain']], // 🍌
  ['\u{1F353}', ['strawberry', 'strawberries', 'raspberry', 'raspberries', 'cranberry', 'cranberries']], // 🍓
  ['\u{1F352}', ['cherry', 'cherries']], // 🍒
  ['\u{1F347}', ['grape', 'raisin', 'currant', 'blueberry', 'blueberries', 'blackberry', 'blackberries', 'berry', 'berries', 'fig']], // 🍇
  ['\u{1F351}', ['peach', 'nectarine', 'apricot', 'plum', 'prune']], // 🍑
  ['\u{1F350}', ['pear']], // 🍐
  ['\u{1F34E}', ['apple', 'applesauce']], // 🍎
  ['\u{1F96D}', ['mango']], // 🥭
  ['\u{1F34D}', ['pineapple']], // 🍍
  ['\u{1F349}', ['watermelon', 'melon', 'cantaloupe', 'honeydew']], // 🍉
  ['\u{1F95D}', ['kiwi']], // 🥝

  // Grains, bread and baking.
  ['\u{1F35A}', ['rice', 'risotto']], // 🍚
  ['\u{1F32E}', ['tortilla', 'taco', 'wrap']], // 🌮
  ['\u{1F355}', ['pizza']], // 🍕
  ['\u{1F950}', ['croissant', 'pastry', 'puff pastry', 'dough', 'pie crust', 'phyllo', 'filo']], // 🥐
  ['\u{1F35E}', ['bread', 'breadcrumb', 'baguette', 'toast', 'bun', 'roll', 'bagel', 'pita', 'naan', 'ciabatta', 'sourdough', 'panko', 'cracker']], // 🍞
  ['\u{1F33E}', [ // 🌾
    'flour', 'oat', 'oatmeal', 'wheat', 'cornstarch', 'starch', 'semolina', 'barley', 'quinoa', 'couscous', 'bulgur', 'cereal',
    'granola', 'rye', 'farro', 'millet', 'bran', 'muesli',
  ]],

  // Oil above nuts and seeds ("sesame oil"), then the nuts and seeds.
  ['\u{1FAD2}', ['olive', 'oil']], // 🫒
  ['\u{1F95C}', ['peanut', 'almond', 'walnut', 'cashew', 'pecan', 'pistachio', 'hazelnut', 'macadamia', 'pine nut', 'nut', 'seed', 'sesame', 'chia', 'flax', 'sunflower']], // 🥜

  // Drinks.
  ['\u{2615}', ['coffee', 'espresso']], // ☕
  ['\u{1F375}', ['tea', 'matcha']], // 🍵
  ['\u{1F377}', ['wine', 'vodka', 'rum', 'whiskey', 'whisky', 'bourbon', 'brandy', 'liqueur', 'sake', 'mirin', 'sherry', 'tequila', 'gin']], // 🍷
  ['\u{1F37A}', ['beer', 'ale', 'lager', 'stout']], // 🍺
  ['\u{1F9C3}', ['juice', 'lemonade', 'cider', 'soda']], // 🧃
  ['\u{1F4A7}', ['water']], // 💧
  ['\u{1F9CA}', ['ice']], // 🧊
];

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A word, or a phrase of words, matched whole, with the plural endings that people write.
const COMPILED = FOOD_ICON_RULES.map(([icon, words]) => {
  const alternatives = words.map(escapeRegExp).join('|');
  return { icon, pattern: new RegExp(`(?:^| )(?:${alternatives})(?:s|es)?(?= |$)`) };
});

// Lower case, accents off, and everything that is not a letter or digit turned into a single space: "Jalapeño, minced (Note 1)" becomes
// "jalapeno minced note 1". Amounts and units stay in the text but match no rule.
function words(value) {
  return String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// The text to look at: the name of an ingredient object ({ name } from an import or a saved recipe, { ingredient } on a grocery line), or
// the text of a line.
function textOf(input) {
  if (input === null || input === undefined) return '';
  if (typeof input === 'string' || typeof input === 'number') return String(input);
  if (typeof input === 'object') return String(input.name ?? input.ingredient ?? input.text ?? '');
  return '';
}

/** The picture for an ingredient, given its name, a line of text ("1/4 cup flour") or an ingredient object. Never empty. */
export function foodIconFor(input) {
  const text = words(textOf(input));
  if (!text) return FALLBACK_FOOD_ICON;
  const hit = COMPILED.find((rule) => rule.pattern.test(text));
  return hit ? hit.icon : FALLBACK_FOOD_ICON;
}

/** True when the ingredient got a picture of its own and not the plain spoon. */
export function hasFoodIcon(input) {
  return foodIconFor(input) !== FALLBACK_FOOD_ICON;
}
