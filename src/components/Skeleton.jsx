export function SkeletonCards({ count = 4, className = 'card-grid' }) {
  return (
    <div className={className} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="skeleton-card" key={index}>
          <div className="skeleton skeleton-photo" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line short" />
        </div>
      ))}
    </div>
  )
}

export function SkeletonLines({ count = 4 }) {
  return (
    <div className="skeleton-stack" aria-hidden="true">
      <div className="skeleton skeleton-line title" />
      {Array.from({ length: count }, (_, index) => <div className="skeleton skeleton-line" key={index} />)}
    </div>
  )
}
