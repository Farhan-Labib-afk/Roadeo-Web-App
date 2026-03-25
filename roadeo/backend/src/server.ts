import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { generalLimiter } from './middleware/rateLimiter.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import usersRouter from './routes/users.js';
import carsRouter from './routes/cars.js';
import inventoryRouter from './routes/inventory.js';
import bookingsRouter from './routes/bookings.js';
import messagesRouter from './routes/messages.js';

const app = express();

// Security headers
app.use(helmet());

// CORS — allow frontend origin
app.use(cors({
  origin: env.CORS_ORIGIN,
  credentials: true,
}));

// Parse JSON request bodies (limit to 10MB for image uploads later)
app.use(express.json({ limit: '10mb' }));

// Parse URL-encoded bodies
app.use(express.urlencoded({ extended: true }));

// Request logging (before routes so we capture everything)
app.use(requestLogger);

// Rate limiting
app.use('/api', generalLimiter);

// Routes
app.use('/api', healthRouter);
app.use('/api', authRouter);
app.use('/api', usersRouter);
app.use('/api', carsRouter);
app.use('/api', inventoryRouter);
app.use('/api', bookingsRouter);
app.use('/api', messagesRouter);

// Global error handler — must be registered last
app.use(errorHandler);

// Start listening
const port = parseInt(env.PORT, 10);
app.listen(port, () => {
  console.log(`\n  Roadeo backend running on http://localhost:${port}`);
  console.log(`  Environment: ${env.NODE_ENV}`);
  console.log(`  Health check: http://localhost:${port}/api/health\n`);
});

export default app;
