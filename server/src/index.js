import 'dotenv/config'; // must be the first import, so .env is loaded before other files read it
import express from 'express';
import cors from 'cors';
import supabase from './config/supabase.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import listingsRouter from './routes/listings.js';
import authRouter from './routes/auth.js';
import meRouter from './routes/me.js';
import savedRouter from './routes/saved.js';
import notificationsRouter from './routes/notifications.js';
import inquiriesRouter from './routes/inquiries.js';
import kycRouter from './routes/kyc.js';
import paymentsRouter from './routes/payments.js';
import adminRouter from './routes/admin.js';
import aiRouter from './routes/ai.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware: runs on every request before it reaches your routes
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json()); // reads JSON request bodies into req.body

// Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Checks that the server can reach the database
app.get('/api/health/db', async (req, res) => {
  const { count, error } = await supabase
    .from('listings')
    .select('id', { count: 'exact', head: true }); // count rows without fetching them
  if (error) throw error; // Express 5 sends this to errorHandler
  res.json({ database: 'connected', listings: count });
});

app.use('/api/listings', listingsRouter);
app.use('/api/auth', authRouter);
app.use('/api/me', meRouter);
app.use('/api/saved', savedRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/inquiries', inquiriesRouter);
app.use('/api/kyc', kycRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/recommend', aiRouter);

// These go after all routes
app.use(notFound);
app.use(errorHandler);

// Start the server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
