import { examples, runSample } from "./sample.js";

export const demoScenarios = [
  {
    id: "white-elephant",
    title: "White Elephant under $25",
    brief: examples.whiteElephant,
    shortlist: ["Mini desktop curling set", "Pocket escape-room puzzle tin", "Desktop ring toss", "Pocket trivia deck", "Chili crisp tasting trio"],
    rejected: { "Tabletop skee-ball set": "$7 shipping puts the $24 set over budget." },
    turns: [
      {
        scouts: [
          { name: "Party Game Scout", persona: "Quick group game researcher", focus: "Find a gift people can open and play at the exchange." },
          { name: "Small Gift Scout", persona: "Gift exchange specialist", focus: "Find small gifts that suit someone whose interests we don’t know." },
        ],
        findings: [
          { names: ["Tabletop skee-ball set", "Pocket trivia deck"], note: "The skee-ball set is $31 with shipping. A $13 trivia deck also gets the group playing." },
          { names: ["Pocket escape-room puzzle tin", "Chili crisp tasting trio"], note: "The $18 puzzle tin is a group activity. The $19 chili crisp trio gives people a food option." },
        ],
        review: "Keep the puzzle tin, trivia deck, and tasting trio. Drop skee-ball and look for desk games with room for shipping.",
      },
      {
        scouts: [
          { name: "Desk Game Scout", persona: "Compact game specialist", focus: "Find a group game small enough to play at work." },
          { name: "Setup Scout", persona: "Game setup reviewer", focus: "Check whether the game needs batteries, extra equipment, or a large table." },
        ],
        findings: [
          { names: ["Mini desktop curling set"], note: "The $22 curling set includes a roll-up mat and requires no batteries." },
          { names: ["Desktop ring toss"], note: "The $21 ring toss sets up on a desk and needs no batteries." },
        ],
        review: "Keep the four games for a group that wants to play at the exchange, plus the chili crisp trio for a food gift. Check delivery costs.",
      },
    ],
  },
  {
    id: "coffee",
    title: "Coffee under $75",
    brief: examples.coffee,
    shortlist: ["Pour-over coffee set", "Insulated travel mug", "Specialty coffee tasting flight", "Coffee scale with timer", "Cold-brew pitcher"],
    rejected: { "Burr grinder": "The $72 grinder reaches $84 with shipping." },
    turns: [
      {
        scouts: [
          { name: "Brewing Scout", persona: "Home coffee specialist", focus: "Look for tools for slow mornings." },
          { name: "Tasting Scout", persona: "Specialty coffee sampler", focus: "Look for a gift that will be used up." },
        ],
        findings: [
          { names: ["Pour-over coffee set", "Burr grinder"], note: "Found a $48 pour-over set and a $72 burr grinder." },
          { names: ["Specialty coffee tasting flight"], note: "The $29 tasting flight gives them a few roasts to try." },
        ],
        review: "The pour-over set and tasting flight each fit the budget. The grinder reaches $84 with shipping. Find a practical replacement.",
      },
      {
        scouts: [
          { name: "Value Scout", persona: "Budget alternatives researcher", focus: "Replace the over-budget grinder with a more affordable option." },
          { name: "Pairing Scout", persona: "Gift assortment specialist", focus: "Check whether a new pick fills a gap in the shortlist." },
        ],
        findings: [
          { names: ["Insulated travel mug", "Coffee scale with timer"], note: "A $34 travel mug and $26 coffee scale both cost less than the grinder." },
          { names: ["Cold-brew pitcher"], note: "The flight covers tasting. A $32 pitcher adds an option for brewing a batch overnight." },
        ],
        review: "Keep the pour-over set, mug, tasting flight, scale, and cold-brew pitcher. Each works as an individual gift.",
      },
    ],
  },
  {
    id: "outdoors",
    title: "Outdoor gifts under $70",
    brief: examples.outdoors,
    shortlist: ["Insulated picnic backpack", "Insulated travel mug", "Packable picnic blanket", "Folding trail seat pad", "Reusable trail snack pouch"],
    rejected: { "Hard-sided cooler": "The cooler is bulky to carry and reaches $80 with shipping." },
    turns: [
      {
        scouts: [
          { name: "Trail Scout", persona: "Day-hike gear specialist", focus: "Find gifts useful on a short hike." },
          { name: "Picnic Scout", persona: "Outdoor dining specialist", focus: "Look for an easy way to carry food." },
          { name: "Packing Scout", persona: "Compact gear researcher", focus: "Check how much space each option takes." },
        ],
        findings: [
          { names: ["Insulated travel mug"], note: "The $34 travel mug works for a morning on the trail." },
          { names: ["Hard-sided cooler"], note: "Found a $68 cooler with room for a picnic lunch." },
          { names: ["Hard-sided cooler"], note: "This cooler is bulky for someone carrying lunch on foot." },
        ],
        review: "Keep the mug. The cooler is bulky, and its $12 shipping puts it over budget. Look for a lighter option.",
      },
      {
        scouts: [
          { name: "Hands-free Scout", persona: "Wearable gear specialist", focus: "Find an alternative to the cooler that leaves both hands free." },
          { name: "Capacity Scout", persona: "Bag capacity researcher", focus: "Check whether the lighter options fit lunch and drinks." },
          { name: "Comfort Scout", persona: "Carrying comfort specialist", focus: "Compare how the alternatives carry on a walk." },
        ],
        findings: [
          { names: ["Insulated picnic backpack"], note: "I found a $64 picnic backpack that leaves both hands free." },
          { names: ["Insulated picnic backpack", "Reusable trail snack pouch"], note: "The backpack fits lunch and two drinks. The $16 snack pouch clips to a daypack." },
          { names: ["Folding trail seat pad", "Packable picnic blanket"], note: "An $18 folding seat pad works for solo stops. A $35 picnic blanket gives two people room." },
        ],
        review: "The backpack is the closest fit for carrying lunch. Keep the mug, blanket, seat pad, and pouch as four smaller options.",
      },
    ],
  },
  {
    id: "creative",
    title: "Creative gifts under $35",
    brief: examples.creative,
    shortlist: ["Pocket watercolor set", "Watercolor postcard kit", "Pocket sketchbook and pencil", "Watercolor pencil set", "Nature sketch prompt cards"],
    rejected: {
      "Watercolor brush set": "They would need to buy paint separately.",
      "Large acrylic starter kit": "Acrylics are a different medium from the recipient’s preferred watercolor.",
    },
    turns: [
      {
        scouts: [
          { name: "Art Supply Scout", persona: "Watercolor materials specialist", focus: "Find a compact gift for someone who paints." },
          { name: "Gift Fit Scout", persona: "Practical art gift researcher", focus: "Look for gifts they can use with supplies they already own." },
        ],
        findings: [
          { names: ["Watercolor brush set"], note: "The $28 brush set looks useful for a painter." },
          { names: ["Large acrylic starter kit"], note: "I found a $34 kit, though acrylics are a different medium." },
        ],
        review: "The brushes need extra paint to make a complete gift. The acrylic kit strays from the brief. Look for a self-contained watercolor set.",
      },
      {
        scouts: [
          { name: "Travel Paint Scout", persona: "Field sketching specialist", focus: "Find a self-contained watercolor set that packs easily." },
          { name: "Kit Contents Scout", persona: "Art kit completeness researcher", focus: "Check what the set includes and what they need to supply." },
        ],
        findings: [
          { names: ["Pocket watercolor set", "Pocket sketchbook and pencil", "Watercolor pencil set"], note: "The pocket paints are $32, the sketchbook and pencil $15, and the watercolor pencils $21. All travel easily." },
          { names: ["Watercolor postcard kit", "Nature sketch prompt cards"], note: "The $24 postcards include paint and paper. The $12 nature prompts give them ideas for using the supplies they own." },
        ],
        review: "Lead with the pocket watercolor set. Keep the postcard kit, sketchbook, watercolor pencils, and nature prompts for different ways to make something.",
      },
    ],
  },
  {
    id: "chocolate",
    title: "Chocolate under $55",
    brief: examples.chocolate,
    shortlist: ["Dark chocolate truffle tasting box", "Single-origin dark chocolate trio", "Dark drinking chocolate kit", "Dark chocolate bark sampler", "Dark chocolate orange peels"],
    rejected: {
      "Six-bar tasting set": "The $80 list price exceeds the $55 budget.",
      "Dark chocolate truffle assortment": "The $50 assortment was sold out in the recorded run.",
    },
    turns: [
      {
        scouts: [
          { name: "Bean-to-Bar Scout", persona: "Craft chocolate curator", focus: "Find a dark chocolate tasting flight." },
          { name: "Truffle Scout", persona: "Chocolate gift specialist", focus: "Check boxed truffle assortments." },
          { name: "Shipping Scout", persona: "Delivered-cost researcher", focus: "Check how much of the $55 budget is left for shipping." },
        ],
        findings: [
          { names: ["Six-bar tasting set"], note: "The six-bar set has a tasting guide, but the retailer lists it at $80." },
          { names: ["Dark chocolate truffle assortment"], note: "The $50 assortment fits the brief, but its retailer page shows it is sold out." },
          { names: ["Dark chocolate truffle assortment"], note: "Even if the $50 box comes back in stock, it leaves only $5 for shipping. A smaller box would give us more room." },
        ],
        review: "Neither lead works. Look for a smaller dark chocolate box that leaves room for shipping.",
      },
      {
        scouts: [
          { name: "Small Box Scout", persona: "Gift size and value researcher", focus: "Use the reviewer's feedback to check smaller assortments." },
          { name: "Tasting Guide Scout", persona: "Guided tasting specialist", focus: "Find a lower-priced sampler with tasting notes." },
          { name: "Pairing Scout", persona: "Flavor pairing specialist", focus: "Find dark chocolate gifts with different flavors and textures." },
        ],
        findings: [
          { names: ["Dark chocolate truffle tasting box", "Dark drinking chocolate kit"], note: "The $38 truffle box leaves $17 for shipping. The $24 drinking chocolate kit leaves even more room." },
          { names: ["Single-origin dark chocolate trio"], note: "The $27 single-origin trio comes with notes for tasting three different bars." },
          { names: ["Dark chocolate bark sampler", "Dark chocolate orange peels"], note: "The $21 bark sampler adds crunch, and the $19 candied orange peels offer a citrus pairing." },
        ],
        review: "Lead with the $38 truffle box. Keep the bar trio, drinking chocolate, bark, and orange peels as lower-cost options. Confirm shipping and arrival dates before buying.",
      },
    ],
  },
];

