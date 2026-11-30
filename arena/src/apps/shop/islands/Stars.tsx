/** A star rating shown as an image with a text alternative ("Rated 4.7 out of 5"). */
export function Stars({ rating, className = '' }: { rating: number; className?: string }) {
  const full = Math.round(rating);
  return (
    <span role="img" aria-label={`Rated ${rating} out of 5`} className={`inline-flex ${className}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} aria-hidden="true" className={n <= full ? 'text-app-warning' : 'text-app-line-strong'}>
          ★
        </span>
      ))}
    </span>
  );
}
