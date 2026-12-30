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
  { text: "Brevity is the soul of wit.", source: "William Shakespeare, Hamlet" },
  { text: "To be, or not to be, that is the question.", source: "William Shakespeare, Hamlet" },
  {
    text: "The course of true love never did run smooth.",
    source: "William Shakespeare, A Midsummer Night's Dream",
  },
  { text: "If music be the food of love, play on.", source: "William Shakespeare, Twelfth Night" },
  {
    text: "Some are born great, some achieve greatness, and some have greatness thrust upon them.",
    source: "William Shakespeare, Twelfth Night",
  },
  { text: "Hope is the thing with feathers that perches in the soul.", source: "Emily Dickinson" },
  { text: "There is no frigate like a book to take us lands away.", source: "Emily Dickinson" },
  { text: "Reader, I married him.", source: "Charlotte Brontë, Jane Eyre" },
  {
    text: "I am no bird; and no net ensnares me: I am a free human being with an independent will.",
    source: "Charlotte Brontë, Jane Eyre",
  },
  {
    text: "The mass of men lead lives of quiet desperation.",
    source: "Henry David Thoreau, Walden",
  },
  {
    text: "A foolish consistency is the hobgoblin of little minds.",
    source: "Ralph Waldo Emerson, Self-Reliance",
  },
  {
    text: "We are all in the gutter, but some of us are looking at the stars.",
    source: "Oscar Wilde, Lady Windermere's Fan",
  },
  {
    text: "I can resist everything except temptation.",
    source: "Oscar Wilde, Lady Windermere's Fan",
  },
  {
    text: "The truth is rarely pure and never simple.",
    source: "Oscar Wilde, The Importance of Being Earnest",
  },
  {
    text: "It is not down in any map; true places never are.",
    source: "Herman Melville, Moby-Dick",
  },
  {
    text: "Beware; for I am fearless, and therefore powerful.",
    source: "Mary Shelley, Frankenstein",
  },
  {
    text: "Come, Watson, come! The game is afoot.",
    source: "Arthur Conan Doyle, The Adventure of the Abbey Grange",
  },
  {
    text: "There was no possibility of taking a walk that day. We had been wandering, indeed, in the leafless shrubbery an hour in the morning.",
    source: "Charlotte Brontë, Jane Eyre",
  },
  {
    text: "All the world's a stage, and all the men and women merely players; they have their exits and their entrances, and one man in his time plays many parts.",
    source: "William Shakespeare, As You Like It",
  },
  {
    text: "Tomorrow, and tomorrow, and tomorrow, creeps in this petty pace from day to day, to the last syllable of recorded time.",
    source: "William Shakespeare, Macbeth",
  },
  {
    text: "Shall I compare thee to a summer's day? Thou art more lovely and more temperate. Rough winds do shake the darling buds of May, and summer's lease hath all too short a date.",
    source: "William Shakespeare, Sonnet 18",
  },
  {
    text: "How often have I said to you that when you have eliminated the impossible, whatever remains, however improbable, must be the truth?",
    source: "Arthur Conan Doyle, The Sign of the Four",
  },
  {
    text: "In the year 1878 I took my degree of Doctor of Medicine of the University of London, and proceeded to Netley to go through the course prescribed for surgeons in the army.",
    source: "Arthur Conan Doyle, A Study in Scarlet",
  },
  {
    text: "I went to the woods because I wished to live deliberately, to front only the essential facts of life, and see if I could not learn what it had to teach.",
    source: "Henry David Thoreau, Walden",
  },
  {
    text: "If you have built castles in the air, your work need not be lost; that is where they should be. Now put the foundations under them.",
    source: "Henry David Thoreau, Walden",
  },
  {
    text: "Believe me, my young friend, there is nothing, absolutely nothing, half so much worth doing as simply messing about in boats.",
    source: "Kenneth Grahame, The Wind in the Willows",
  },
  {
    text: "You don't know about me without you have read a book by the name of The Adventures of Tom Sawyer; but that ain't no matter.",
    source: "Mark Twain, Adventures of Huckleberry Finn",
  },
  {
    text: "It was a dark and stormy night; the rain fell in torrents, except at occasional intervals, when it was checked by a violent gust of wind which swept up the streets.",
    source: "Edward Bulwer-Lytton, Paul Clifford",
  },
  {
    text: "Marley was dead: to begin with. There is no doubt whatever about that. The register of his burial was signed by the clergyman, the clerk, the undertaker, and the chief mourner.",
    source: "Charles Dickens, A Christmas Carol",
  },
  {
    text: "You will rejoice to hear that no disaster has accompanied the commencement of an enterprise which you have regarded with such evil forebodings.",
    source: "Mary Shelley, Frankenstein",
  },
  {
    text: "Christmas won't be Christmas without any presents, grumbled Jo, lying on the rug. It's so dreadful to be poor! sighed Meg, looking down at her old dress.",
    source: "Louisa May Alcott, Little Women",
  },
  {
    text: "The Time Traveller, for so it will be convenient to speak of him, was expounding a recondite matter to us.",
    source: "H. G. Wells, The Time Machine",
  },
  {
    text: "The Mole had been working very hard all the morning, spring-cleaning his little home. First with brooms, then with dusters; then on ladders and steps and chairs, with a brush and a pail of whitewash; till he had dust in his throat and eyes.",
    source: "Kenneth Grahame, The Wind in the Willows",
  },
  {
    text: "No one would have believed in the last years of the nineteenth century that this world was being watched keenly and closely by intelligences greater than man's and yet as mortal as his own.",
    source: "H. G. Wells, The War of the Worlds",
  },
  {
    text: "To Sherlock Holmes she is always the woman. I have seldom heard him mention her under any other name. In his eyes she eclipses and predominates the whole of her sex. It was not that he felt any emotion akin to love for Irene Adler.",
    source: "Arthur Conan Doyle, A Scandal in Bohemia",
  },
  {
    text: "Dorothy lived in the midst of the great Kansas prairies, with Uncle Henry, who was a farmer, and Aunt Em, who was the farmer's wife. Their house was small, for the lumber to build it had to be carried by wagon many miles.",
    source: "L. Frank Baum, The Wonderful Wizard of Oz",
  },
  {
    text: "All children, except one, grow up. They soon know that they will grow up, and the way Wendy knew was this. One day when she was two years old she was playing in a garden, and she plucked another flower and ran with it to her mother.",
    source: "J. M. Barrie, Peter Pan",
  },
  {
    text: "Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal. Now we are engaged in a great civil war, testing whether that nation, or any nation so conceived and so dedicated, can long endure.",
    source: "Abraham Lincoln, Gettysburg Address",
  },
  {
    text: "The studio was filled with the rich odour of roses, and when the light summer wind stirred amidst the trees of the garden, there came through the open door the heavy scent of the lilac, or the more delicate perfume of the pink-flowering thorn.",
    source: "Oscar Wilde, The Picture of Dorian Gray",
  },
  {
    text: "It is not the critic who counts; not the man who points out how the strong man stumbles, or where the doer of deeds could have done them better. The credit belongs to the man who is actually in the arena, whose face is marred by dust and sweat and blood.",
    source: "Theodore Roosevelt, Citizenship in a Republic",
  },
  {
    text: "When Mary Lennox was sent to Misselthwaite Manor to live with her uncle everybody said she was the most disagreeable-looking child ever seen. It was true, too. She had a little thin face and a little thin body, thin light hair and a sour expression.",
    source: "Frances Hodgson Burnett, The Secret Garden",
  },
  {
    text: "Once upon a midnight dreary, while I pondered, weak and weary, over many a quaint and curious volume of forgotten lore, while I nodded, nearly napping, suddenly there came a tapping, as of some one gently rapping, rapping at my chamber door.",
    source: "Edgar Allan Poe, The Raven",
  },
  {
    text: "Buck did not read the newspapers, or he would have known that trouble was brewing, not alone for himself, but for every tide-water dog, strong of muscle and with warm, long hair, from Puget Sound to San Diego.",
    source: "Jack London, The Call of the Wild",
  },
];

export const QUOTE_LENGTH_RANGES = {
  short: [0, 100],
  medium: [101, 200],
  long: [201, Infinity],
} as const;
