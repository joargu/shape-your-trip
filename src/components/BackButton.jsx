import { t } from '../i18n.js'

// Sits to the left of the "Step n of 3" label and goes to the previous step.
export default function BackButton({ onClick }) {
  return (
    <button type="button" className="back" onClick={onClick} aria-label={t('Back')}>
      <span aria-hidden="true">←</span> {t('Back')}
    </button>
  )
}
