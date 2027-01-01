// Shared helpers. Files starting with "_" are not exposed as URLs by Vercel.
import { createHash, timingSafeEqual } from 'node:crypto';

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const REVIEWS = 'reviews:published';

async function call(path, body) {
  if (!URL_ || !TOKEN) throw new Error('Review database is not connected');
  const res = await fetch(URL_ + path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(`Database error: ${data.error || res.status}`);
  return data;
}

export const redis = async (...command) => (await call('/', command)).result;

// Runs all commands together, or none of them.
export async function transaction(commands) {
  const results = await call('/multi-exec', commands);
  const failed = results.find((r) => r.error);
  if (failed) throw new Error(`Database error: ${failed.error}`);
  return results.map((r) => r.result);
}

export async function listReviews() {
  const rows = await redis('HVALS', REVIEWS);
  return rows.map((r) => JSON.parse(r)).sort((a, b) => b.createdAt - a.createdAt);
}

const sha = (s) => createHash('sha256').update(s).digest();

// IP addresses are only stored hashed, and expire after an hour.
const limitKey = (req, name) => {
  const ip = req.headers['x-real-ip'] || 'unknown';
  return `limit:${name}:${sha(ip + (process.env.ADMIN_KEY || '')).toString('hex').slice(0, 24)}`;
};

// Counts this request, and returns how many there were in the past hour.
export async function countHit(req, name) {
  const key = limitKey(req, name);
  const [, hits] = await transaction([['SET', key, 0, 'EX', 3600, 'NX'], ['INCR', key]]);
  return hits;
}

// Counts attempts from everyone in the past day, to stop a flood of spam.
export async function countToday() {
  const key = 'limit:all-reviews';
  const [, total] = await transaction([['SET', key, 0, 'EX', 86400, 'NX'], ['INCR', key]]);
  return total;
}

export const hits = async (req, name) => Number(await redis('GET', limitKey(req, name))) || 0;

export function isAdmin(req) {
  const expected = process.env.ADMIN_KEY;
  if (!expected) return false;
  const given = (req.headers.authorization || '').replace(/^Bearer /, '');
  return timingSafeEqual(sha(given), sha(expected));
}

export function readBody(req) {
  try {
    const body = req.body;
    return body && typeof body === 'object' ? body : {};
  } catch {
    return {}; // Vercel throws on malformed JSON
  }
}
