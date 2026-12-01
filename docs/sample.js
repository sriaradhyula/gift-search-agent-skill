import { shortlistGifts } from "./report.js";

export const examples = {
  secretSanta: {
    recipient: "My coworker", occasion: "Secret Santa", interests: "Spicy snacks, tasting kits",
    budget: 25, currency: "USD", region: "United States", neededBy: null, exclude: "",
  },
  whiteElephant: {
    recipient: "My coworker", occasion: "White Elephant", interests: "Party games, desk puzzles",
    budget: 25, currency: "USD", region: "United States", neededBy: null, exclude: "",
  },
  coffee: {
    recipient: "My sister", occasion: "Christmas", interests: "Coffee, slow mornings",
    budget: 75, currency: "USD", region: "United States", neededBy: null, exclude: "",
  },
  garden: {
    recipient: "A friend", occasion: "Housewarming", interests: "Gardening, herbs",
    budget: 40, currency: "USD", region: "United States", neededBy: null, exclude: "",
  },
  creative: {
    recipient: "My coworker", occasion: "Thank you", interests: "Painting, watercolor",
    budget: 35, currency: "USD", region: "United States", neededBy: null, exclude: "",
  },
  outdoors: {
    recipient: "My dad", occasion: "Just because", interests: "Outdoors, picnics",
    budget: 70, currency: "USD", region: "United States", neededBy: null, exclude: "",
  },
  chocolate: {
    recipient: "A friend", occasion: "Christmas", interests: "Dark chocolate, truffles",
    budget: 55, currency: "USD", region: "United States", neededBy: null, exclude: "",
  },
};

