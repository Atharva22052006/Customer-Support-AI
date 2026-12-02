require('dotenv').config();
const { createDb } = require('./config/db');
const { createApp } = require('./app');

const PORT = process.env.PORT || 4000;

async function start() {
  const db = createDb();

  await db.raw('select 1'); // fail fast if DB unreachable, before listen

  const app = createApp(db);

  app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
