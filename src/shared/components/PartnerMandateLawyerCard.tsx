import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '../../lib/supabaseClient';
import { callGetPartnerMandateSigningUrl, type MissionType } from '../lib/partnerMandate';
import { callDownloadPartnerMandateTranslationEnglish } from '../lib/partnerMandateTranslation';
import { PartnerMandateSigningModal } from './PartnerMandateSigningModal';

interface Row {
  id: string;
  status: 'unsigned' | 'admin_pending' | 'partner_pending' | 'signed';
}

// Dropped into the lawyer's own document-review / incorporation-case
// detail pages — surfaces the Admin<->Partner Mandate for that specific
// mission and lets the lawyer sign once it's their turn (mandate status
// 'partner_pending', i.e. JurisWoo has already signed as Mandant).
export function PartnerMandateLawyerCard({ missionType, missionId }: { missionType: MissionType; missionId: string }) {
  const [row, setRow] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingUrl, setSigningUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [signPending, setSignPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [englishDownloadPending, setEnglishDownloadPending] = useState(false);

  const missionColumn = missionType === 'document_review' ? 'document_id' : 'incorporation_id';

  async function refetch(): Promise<Row | null> {
    const { data } = await supabase
      .from('partner_mandates')
      .select('id, status')
      .eq(missionColumn, missionId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const next = data as Row | null;
    setRow(next);
    setLoading(false);
    return next;
  }

  useEffect(() => {
    void refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missionId]);

  // The SignWell iframe's `completed` event fires as soon as the lawyer
  // finishes signing, but the actual "signed" flip happens asynchronously
  // via signwell-webhook (downloads + stores the signed PDF, then updates
  // this row) — same latency as the Client Mandate flow in
  // CompanyIncorporationWizard.tsx. A single immediate refetch here races
  // that webhook and just re-reads the still-'partner_pending' row, which
  // is why the button used to stay stuck on "Sign" until a manual reload.
  // Same polling contract as CompanyIncorporationWizard: ~90s, 3s interval.
  useEffect(() => {
    if (!confirming) return;
    let cancelled = false;
    let attempts = 0;
    const interval = setInterval(async () => {
      attempts += 1;
      const next = await refetch();
      if (cancelled) return;
      if (next?.status === 'signed' || attempts >= 30) {
        setConfirming(false);
        clearInterval(interval);
      }
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [confirming, missionColumn, missionId]);

  async function handleSign() {
    if (!row) return;
    setError('');
    setSignPending(true);
    const result = await callGetPartnerMandateSigningUrl(row.id);
    setSignPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSigningUrl(result.signingUrl);
  }

  // English informational translation of the (already French-signed)
  // Partner Mandate — generated on demand, never stored, never a second
  // signable document. Same pattern as the Client Mandate's
  // downloadMandateEnglishTranslation in CompanyIncorporationWizard.tsx.
  async function downloadEnglishTranslation() {
    if (!row) return;
    setEnglishDownloadPending(true);
    const result = await callDownloadPartnerMandateTranslationEnglish(row.id);
    setEnglishDownloadPending(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    const url = URL.createObjectURL(result.blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  if (loading || !row || row.status === 'unsigned') return null;

  return (
    <div className="adm-action-card" style={{ marginTop: 16 }}>
      <h3>Partner Mandate</h3>
      {row.status === 'admin_pending' && (
        <p className="adm-muted">Waiting on JurisWoo to sign first.</p>
      )}
      {row.status === 'partner_pending' && !confirming && (
        <>
          <p className="adm-muted">JurisWoo has signed — it's your turn to sign as Mandataire.</p>
          {/* .adm-action-card is a column flexbox with the default
              align-items: stretch, so a bare button child stretches to
              fill its width — alignSelf keeps it sized to its content,
              same as every other single-button row in this app. */}
          <button
            type="button"
            className="jw-btn jw-btn-primary jw-btn-sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={handleSign}
            disabled={signPending}
          >
            {signPending ? '…' : 'Sign the Partner Mandate'}
          </button>
        </>
      )}
      {confirming && <p className="adm-muted">Signature received — confirming…</p>}
      {row.status === 'signed' && (
        <>
          <p className="adm-muted">Signed by both parties.</p>
          <button
            type="button"
            className="jw-btn jw-btn-outline jw-btn-sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={downloadEnglishTranslation}
            disabled={englishDownloadPending}
          >
            {englishDownloadPending ? '…' : 'Download English translation'}
          </button>
        </>
      )}
      {error && <p className="adm-login-error">{error}</p>}

      {signingUrl && (
        <PartnerMandateSigningModal
          signingUrl={signingUrl}
          title="Sign the Partner Mandate — Partner (Mandataire)"
          onClose={() => setSigningUrl(null)}
          onCompleted={() => {
            setSigningUrl(null);
            setConfirming(true);
          }}
        />
      )}
    </div>
  );
}