const catalog = [
  {
    name: "Pour-over coffee set", category: "Coffee", price: 48,
    tags: "coffee brewing slow mornings kitchen drinks barista", occasions: ["Birthday", "Housewarming"],
    reason: "A hands-on brewing ritual for someone who likes to take their time with the first cup.",
    caveat: "Check whether the set includes paper filters in the right size.",
  },
  {
    name: "Insulated travel mug", category: "Everyday", price: 34,
    tags: "coffee tea travel commute work hiking outdoors drinks", occasions: ["Birthday", "Thank you"],
    reason: "Keeps their favorite coffee warm on the commute or a long morning walk.",
    caveat: "Check whether the lid seals fully if they carry it in a bag.",
  },
  {
    name: "Specialty coffee tasting flight", category: "Food & drink", price: 29,
    tags: "coffee tasting beans food drinks edible consumable", occasions: ["Birthday", "Thank you"],
    reason: "A few small roasts give them an easy way to try different beans and find a favorite.",
    caveat: "Choose whole bean or ground to match how they brew.",
  },
  {
    name: "Insulated picnic backpack", category: "Outdoors", price: 64,
    tags: "outdoors picnic picnics hiking travel camping nature", occasions: ["Birthday", "Just because"],
    reason: "Keeps snacks and drinks together for day hikes and park lunches.",
    caveat: "Check the capacity if they usually pack for a group.",
  },
  {
    name: "Windowsill herb garden kit", category: "Home & garden", price: 28,
    tags: "garden gardening plant plants herbs cooking kitchen housewarming seedlings", occasions: ["Housewarming"],
    reason: "Gives them fresh herbs to grow even if they only have a sunny windowsill.",
    caveat: "Seedlings need regular light and watering.",
  },
  {
    name: "Pocket watercolor set", category: "Creative", price: 32,
    tags: "painting paint watercolor art arts crafts creative drawing sketching travel hobby", occasions: ["Thank you", "Birthday"],
    reason: "Packs down small enough to bring along for a quick sketch outside or on a trip.",
    caveat: "Check whether watercolor paper and a brush are included.",
  },
  {
    name: "Dark chocolate truffle tasting box", category: "Food & drink", price: 38, hasCatalogPhoto: false,
    tags: "dark chocolate truffles tasting flights cacao sampler", occasions: ["Christmas"],
    reason: "Nine dark chocolate truffles and a tasting guide give your friend a few flavors to compare.",
    caveat: "Check the shipping fee and arrival date before ordering.",
  },
  {
    name: "Mini desktop curling set", category: "Games", price: 22, hasCatalogPhoto: false,
    tags: "party games desk puzzles group activity tabletop shuffleboard", occasions: ["White Elephant"],
    reason: "Turns a break-room table into a two-minute curling rink.",
    caveat: "Needs a flat table and enough space to roll out the mat.",
  },
  {
    name: "Pocket escape-room puzzle tin", category: "Puzzles", price: 18, hasCatalogPhoto: false,
    tags: "party games desk puzzles group activity riddles", occasions: ["White Elephant", "Secret Santa"],
    reason: "A few miniature puzzles are easy to pass around during the exchange.",
    caveat: "Check whether the clues are reusable if they plan to pass it on.",
  },
  {
    name: "Chili crisp tasting trio", category: "Food & drink", price: 19, hasCatalogPhoto: false,
    tags: "spicy snacks tasting kits chili crisp sampler cooking", occasions: ["Secret Santa", "Christmas"],
    reason: "Three small jars let a coworker try different levels of crunch and heat.",
    caveat: "Check the ingredients for sesame, peanuts, or other allergens.",
  },
  {
    name: "Dinner-party mystery game", category: "Games", price: 38, hasCatalogPhoto: false,
    tags: "party games puzzles group activity detective dinner", occasions: ["White Elephant"],
    reason: "Gives the recipient a ready-made game night with roles and clues for friends.",
    caveat: "Check the minimum player count and how much time a game takes.",
  },
  {
    name: "Fold-flat tabletop shuffleboard", category: "Games", price: 68, hasCatalogPhoto: false,
    tags: "party games desk puzzles group activity tabletop", occasions: ["White Elephant"],
    reason: "Packs away between gatherings and comes out when people want a quick tournament.",
    caveat: "Measure the table before choosing a board size.",
  },
  {
    name: "Desktop ring toss", category: "Games", price: 21, hasCatalogPhoto: false,
    tags: "party games desk break room activity tabletop", occasions: ["White Elephant", "Secret Santa"],
    reason: "A compact game coworkers can set up and play in minutes.",
    caveat: "Allow a little room to stand back from the table.",
  },
  {
    name: "Folding trail seat pad", category: "Outdoors", price: 18, hasCatalogPhoto: false,
    tags: "outdoors picnic picnics hiking camping foam travel", occasions: ["Birthday", "Just because"],
    reason: "Makes a trail break or picnic more comfortable and slips into a daypack.",
    caveat: "Check the folded size if it needs to fit in a small bag.",
  },
  {
    name: "Pocket sketchbook and pencil", category: "Creative", price: 15, hasCatalogPhoto: false,
    tags: "arts crafts painting paper watercolor drawing travel sketching", occasions: ["Thank you", "Birthday"],
    reason: "Gives them a small place to capture ideas on walks or while traveling.",
    caveat: "Check the paper weight for wet washes.",
  },
  {
    name: "Watercolor postcard kit", category: "Creative", price: 24, hasCatalogPhoto: false,
    tags: "arts crafts watercolor painting postcard paper drawing", occasions: ["Thank you", "Birthday"],
    reason: "A small set of paints and postcard paper turns a painting session into mail for a friend.",
    caveat: "Check whether a water brush is included.",
  },
  {
    name: "Single-origin dark chocolate trio", category: "Food & drink", price: 27, hasCatalogPhoto: false,
    tags: "dark chocolate tasting cacao sampler beans bars", occasions: ["Christmas"],
    reason: "Three small bars and tasting notes make it easy to compare how cacao tastes by origin.",
    caveat: "Check the ingredients and whether the chocolate needs insulated shipping.",
  },
  {
    name: "Dark drinking chocolate kit", category: "Food & drink", price: 24, hasCatalogPhoto: false,
    tags: "dark chocolate drinks tasting cacao cocoa sampler", occasions: ["Christmas", "Holiday"],
    reason: "A cozy alternative to a box of truffles, with dark chocolate flakes for making hot chocolate.",
    caveat: "Check the ingredients and the preparation instructions.",
  },
  {
    name: "Coffee and tea sampler", category: "Food & drink", price: 22, hasCatalogPhoto: false,
    tags: "coffee tea brewing tasting drinks sampler", occasions: ["Secret Santa", "Christmas"],
    reason: "Small portions give the recipient a few warm drinks to try.",
    caveat: "Check whether their coffee setup works with the grind.",
  },
  {
    name: "Kitchen herb seed kit", category: "Home & garden", price: 16, hasCatalogPhoto: false,
    tags: "gardening plants kitchen herbs cooking baking seedlings", occasions: ["Housewarming", "Christmas"],
    reason: "Basil and chive seeds give a cook or gardener a small project for a sunny windowsill.",
    caveat: "Check whether pots and potting mix are included.",
  },
  {
    name: "Pocket trivia deck", category: "Games", price: 13, hasCatalogPhoto: false,
    tags: "party games puzzles trivia desk group activity", occasions: ["White Elephant", "Secret Santa"],
    reason: "A round fits between gift swaps and the cards are easy to bring to another gathering.",
    caveat: "Choose a general-interest deck for a group with mixed interests.",
  },
  {
    name: "Coffee scale with timer", category: "Coffee", price: 26, hasCatalogPhoto: false,
    tags: "coffee brewing mornings kitchen scale barista pour over", occasions: ["Christmas", "Birthday"],
    reason: "Lets a home brewer weigh the grounds and time the pour on one compact scale.",
    caveat: "Check whether batteries or a charging cable are included.",
  },
  {
    name: "Cold-brew pitcher", category: "Coffee", price: 32, hasCatalogPhoto: false,
    tags: "coffee cold brew drinks brewing kitchen fridge", occasions: ["Christmas", "Housewarming"],
    reason: "A reusable filter makes it easy to steep a batch overnight for the next few mornings.",
    caveat: "Compare the pitcher height with the recipient’s fridge shelves.",
  },
  {
    name: "Packable picnic blanket", category: "Outdoors", price: 35, hasCatalogPhoto: false,
    tags: "outdoors picnic picnics hiking park camping compact blanket", occasions: ["Birthday", "Just because"],
    reason: "Packs into a small pouch and gives a picnic lunch a clean place to land.",
    caveat: "Check the open size if it needs to seat more than two.",
  },
  {
    name: "Reusable trail snack pouch", category: "Outdoors", price: 16, hasCatalogPhoto: false,
    tags: "outdoors hiking picnic travel snacks packing camp food", occasions: ["Just because", "Thank you"],
    reason: "Clips to a daypack so they can reach an afternoon snack without unpacking lunch.",
    caveat: "Check how the lining should be washed.",
  },
  {
    name: "Nature sketch prompt cards", category: "Creative", price: 12, hasCatalogPhoto: false,
    tags: "arts crafts nature sketching painting watercolor drawing outdoors", occasions: ["Thank you", "Just because"],
    reason: "Short drawing prompts offer a new idea for a sketchbook session or a walk outdoors.",
    caveat: "The cards work with drawing supplies they already own.",
  },
  {
    name: "Watercolor pencil set", category: "Creative", price: 21, hasCatalogPhoto: false,
    tags: "arts crafts painting watercolor pencil drawing sketching", occasions: ["Thank you", "Birthday"],
    reason: "They can sketch dry or add water to turn the colors into a wash.",
    caveat: "Use heavier paper if they plan to add water.",
  },
  {
    name: "Dark chocolate bark sampler", category: "Food & drink", price: 21, hasCatalogPhoto: false,
    tags: "dark chocolate cocoa bark cacao tasting snacks", occasions: ["Christmas", "Holiday"],
    reason: "A few varieties let the recipient compare crunchy, salty, and fruit-topped bark.",
    caveat: "Check the sampler for nuts and other allergens.",
  },
  {
    name: "Dark chocolate orange peels", category: "Food & drink", price: 19, hasCatalogPhoto: false,
    tags: "dark chocolate citrus orange fruit cocoa tasting cacao", occasions: ["Christmas", "Holiday"],
    reason: "Candied orange adds a bright citrus flavor to the dark chocolate.",
    caveat: "Check whether the recipient likes candied citrus before choosing it.",
  },
];

