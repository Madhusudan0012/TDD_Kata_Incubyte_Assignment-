import { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../errors';

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Route not found' });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Malformed JSON body' });
    return;
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request body is too large' });
    return;
  }
  // Anything else is a bug on our side: log the details, but never show them to the client.
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
};