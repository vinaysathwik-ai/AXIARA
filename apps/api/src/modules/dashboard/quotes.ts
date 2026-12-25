import type { QuoteDTO } from "@recallx/shared";

const LEARNING_QUOTES: QuoteDTO[] = [
  {
    text: "Learning is not attained by chance, it must be sought for with ardor and attended to with diligence.",
    author: "Abigail Adams",
  },
  {
    text: "I hear and I forget. I see and I remember. I do and I understand.",
    author: "Confucius",
  },
  {
    text: "The capacity to learn is a gift; the ability to learn is a skill; the willingness to learn is a choice.",
    author: "Brian Herbert",
  },
  {
    text: "If you can't explain it simply, you don't understand it well enough.",
    author: "Richard Feynman",
  },
  {
    text: "Live as if you were to die tomorrow. Learn as if you were to live forever.",
    author: "Mahatma Gandhi",
  },
  {
    text: "Education is not the filling of a pail, but the lighting of a fire.",
    author: "William Butler Yeats",
  },
  {
    text: "Wisdom is not a product of schooling but of the lifelong attempt to acquire it.",
    author: "Albert Einstein",
  },
  {
    text: "An investment in knowledge pays the best interest.",
    author: "Benjamin Franklin",
  },
  {
    text: "Small, consistent understanding compounds faster than frantic memorization.",
    author: "RecallX",
  },
  {
    text: "Writing a concept in your own words is the clearest proof that you own it.",
    author: "RecallX",
  },
];

export function pickRandomQuote(): QuoteDTO {
  const index = Math.floor(Math.random() * LEARNING_QUOTES.length);
  return LEARNING_QUOTES[index]!;
}

export function buildGreeting(name: string, now = new Date()): string {
  const hour = now.getHours();
  const firstName = name.trim().split(/\s+/)[0] || "Learner";
  if (hour < 12) return `Good morning, ${firstName}`;
  if (hour < 17) return `Good afternoon, ${firstName}`;
  return `Good evening, ${firstName}`;
}
