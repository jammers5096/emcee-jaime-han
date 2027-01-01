// Public: GET lists the reviews on the site, POST checks a new one and publishes it.
import { randomUUID } from 'node:crypto';
import { containsSwearing } from './_moderation.mjs';
import { REVIEWS, countHit, countToday, listReviews, readBody, redis } from './_store.mjs';

const MAX_PER_HOUR = 10; // per person, including blocked attempts
const MAX_PER_DAY = 200; // everyone together

const BLOCKED = "Your review can't be posted because it contains swear words or inappropriate language. Please edit it and try again.";

const forPublic = ({ id, name, event, rating, text }) => ({ id, name, event, rating, text });
const clean = (value) => (typeof value === 'string' ? value.trim() : '');

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const reviews = await listReviews();
      res.setHeader('Cache-Control', 'no-store'); // so a new review is there on the next refresh
      return res.status(200).json({ reviews: reviews.map(forPublic) });
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const body = readBody(req);

    // Hidden field that people never see. Bots fill it in.
    if (clean(body.website)) return res.status(400).json({ error: 'Something went wrong. Please try again later.' });

    const name = clean(body.name);
    const event = clean(body.event);
    const text = clean(body.text);
    const rating = Number(body.rating);

    if (!name || name.length > 80) return res.status(400).json({ error: 'Please add your name (up to 80 characters).' });
    if (event.length > 120) return res.status(400).json({ error: 'Please keep the event name under 120 characters.' });
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Please choose a star rating.' });
    if (text.length < 10 || text.length > 1000) return res.status(400).json({ error: 'Please write between 10 and 1,000 characters.' });

    if ((await countHit(req, 'submit')) > MAX_PER_HOUR || (await countToday()) > MAX_PER_DAY) {
      return res.status(429).json({ error: 'Too many reviews right now. Please try again later.' });
    }

    const review = { id: randomUUID(), name, event, rating, text, createdAt: Date.now() };
    if (containsSwearing(review)) return res.status(422).json({ error: BLOCKED });

    await redis('HSET', REVIEWS, review.id, JSON.stringify(review));
    return res.status(201).json({ review: forPublic(review) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong. Please try again later.' });
  }
}