export function createDemoRun(scenario) {
  const report = runSample(scenario.brief, scenario.shortlist);
  report.leads = Object.entries(scenario.rejected).map(([name, review]) => ({
    name, review, merchant: null, url: null, fromShopping: false,
  }));
  const reviewer = {
    id: "review", name: "Gift Reviewer", persona: "Retail and budget specialist",
    focus: "Check the fit and total cost, then share feedback for the next turn.",
  };
  const researchTurns = scenario.turns.length;
  const event = (kind, role, turn, extra = {}) => ({ kind, roleId: role.id, role: role.name, turn, ...extra });
  const post = (role, turn, text, type) => ({
    kind: "board-post", message: { author: role.name, roleId: role.id, turn, text, type },
  });
  const events = [];

  for (const [index, { scouts: roles, findings, review }] of scenario.turns.entries()) {
    const turn = index + 1;
    const scouts = roles.map((role, slot) => ({ ...role, id: `scout-${turn}-${slot + 1}` }));
    const candidates = new Map();
    const assignments = turn === 1 ? [...scouts, reviewer] : scouts;
    events.push(
      { kind: "planning-start", turn, researchTurns },
      { kind: "team-plan", scouts, reviewer, turn, researchTurns, planned: true },
      ...assignments.map((role) => post(role, turn, `${role.persona} · ${role.focus}`, "assignment")),
      { kind: "turn-start", turn, researchTurns },
      ...scouts.map((role) => event("scout-start", role, turn)),
    );
    for (const [scoutIndex, { names, note }] of findings.entries()) {
      const scout = scouts[scoutIndex];
      const leads = names.map((name) => {
        if (!candidates.has(name)) candidates.set(name, { name, scouts: [] });
        const candidate = candidates.get(name);
        candidate.scouts.push({ role: scout.name, roleId: scout.id });
        return candidate;
      });
      events.push(post(scout, turn, note, "highlight"), event("scout-handoff", scout, turn, { candidates: leads }));
    }
    events.push(
      event("review-start", reviewer, turn, { candidates: [...candidates.values()] }),
      post(reviewer, turn, review, "decision"),
      event("review-complete", reviewer, turn),
      { kind: "turn-complete", turn, researchTurns },
    );
  }
  return { events, report };
}
