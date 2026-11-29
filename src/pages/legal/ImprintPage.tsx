import { useTranslation } from 'react-i18next';

import { Card, CardBody } from '@components/ui/Card';
import { PageHeader } from '@components/ui/PageHeader';

import { OperatorContact } from './OperatorContact';

/**
 * Provider information.
 *
 * TournaCore is a private, non-commercial project, so the full legal notice of
 * section 5 DDG does not apply. The operator is still named voluntarily.
 */
export function ImprintPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('pages.imprint.title')} />
      <Card className="max-w-2xl">
        <CardBody className="prose-sm flex flex-col gap-4 text-sm text-fg-secondary">
          <section>
            <h2 className="mb-1 text-sm font-semibold text-fg">Anbieter</h2>
            <OperatorContact />
            <p className="mt-2">
              TournaCore ist ein privates, nicht kommerzielles Open-Source-Projekt.
            </p>
            <p className="mt-1 text-xs text-fg-muted">
              Diese Adresse dient zugleich als Kontakt für Hinweise auf mögliche
              Urheberrechtsverletzungen (Notice-and-Takedown).
            </p>
          </section>

          <section>
            <h2 className="mb-1 text-sm font-semibold text-fg">Nutzungshinweis zu Inhalten</h2>
            <p>
              TournaCore speichert alle Inhalte ausschließlich lokal im Browser des Nutzers. Für
              hochgeladene Logos, Banner und sonstige Inhalte ist allein der Nutzer verantwortlich.
              Mit dem Hochladen sichert er zu, über die erforderlichen Rechte an dem Material zu
              verfügen.
            </p>
          </section>
        </CardBody>
      </Card>
    </>
  );
}
