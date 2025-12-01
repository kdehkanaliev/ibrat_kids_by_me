const mongoose = require('mongoose');
const Game = require('../models/Game');
require('dotenv').config();

const sampleGames = [
  {
    type: 'match_card',
    level: 1,
    difficulty: 'easy',
    content: {
      pairs: [
        { id: 1, type: 'image', value: '/images/cat.jpg' },
        { id: 2, type: 'word', value: 'CAT' },
        { id: 3, type: 'image', value: '/images/dog.jpg' },
        { id: 4, type: 'word', value: 'DOG' },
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
    type: 'odd_one_out',
    level: 1,
    difficulty: 'easy',
    content: {
      items: [
        { id: 1, value: 'apple', image: '/images/apple.jpg' },
        { id: 2, value: 'banana', image: '/images/banana.jpg' },
        { id: 3, value: 'car', image: '/images/car.jpg' },
        { id: 4, value: 'orange', image: '/images/orange.jpg' },
      ],
    },
    correctAnswer: {
      oddOneId: 3,
    },
    points: 15,
  },
  {
    type: 'word_builder',
    level: 2,
    difficulty: 'medium',
    content: {
      targetWord: 'CAT',
      image: '/images/cat.jpg',
      letters: ['C', 'A', 'T', 'D', 'O', 'G', 'R'],
    },
    correctAnswer: {
      word: 'CAT',
      order: ['C', 'A', 'T'],
    },
    points: 20,
  },
  {
    type: 'color_match',
    level: 1,
    difficulty: 'easy',
    content: {
      colors: [
        { id: 1, color: '#FF0000', name: 'red' },
        { id: 2, color: '#00FF00', name: 'green' },
      ],
      objects: [
        { id: 'o1', image: '/images/apple.jpg' },
        { id: 'o2', image: '/images/grass.jpg' },
      ],
    },
    correctAnswer: {
      matches: [
        [1, 'o1'],
        [2, 'o2'],
      ],
    },
    points: 10,
  },
  {
    type: 'sort_it',
    level: 2,
    difficulty: 'medium',
    content: {
      categories: [
        { id: 'cat1', name: 'Fruits' },
        { id: 'cat2', name: 'Vehicles' },
      ],
      items: [
        { id: 1, value: 'apple', image: '/images/apple.jpg' },
        { id: 2, value: 'car', image: '/images/car.jpg' },
        { id: 3, value: 'banana', image: '/images/banana.jpg' },
        { id: 4, value: 'bus', image: '/images/bus.jpg' },
      ],
    },
    correctAnswer: {
      cat1: [1, 3],
      cat2: [2, 4],
    },
    points: 25,
  },
];

const seedDatabase = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    await Game.deleteMany({});
    console.log('Cleared existing games');

    await Game.insertMany(sampleGames);
    console.log(`Inserted ${sampleGames.length} sample games`);

    console.log('Database seeded successfully');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding database:', error);
    process.exit(1);
  }
};

if (require.main === module) {
  seedDatabase();
}

module.exports = seedDatabase;
