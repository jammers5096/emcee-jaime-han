// Private: needs ADMIN_KEY. GET lists the reviews, DELETE removes one.
import { REVIEWS, countHit, hits, isAdmin, listReviews, readBody, redis } from './_store.mjs';

const MAX_WRONG_KEYS = 10;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if ((await hits(req, 'login')) >= MAX_WRONG_KEYS) {
      return res.status(429).json({ error: 'Too many wrong attempts. Try again in an hour.' });
    }
    if (!isAdmin(req)) {
      await countHit(req, 'login');
      return res.status(401).json({ error: 'That password is not right.' });
    }

    if (req.method === 'GET') return res.status(200).json({ reviews: await listReviews() });

    if (req.method === 'DELETE') {
      const { id } = readBody(req);
      if (typeof id !== 'string' || !id) return res.status(400).json({ error: 'Missing review id.' });
      await redis('HDEL', REVIEWS, id);
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong. Check the Vercel logs.' });
  }
}
