export function Skeleton({ height = 16, width = '100%' }: { height?: number; width?: string | number }) {
  return <div className="skeleton" style={{ height, width }} />
}

export function PageSkeleton() {
  return (
    <div className="page" aria-hidden="true">
      <Skeleton height={18} width={120} />
      <Skeleton height={36} width={240} />
      <div className="stats-grid">
        <Skeleton height={110} />
        <Skeleton height={110} />
        <Skeleton height={110} />
      </div>
      <Skeleton height={220} />
    </div>
  )
}
