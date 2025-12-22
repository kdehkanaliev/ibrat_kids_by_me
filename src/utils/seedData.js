const mongoose = require("mongoose");
const path = require("path");
const Game = require("../models/Game");
require("dotenv").config({ path: path.join(__dirname, "../../.env") });

const sampleGames = [
  {
    type: "match_card",
    level: 1,
    difficulty: "easy",
    content: {
      pairs: [
        { id: 1, type: "image", value: "/images/cat.jpg" },
        { id: 2, type: "word", value: "CAT" },
        { id: 3, type: "image", value: "/images/dog.jpg" },
        { id: 4, type: "word", value: "DOG" },
      ],
    },
    correctAnswer: {
      matches: [
        [1, 2],
        [3, 4],
      ],
    },
    points: 10,
  },
  {
    type: "odd_one_out",
    level: 1,
    difficulty: "easy",
    content: {
      items: [
        { id: 1, value: "apple", image: "/images/apple.jpg" },
        { id: 2, value: "banana", image: "/images/banana.jpg" },
        { id: 3, value: "car", image: "/images/car.jpg" },
        { id: 4, value: "orange", image: "/images/orange.jpg" },
      ],
    },
    correctAnswer: {
      oddOneId: 3,
    },
    points: 15,
  },
  {
    type: "word_builder",
    level: 2,
    difficulty: "medium",
    content: {
      targetWord: "CAT",
      image: "/images/cat.jpg",
      letters: ["C", "A", "T", "D", "O", "G", "R"],
    },
    correctAnswer: {
      word: "CAT",
      order: ["C", "A", "T"],
    },
    points: 20,
  },
  {
    type: "color_match",
    level: 1,
    difficulty: "easy",
    content: {
      colors: [
        { id: 1, color: "#FF0000", name: "red" },
        { id: 2, color: "#00FF00", name: "green" },
      ],
      objects: [
        { id: "o1", image: "/images/apple.jpg" },
        { id: "o2", image: "/images/grass.jpg" },
      ],
    },
    correctAnswer: {
      matches: [
        [1, "o1"],
        [2, "o2"],
      ],
    },
    points: 10,
  },
  {
    type: "sort_it",
    level: 2,
    difficulty: "medium",
    content: {
      categories: [
        { id: "cat1", name: "Fruits" },
        { id: "cat2", name: "Vehicles" },
      ],
      items: [
        { id: 1, value: "apple", image: "/images/apple.jpg" },
        { id: 2, value: "car", image: "/images/car.jpg" },
        { id: 3, value: "banana", image: "/images/banana.jpg" },
        { id: 4, value: "bus", image: "/images/bus.jpg" },
      ],
    },
    correctAnswer: {
      cat1: [1, 3],
      cat2: [2, 4],
    },
    points: 25,
  },
  {
    type: "look_and_find",
    level: 1,
    difficulty: "easy",
    random: true,
    content: {
      categories: [{ id: "plov", text: "Plov", imageUrl: "/images/plov.jpg" }],
      options: [
        {
          id: "onion",
          text: "Onion",
          imageUrl: "/images/onion.jpg",
          order: 1,
        },
        {
          id: "rice",
          text: "Rice",
          imageUrl: "/images/rice.jpg",
          order: 2,
        },
        {
          id: "meat",
          text: "Meat",
          imageUrl: "/images/meat.jpg",
          order: 3,
        },
        {
          id: "carrot",
          text: "Carrot",
          imageUrl: "/images/carrot.jpg",
          order: 4,
        },
        {
          id: "apple",
          text: "Apple",
          imageUrl: "/images/apple.jpg",
          order: null,
        },
        {
          id: "banana",
          text: "Banana",
          imageUrl: "/images/banana.jpg",
          order: null,
        },
        {
          id: "fish",
          text: "Fish",
          imageUrl: "/images/fish.jpg",
          order: null,
        },
      ],
      instruction: "Select the ingredients used to make Plov",
    },
    correctAnswer: {
      answers: [
        {
          categoryId: "plov",
          optionIds: ["onion", "rice", "meat", "carrot"],
        },
      ],
    },
    feedback: {
      correctAudio: "/audio/feedback/correct.mp3",
      incorrectAudio: "/audio/feedback/incorrect.mp3",
      incorrectOptions: {
        apple: "/audio/feedback/not-in-plov.mp3",
        banana: "/audio/feedback/not-in-plov.mp3",
        fish: "/audio/feedback/not-in-plov.mp3",
      },
    },
    points: 20,
    timeLimit: 60,
  },
  {
    type: "look_and_find",
    level: 2,
    difficulty: "medium",
    random: true,
    content: {
      categories: [
        { id: "winter", text: "Winter" },
        { id: "summer", text: "Summer" },
      ],
      options: [
        { id: "december", text: "December" },
        { id: "january", text: "January" },
        { id: "february", text: "February" },
        { id: "june", text: "June" },
        { id: "july", text: "July" },
        { id: "august", text: "August" },
        { id: "march", text: "March" },
        { id: "september", text: "September" },
      ],
      instruction: "Match each month to its correct season",
    },
    correctAnswer: {
      answers: [
        {
          categoryId: "winter",
          optionIds: ["december", "january", "february"],
        },
        {
          categoryId: "summer",
          optionIds: ["june", "july", "august"],
        },
      ],
    },
    points: 30,
    timeLimit: 90,
  },
  {
    type: "look_and_find",
    level: 3,
    difficulty: "hard",
    random: false,
    content: {
      categories: [
        { id: "mammals", text: "Mammals", imageUrl: "/images/mammals.jpg" },
        { id: "birds", text: "Birds", imageUrl: "/images/birds.jpg" },
        { id: "fish", text: "Fish", imageUrl: "/images/fish-category.jpg" },
      ],
      options: [
        { id: "dog", imageUrl: "/images/dog.jpg" },
        { id: "cat", imageUrl: "/images/cat.jpg" },
        { id: "eagle", imageUrl: "/images/eagle.jpg" },
        { id: "parrot", imageUrl: "/images/parrot.jpg" },
        { id: "shark", imageUrl: "/images/shark.jpg" },
        { id: "goldfish", imageUrl: "/images/goldfish.jpg" },
        { id: "elephant", imageUrl: "/images/elephant.jpg" },
        { id: "penguin", imageUrl: "/images/penguin.jpg" },
        { id: "tuna", imageUrl: "/images/tuna.jpg" },
      ],
      instruction: "Categorize each animal by its type",
    },
    correctAnswer: {
      answers: [
        {
          categoryId: "mammals",
          optionIds: ["dog", "cat", "elephant"],
        },
        {
          categoryId: "birds",
          optionIds: ["eagle", "parrot", "penguin"],
        },
        {
          categoryId: "fish",
          optionIds: ["shark", "goldfish", "tuna"],
        },
      ],
    },
    points: 40,
    timeLimit: 120,
  },
  {
    type: "group_match",
    level: 2,
    difficulty: "medium",
    content: {
      categories: [
        { id: "red", text: "Red Objects" },
        { id: "blue", text: "Blue Objects" },
      ],
      options: [
        { id: "apple", text: "Apple", imageUrl: "/images/apple.jpg" },
        { id: "sky", text: "Sky", imageUrl: "/images/sky.jpg" },
        {
          id: "strawberry",
          text: "Strawberry",
          imageUrl: "/images/strawberry.jpg",
        },
        { id: "ocean", text: "Ocean", imageUrl: "/images/ocean.jpg" },
        {
          id: "firetruck",
          text: "Fire Truck",
          imageUrl: "/images/firetruck.jpg",
        },
        {
          id: "blueberry",
          text: "Blueberry",
          imageUrl: "/images/blueberry.jpg",
        },
      ],
      instruction: "Group the objects by their primary color",
    },
    correctAnswer: {
      answers: [
        {
          categoryId: "red",
          optionIds: ["apple", "strawberry", "firetruck"],
        },
        {
          categoryId: "blue",
          optionIds: ["sky", "ocean", "blueberry"],
        },
      ],
    },
    points: 25,
    timeLimit: 75,
  },
  {
    type: "matching_pairs",
    level: 1,
    difficulty: "easy",
    content: {
      pairs: [
        { id: 1, text: "Cat", imageUrl: "/images/cat.jpg" },
        { id: 2, text: "Dog", imageUrl: "/images/dog.jpg" },
        { id: 3, text: "Bird", imageUrl: "/images/bird.jpg" },
        { id: 4, imageUrl: "/images/cat-match.jpg" },
        { id: 5, imageUrl: "/images/dog-match.jpg" },
        { id: 6, imageUrl: "/images/bird-match.jpg" },
      ],
      instruction: "Match each animal name with its picture",
    },
    correctAnswer: {
      pairs: [
        [1, 4],
        [2, 5],
        [3, 6],
      ],
    },
    points: 15,
    timeLimit: 60,
  },
  {
    name: "Vocabulary Squares",
    type: "squares",
    level: 1,
    difficulty: "easy",
    content: {
      gridSize: {
        rows: 4,
        cols: 4,
      },
      grid: [
        ["A", "P", "P", "L"],
        ["P", "O", "R", "E"],
        ["E", "L", "O", "M"],
        ["S", "T", "A", "R"],
      ],
      words: [
        {
          id: 1765974001,
          text: "APPLE",
          audio:
            "https://ibrat-kids.s3.us-east-1.amazonaws.com/games/audio/apple.mp3",
          image: "https://ibrat-kids.s3.us-east-1.amazonaws.com/games/apple.webp",
        },
        {
          id: 1765974002,
          text: "PEAR",
          audio:
            "https://ibrat-kids.s3.us-east-1.amazonaws.com/games/audio/pear.mp3",
          image: "https://ibrat-kids.s3.us-east-1.amazonaws.com/games/pear.webp",
        },
        {
          id: 1765974003,
          text: "STAR",
          audio:
            "https://ibrat-kids.s3.us-east-1.amazonaws.com/games/audio/star.mp3",
          image: "https://ibrat-kids.s3.us-east-1.amazonaws.com/games/star.webp",
        },
      ],
      hintColor: "#FF5733",
    },
    correctAnswer: {
      wordLocations: [
        {
          wordId: 1765974001,
          path: [
            [0, 0],
            [0, 1],
            [0, 2],
            [0, 3],
            [1, 3],
          ],
        },
        {
          wordId: 1765974002,
          path: [
            [1, 0],
            [1, 1],
            [1, 2],
            [1, 3],
          ],
        },
        {
          wordId: 1765974003,
          path: [
            [3, 0],
            [3, 1],
            [3, 2],
            [3, 3],
          ],
        },
      ],
    },
    points: 15,
    timeLimit: 90,
  },
];

const seedDatabase = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("Connected to MongoDB");

    await Game.insertMany(sampleGames);
    console.log(`Inserted ${sampleGames.length} sample games`);

    console.log("Database seeded successfully");
    process.exit(0);
  } catch (error) {
    console.error("Error seeding database:", error);
    process.exit(1);
  }
};

if (require.main === module) {
  seedDatabase();
}

module.exports = seedDatabase;