export const sampleImage = (name) => catalog.findIndex((gift) => gift.name === name && gift.hasCatalogPhoto !== false);
const words = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
const interestStopWords = ["and", "or", "with", "for", "the", "a", "an"];

export function runSample(brief, shortlist) {
  const interests = words(brief.interests);
  for (const word of interestStopWords) interests.delete(word);
  const exclusions = brief.exclude.toLowerCase().split(/[,;\n]/).map((term) => term.trim()).filter(Boolean);
  const candidates = shortlist ? shortlist.map((name) => catalog.find((gift) => name === gift.name)) : catalog;
  const ranked = candidates
    .filter((gift) => brief.budget === null || gift.price <= brief.budget)
    .filter((gift) => !exclusions.some((term) => `${gift.name} ${gift.tags} ${gift.category}`.toLowerCase().includes(term)))
    .map((gift, index) => {
      const terms = words(`${gift.tags} ${gift.name} ${gift.category}`);
      const matches = [...interests].filter((term) => terms.has(term)).length;
      const score = shortlist ? -index : matches * 2 + Number(gift.occasions.includes(brief.occasion));
      return { gift, matches, score };
    })
    .sort((a, b) => b.score - a.score);
  const matches = shortlist || !interests.size ? ranked : ranked.filter((entry) => entry.matches > 0);
  const showAlternatives = !matches.length && ranked.length > 0;
  const gifts = (showAlternatives ? ranked : matches)
    .map(({ gift: { name, category, price, reason, caveat } }) => ({
      name, category, price, reason, caveat, merchant: null, url: null,
    }));

  const notes = ["Illustrative products and prices from the sample catalog."];
  if (brief.neededBy) notes.push("The sample catalog has no delivery estimates.");
  return {
    version: 1, mode: "sample", brief, checkedOn: null, gifts: shortlistGifts(gifts, brief),
    ...(showAlternatives && { discovery: "No close interest matches. These sample ideas fit your budget and exclusions." }),
    notes,
  };
}
