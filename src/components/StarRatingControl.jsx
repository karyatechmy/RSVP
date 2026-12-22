import { useState } from 'react';
import Icon from './Icon';

export default function StarRatingControl({ ratingInfo, myRating, canVote, busy, onRate }) {
  const [hoverStar, setHoverStar] = useState(0);
  const count = ratingInfo?.count || 0;
  const avg = ratingInfo?.avg || 0;
  const sum = ratingInfo?.sum || 0;
  const activeStar = hoverStar || myRating || 0;

  return (
    <div className="d-flex flex-column align-items-end gap-1 flex-shrink-0">
      <span className="badge text-bg-light border text-dark">
        <Icon name="star-fill" className="text-warning me-1" />
        {count > 0 ? `${avg} (${count} undian • Jumlah: ${sum}★)` : 'Belum ada undian'}
      </span>
      {canVote && (
        <div className="d-flex flex-column align-items-end">
          <div
            className="d-inline-flex align-items-center gap-1"
            onMouseLeave={() => setHoverStar(0)}
          >
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                disabled={busy}
                onMouseEnter={() => setHoverStar(star)}
                onClick={() => onRate(star)}
                className="btn btn-link p-0 border-0 lh-1"
                title={`Beri ${star} bintang`}
                aria-label={`Beri ${star} bintang`}
              >
                <Icon
                  name="star-fill"
                  className={
                    star <= activeStar
                      ? 'text-warning fs-6'
                      : 'text-secondary opacity-25 fs-6'
                  }
                />
              </button>
            ))}
          </div>
          {myRating > 0 && (
            <span className="text-success fw-semibold" style={{ fontSize: '0.7rem' }}>
              Undian anda: {myRating}/5
            </span>
          )}
        </div>
      )}
    </div>
  );
}
