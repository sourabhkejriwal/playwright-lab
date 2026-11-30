/** Reviews list and a review form with a star rating (a radio group of "1 star" … "5 stars"). */
import { withHydration } from './hydration';
import { useState, type SubmitEvent } from 'react';
import { api, ApiError } from '~/islands/api';
import type { Review } from '../types';
import { formatDate } from '../format';
import { Stars } from './Stars';

function Reviews({ productId, initial }: { productId: string; initial: Review[] }) {
  const [reviews, setReviews] = useState(initial);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [posted, setPosted] = useState(false);
  const alreadyReviewed = reviews.some((r) => r.mine);

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!rating) next.rating = 'Choose a rating';
    if (body.trim().length < 10) next.body = 'Write at least 10 characters';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const review = await api<Review>(`/api/shop/products/${productId}/reviews`, { body: { rating, body } });
      setReviews((r) => [review, ...r]);
      setPosted(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.body.fields ?? {});
        setFormError(err.body.message);
      } else setFormError('Could not post your review. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="reviews-heading" className="mt-12 grid gap-8 md:grid-cols-[1fr_22rem]">
      <div>
        <h2 id="reviews-heading" className="mb-4 text-xl font-bold">
          Reviews
        </h2>
        {reviews.length === 0 ? (
          <p className="text-app-muted">No reviews yet. Be the first to write one.</p>
        ) : (
          <ul aria-label="Reviews" className="flex flex-col gap-3">
            {reviews.map((r) => (
              <li key={r.id} className="app-card p-4">
                <article aria-label={`Review by ${r.author}`}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars rating={r.rating} />
                    <span className="font-semibold">{r.author}</span>
                    {r.mine && (
                      <span className="rounded-full bg-app-accent px-2 py-0.5 text-xs text-app-on-accent">
                        Your review
                      </span>
                    )}
                    <span className="text-xs text-app-muted">{formatDate(r.createdAt)}</span>
                  </div>
                  <p className="mt-2 text-sm">{r.body}</p>
                </article>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="app-card self-start p-4">
        {posted ? (
          <p role="status" className="text-sm text-app-success">
            Thanks! Your review has been posted.
          </p>
        ) : alreadyReviewed ? (
          <p className="text-sm text-app-muted">You have reviewed this product. Thank you!</p>
        ) : (
          <form aria-labelledby="write-review" noValidate onSubmit={submit} className="flex flex-col gap-4">
            <h3 id="write-review" className="text-lg font-semibold">
              Write a review
            </h3>
            {formError && (
              <p role="alert" className="text-sm text-app-danger">
                {formError}
              </p>
            )}
            <fieldset aria-describedby={errors.rating ? 'rating-error' : undefined}>
              <legend className="mb-1 text-sm font-semibold">Rating</legend>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className="relative">
                    <input
                      type="radio"
                      name="rating"
                      value={n}
                      checked={rating === n}
                      onChange={() => setRating(n)}
                      aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
                      className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                    <span
                      aria-hidden="true"
                      className={`block rounded px-0.5 text-3xl leading-none peer-focus-visible:outline-2 peer-focus-visible:outline-app-accent ${
                        n <= rating ? 'text-app-warning' : 'text-app-line-strong'
                      }`}
                    >
                      ★
                    </span>
                  </label>
                ))}
              </div>
              {errors.rating && (
                <p id="rating-error" className="mt-1 text-xs text-app-danger">
                  {errors.rating}
                </p>
              )}
            </fieldset>
            <div className="flex flex-col gap-1">
              <label htmlFor="review-body" className="text-sm font-semibold">
                Your review
              </label>
              <textarea
                id="review-body"
                rows={4}
                className="app-input"
                value={body}
                aria-invalid={errors.body ? true : undefined}
                aria-describedby={errors.body ? 'body-error' : undefined}
                onChange={(e) => setBody(e.target.value)}
              />
              {errors.body && (
                <p id="body-error" className="text-xs text-app-danger">
                  {errors.body}
                </p>
              )}
            </div>
            <button type="submit" className="app-btn" disabled={busy}>
              Submit review
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

export default withHydration(Reviews);
