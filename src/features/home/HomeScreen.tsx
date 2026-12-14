import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScreenHeader } from '../../components/ScreenHeader'
import { listExpensesInMonth, totalAmount } from '../../db/expenses'
import { intlLocale } from '../../i18n'
import { formatMonth, monthOf, todayISO } from '../../lib/dates'
import { formatARS } from '../../lib/money'
import { MicIcon } from '../voice/VoiceSheet'
import { formatUSD, formatUSDT } from '../currency/format'
import { STALE_BACKUP_MS, useDriveState } from '../backup/driveBackup'

interface Props {
  voiceAvailable: boolean
  canInstall: boolean
  onInstall: () => void
  onSpeak: () => void
  onAdd: () => void
}

export function HomeScreen({
  voiceAvailable,
  canInstall,
  onInstall,
  onSpeak,
  onAdd,
}: Props) {
  const { t, i18n } = useTranslation()
  const locale = intlLocale(i18n.language)
  const today = todayISO()
  const month = monthOf(today)
  const monthExpenses = useLiveQuery(() => listExpensesInMonth(month), [month])
  const drive = useDriveState()
  const [openedAt] = useState(() => Date.now())
  const backupStale =
    !!drive?.connected && openedAt - (drive.lastBackupAt ?? 0) > STALE_BACKUP_MS

  return (
    <div className="flex min-h-full flex-col">
      <ScreenHeader
        title="Tally"
        action={
          canInstall ? (
            <button
              type="button"
              onClick={onInstall}
              className="rounded-full bg-brand-soft px-3 py-1.5 text-sm font-semibold text-brand"
            >
              {t('home.install')}
            </button>
          ) : undefined
        }
      />
      <div className="flex flex-1 flex-col gap-5 px-4 pb-6">
        <section className="rounded-2xl border border-line bg-card p-4">
          <p className="text-sm text-muted">
            {t('home.monthTotal', {
              month: formatMonth(month, locale).toLowerCase(),
            })}
          </p>
          <p className="font-mono text-3xl tabular-nums">
            {monthExpenses ? formatARS(totalAmount(monthExpenses)) : '…'}
          </p>
          {monthExpenses && monthExpenses.some((e) => e.usdBlue) && (
            <p className="font-mono text-sm text-muted tabular-nums">
              {formatUSD(
                monthExpenses.reduce((s, e) => s + (e.usdBlue?.amount ?? 0), 0),
              )}{' '}
              {t('currency.blue')} ·{' '}
              {formatUSDT(
                monthExpenses.reduce(
                  (s, e) => s + (e.usdCripto?.amount ?? 0),
                  0,
                ),
              )}
            </p>
          )}
        </section>

        {backupStale && (
          <p
            role="status"
            className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn"
          >
            {t('home.backupStale')}
          </p>
        )}

        {/* Abajo, a mano del pulgar */}
        <div className="mt-auto flex flex-col items-center gap-3 pt-4">
          {voiceAvailable ? (
            <>
              <button
                type="button"
                onClick={onSpeak}
                aria-label={t('home.speak')}
                className="grid size-24 place-items-center rounded-full bg-brand text-on-brand shadow-md ring-8 ring-brand-soft active:opacity-90"
              >
                <MicIcon className="size-10" />
              </button>
              <p className="text-center text-sm text-muted">
                {t('home.speak')}
                <br />
                {t('home.speakHint')}
              </p>
            </>
          ) : (
            <p className="text-center text-sm text-muted">
              {t('home.voiceUnsupported')}
            </p>
          )}
          <button
            type="button"
            onClick={onAdd}
            className={
              voiceAvailable
                ? 'rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold'
                : 'w-full rounded-2xl bg-brand px-4 py-4 text-lg font-semibold text-on-brand'
            }
          >
            + {t('home.manual')}
          </button>
        </div>
      </div>
    </div>
  )
}
