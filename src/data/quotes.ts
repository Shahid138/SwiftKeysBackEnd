export interface Quote {
  text: string;
  source: string;
}

/** Mostly public-domain literature and well-known sayings. */
export const QUOTES: Quote[] = [
  { text: "Simplicity is the soul of efficiency.", source: "Austin Freeman" },
  { text: "Well begun is half done.", source: "Aristotle" },
  { text: "The journey of a thousand miles begins with one step.", source: "Lao Tzu" },
  { text: "Whatever you are, be a good one.", source: "Abraham Lincoln" },
  { text: "Be yourself; everyone else is already taken.", source: "Oscar Wilde" },
  { text: "Knowledge is power.", source: "Francis Bacon" },
  {
    text: "Practice does not make perfect. Only perfect practice makes perfect.",
    source: "Vince Lombardi",
  },
  { text: "It does not matter how slowly you go as long as you do not stop.", source: "Confucius" },
  {
    text: "Life is like riding a bicycle. To keep your balance, you must keep moving.",
    source: "Albert Einstein",
  },
  {
    text: "In the middle of difficulty lies opportunity. Imagination is more important than knowledge, for knowledge is limited.",
    source: "Albert Einstein",
  },
  {
    text: "Two roads diverged in a wood, and I took the one less traveled by, and that has made all the difference.",
    source: "Robert Frost, The Road Not Taken",
  },
  {
    text: "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.",
    source: "Jane Austen, Pride and Prejudice",
  },
  {
    text: "All happy families are alike; each unhappy family is unhappy in its own way.",
    source: "Leo Tolstoy, Anna Karenina",
  },
  {
    text: "The only way to do great work is to love what you do. If you haven't found it yet, keep looking. Don't settle. As with all matters of the heart, you'll know when you find it.",
    source: "Steve Jobs",
  },
  {
    text: "Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse, and nothing particular to interest me on shore, I thought I would sail about a little and see the watery part of the world.",
    source: "Herman Melville, Moby-Dick",
  },
  {
    text: "It was the best of times, it was the worst of times, it was the age of wisdom, it was the age of foolishness, it was the epoch of belief, it was the epoch of incredulity, it was the season of Light, it was the season of Darkness, it was the spring of hope, it was the winter of despair.",
    source: "Charles Dickens, A Tale of Two Cities",
  },
  {
    text: "Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, and what is the use of a book, thought Alice, without pictures or conversations?",
    source: "Lewis Carroll, Alice's Adventures in Wonderland",
  },
  {
    text: "In my younger and more vulnerable years my father gave me some advice that I've been turning over in my mind ever since. Whenever you feel like criticizing anyone, he told me, just remember that all the people in this world haven't had the advantages that you've had.",
    source: "F. Scott Fitzgerald, The Great Gatsby",
  },
];

export const QUOTE_LENGTH_RANGES = {
  short: [0, 100],
  medium: [101, 200],
  long: [201, Infinity],
} as const;
