import { examples, runSample } from "./sample.js";

export const demoScenarios = [
  {
    id: "white-elephant",
    title: "White Elephant under $25",
    brief: examples.whiteElephant,
    shortlist: ["Mini desktop curling set", "Pocket escape-room puzzle tin", "Desktop ring toss"],
    rejected: { "Tabletop skee-ball set": "$7 shipping puts the $24 set over budget." },
    turns: [
      {
        scouts: [
          { name: "Party Game Scout", persona: "Quick group game researcher", focus: "Find a gift people can open and play at the exchange." },
          { name: "Puzzle Scout", persona: "Pocket puzzle specialist", focus: "Find a small gift that suits an unknown recipient." },
        ],
        findings: [
          { names: ["Tabletop skee-ball set"], note: "The skee-ball set lists at $24, but shipping is $7." },
          { names: ["Pocket escape-room puzzle tin"], note: "The $18 tin has a few clues people can solve together." },
        ],
        review: "Keep the puzzle tin. Find a playable desk game that leaves room for shipping.",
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
        review: "Shortlist the curling set, puzzle tin, and ring toss. All three can be played at the exchange. Check final delivery costs.",
      },
    ],
  },
  {
    id: "coffee",
    title: "Coffee under $75",
    brief: examples.coffee,
    shortlist: ["Pour-over coffee set", "Insulated travel mug", "Specialty coffee tasting flight"],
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
          { names: ["Insulated travel mug"], note: "Following the reviewer’s budget feedback, I’m replacing the grinder with a $34 travel mug." },
          { names: [], note: "The tasting flight already covers a consumable gift. I’ll leave it on the shortlist." },
        ],
        review: "The travel mug fits the budget too. Keep the set, mug, and tasting flight as three individual gift options.",
      },
    ],
  },
  {
    id: "outdoors",
    title: "Outdoor gifts under $70",
    brief: examples.outdoors,
    shortlist: ["Insulated picnic backpack", "Insulated travel mug", "Folding trail seat pad"],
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
          { names: ["Insulated picnic backpack"], note: "The same backpack has room for lunch and two drinks." },
          { names: ["Folding trail seat pad"], note: "The backpack solves the packing problem. I also found an $18 folding seat pad for rest stops." },
        ],
        review: "Shortlist the hands-free backpack, travel mug, and folding seat pad as separate options under $70.",
      },
    ],
  },
  {
    id: "creative",
    title: "Creative gifts under $35",
    brief: examples.creative,
    shortlist: ["Pocket watercolor set", "Watercolor postcard kit", "Pocket sketchbook and pencil"],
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
          { names: ["Pocket watercolor set", "Pocket sketchbook and pencil"], note: "The $32 pocket set covers watercolor. The $15 sketchbook and pencil are ready for quick sketches on their own." },
          { names: ["Watercolor postcard kit"], note: "The $24 postcard kit has both paints and paper. They can send the finished paintings to friends." },
        ],
        review: "Shortlist the pocket watercolor set for painting, the postcard kit for a project, and the sketchbook for quick drawings.",
      },
    ],
  },
  {
    id: "chocolate",
    title: "Chocolate under $55",
    brief: examples.chocolate,
    shortlist: ["Dark chocolate truffle tasting box", "Single-origin dark chocolate trio", "Dark drinking chocolate kit"],
    rejected: {
      "Six-bar tasting set": "The $80 list price exceeds the $55 budget.",
      "Dark chocolate truffle assortment": "The $50 assortment was sold out in the recorded run.",
    },
    turns: [
      {
        scouts: [
          { name: "Bean-to-Bar Scout", persona: "Craft chocolate curator", focus: "Find a dark chocolate tasting flight." },
          { name: "Truffle Scout", persona: "Chocolate gift specialist", focus: "Check boxed truffle assortments." },
        ],
        findings: [
          { names: ["Six-bar tasting set"], note: "The six-bar set has a tasting guide, but the retailer lists it at $80." },
          { names: ["Dark chocolate truffle assortment"], note: "The $50 assortment fits the brief, but its retailer page shows it is sold out." },
        ],
        review: "Neither lead works. Look for a smaller dark chocolate box that leaves room for shipping.",
      },
      {
        scouts: [
          { name: "Small Box Scout", persona: "Gift size and value researcher", focus: "Use the reviewer's feedback to check smaller assortments." },
          { name: "Tasting Guide Scout", persona: "Guided tasting specialist", focus: "Check whether a lower-priced box still works as a tasting gift." },
        ],
        findings: [
          { names: ["Dark chocolate truffle tasting box", "Dark drinking chocolate kit"], note: "The $38 truffle box leaves $17 for shipping. The $24 drinking chocolate kit is an option for someone who likes cocoa." },
          { names: ["Dark chocolate truffle tasting box", "Single-origin dark chocolate trio"], note: "The truffle box has a guide. The $27 single-origin trio also has notes for comparing three bars." },
        ],
        review: "Shortlist the $38 truffle tasting box, the $27 bar trio, and the $24 drinking chocolate kit. Confirm shipping and arrival dates before buying.",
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
