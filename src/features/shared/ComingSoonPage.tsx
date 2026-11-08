import { PageHeader, EmptyState } from '../../components/PageParts'
import type { IconName } from '../../components/Icon'

interface Props {
  title: string
  subtitle: string
  icon: IconName
  phase: string
}

/** Placeholder sementara untuk modul yang dibangun di fase berikutnya. */
export function ComingSoonPage({ title, subtitle, icon, phase }: Props) {
  return (
    <div className="page">
      <PageHeader title={title} subtitle={subtitle} />
      <div className="card">
        <EmptyState icon={icon} title="Segera hadir" text={`Modul ini dibangun pada ${phase}.`} />
      </div>
    </div>
  )
}
