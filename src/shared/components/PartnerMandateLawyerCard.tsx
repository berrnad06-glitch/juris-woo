import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { callGetPartnerMandateSigningUrl, type MissionType } from '../lib/partnerMandate';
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

  const missionColumn = missionType === 'document_review' ? 'document_id' : 'incorporation_id';

  async function refetch() {
    const { data } = await supabase
      .from('partner_mandates')
      .select('id, status')
      .eq(missionColumn, missionId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    setRow(data as Row | null);
    setLoading(false);
  }

  useEffect(() => {
    void refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missionId]);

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

  if (loading || !row || row.status === 'unsigned') return null;

  return (
    <div className="adm-action-card" style={{ marginTop: 16 }}>
      <h3>Partner Mandate</h3>
      {row.status === 'admin_pending' && (
        <p className="adm-muted">Waiting on JurisWoo to sign first.</p>
      )}
      {row.status === 'partner_pending' && (
        <>
          <p className="adm-muted">JurisWoo has signed — it's your turn to sign as Mandataire.</p>
          <button type="button" className="jw-btn jw-btn-primary jw-btn-sm" onClick={handleSign} disabled={signPending}>
            {signPending ? '…' : 'Sign the Partner Mandate'}
          </button>
        </>
      )}
      {row.status === 'signed' && <p className="adm-muted">Signed by both parties.</p>}
      {error && <p className="adm-login-error">{error}</p>}

      {signingUrl && (
        <PartnerMandateSigningModal
          signingUrl={signingUrl}
          title="Sign the Partner Mandate — Partner (Mandataire)"
          onClose={() => setSigningUrl(null)}
          onCompleted={() => {
            setSigningUrl(null);
            void refetch();
          }}
        />
      )}
    </div>
  );
}
