import { useI18n } from '../i18n'

const LABELS = {
  open: 'statusOpen',
  claimed: 'statusClaimed',
  returned: 'statusReturned',
  pending: 'statusPending',
  approved: 'approved',
  rejected: 'notApproved',
  collected: 'collected',
}

export default function StatusBadge({ status }) {
  const { t } = useI18n()
  const key = LABELS[status]
  return <span className={`pill pill-${status}`}>{key ? t(key) : status}</span>
}
