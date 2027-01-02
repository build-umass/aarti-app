import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { createApp } from './app';

dotenv.config({ path: '../../.env' });

const PORT = process.env.PORT || 3002;

async function start() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/aarti-app');
  console.log('Connected to MongoDB');
  createApp().listen(PORT, (error) => {
    if (error) throw error;
    console.log('Aarti app backend listening on port', PORT);
  });
}

// Node prints an error that nothing catches, and exits with 1.
void start();
