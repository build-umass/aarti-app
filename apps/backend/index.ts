import http from 'node:http';
import { createApp } from './app';
import { connectToDatabase } from './db';

const PORT = process.env.PORT || 3002;

async function startServer() {
  try {
    await connectToDatabase();
    
    const app = createApp();
    const server = http.createServer(app);
    
    server.listen(PORT, () => {
      console.log('Aarti app backend listening on port', PORT);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer().catch((error) => {
  console.error('Error starting Aarti app backend:', error);
});