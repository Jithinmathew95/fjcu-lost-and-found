const LABELS = {
  open: 'Open',
  claimed: 'Claimed',
  returned: 'Returned',
  pending: 'Pending',
}

export default function StatusBadge({ status }) {
  const label = LABELS[status] || status
  return <span className={`pill pill-${status}`}>{label}</span>
}
