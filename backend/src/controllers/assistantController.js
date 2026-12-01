import { CATEGORIES } from "../lib/catalog.js";
import { classify } from "../lib/classify.js";
import { answer, KB } from "../lib/knowledge.js";
import { parse } from "../middleware/errors.js";
import { schemas } from "../utils/validation.js";

export function ask(req, res) {
  const { message } = parse(schemas.ask, req.body);
  const hits = answer(message);
  const guess = classify({ title: message });
  const itemHint = guess.confidence > 0 ? { category: guess.category, label: CATEGORIES[guess.category].label } : null;

  if (!hits) {
    return res.json({
      found: false,
      answer: "I couldn't find that in the built-in guide. Try asking about pickups, prices, batteries, donations, QR tracking, rewards or choosing a recycler. For anything else, use the Contact page and the team will reply.",
      sources: [], actions: [{ label: "Contact the team", to: "/contact" }], itemHint,
    });
  }
  res.json({
    found: true,
    answer: hits[0].answer,
    sources: hits.map((h) => ({ id: h.id, title: h.title })),
    actions: hits[0].actions,
    related: hits.slice(1).map((h) => ({ id: h.id, title: h.title, answer: h.answer })),
    itemHint,
  });
}

export function topics(req, res) {
  res.json({ topics: KB.map((k) => ({ id: k.id, title: k.title })) });
}
