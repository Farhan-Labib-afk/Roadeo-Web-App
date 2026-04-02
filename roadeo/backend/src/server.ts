import app from './app.js';
import { env } from './config/env.js';

const port = parseInt(env.PORT, 10);

app.listen(port, () => {
  console.log(`\n  Roadeo backend running on http://localhost:${port}`);
  console.log(`  Environment: ${env.NODE_ENV}`);
  console.log(`  Health check: http://localhost:${port}/api/health\n`);
});
