import { expect, test } from "bun:test";
import { namesAWork } from "./names-a-work";

test.each([
  "Interstellar (2014) 🚀",
  "Le film « L'Invitation » est une pépite",
  "Have you seen “The Invite”?",
  "🎬 Kraken, en salles mercredi",
  "Top 3 :\n1. Awake\n2. Due Date\n3. Marriage Story",
  "1️⃣ Dune\n2️⃣ Heat",
  "Movie: Parasite",
  "Série : Dark",
])("%p is worth asking about", (caption) => {
  expect(namesAWork(caption)).toBe(true);
});

test.each([
  "tu as du choix sur Netflix 🍿 t’es dans quel mood ?",
  "Add these to your watchlist ASAP!",
  "POV: you found the best thriller ever #movie #netflix",
  "50000 abonnés, merci",
  "",
])("%p is not: the video is watched at once", (caption) => {
  expect(namesAWork(caption)).toBe(false);
});
