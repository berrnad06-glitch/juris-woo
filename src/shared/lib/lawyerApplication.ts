import { supabase } from '../../lib/supabaseClient';

export const LAWYER_CREDENTIALS_BUCKET = 'lawyer-credentials';

export type ApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface LawyerApplication {
  id: string;
  auth_user_id: string;
  full_name: string;
  bar_registration_number: string | null;
  bar_name: string | null;
  bar_country: string | null;
  bar_admission_date: string | null;
  specializations: string | null;
  jurisdictions: string[];
  status: ApplicationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface LawyerApplicationDocument {
  id: string;
  application_id: string;
  file_path: string;
  document_type: string | null;
  uploaded_at: string;
}

// Own application, any status — a rejected/pending applicant needs to be
// able to see their own real status (see the login-flow requirement),
// not just while pending; write access is separately restricted by RLS.
export async function fetchOwnApplication(authUserId: string): Promise<LawyerApplication | null> {
  const { data } = await supabase
    .from('lawyer_applications')
    .select('*')
    .eq('auth_user_id', authUserId)
    .maybeSingle<LawyerApplication>();
  return data ?? null;
}

export type SubmitApplicationResult = { ok: true; applicationId: string } | { ok: false; message: string };

export async function submitApplication(
  authUserId: string,
  fields: {
    fullName: string;
    barRegistrationNumber: string;
    barName: string;
    barCountry: string;
    barAdmissionDate: string;
    specializations: string;
    jurisdictions: string[];
  },
): Promise<SubmitApplicationResult> {
  const { data, error } = await supabase
    .from('lawyer_applications')
    .insert({
      auth_user_id: authUserId,
      full_name: fields.fullName.trim(),
      bar_registration_number: fields.barRegistrationNumber.trim() || null,
      bar_name: fields.barName.trim() || null,
      bar_country: fields.barCountry.trim() || null,
      bar_admission_date: fields.barAdmissionDate || null,
      specializations: fields.specializations.trim() || null,
      jurisdictions: fields.jurisdictions,
    })
    .select('id')
    .single();
  if (error || !data) return { ok: false, message: error?.message ?? 'Could not submit your application.' };
  return { ok: true, applicationId: data.id };
}

export async function fetchApplicationDocuments(applicationId: string): Promise<LawyerApplicationDocument[]> {
  const { data } = await supabase
    .from('lawyer_application_documents')
    .select('*')
    .eq('application_id', applicationId)
    .order('uploaded_at', { ascending: true });
  return (data as LawyerApplicationDocument[] | null) ?? [];
}

export type UploadCredentialResult = { ok: true; path: string } | { ok: false; message: string };

// Path convention mirrors incorporation-documents' {ownerRowId}/{...}/
// {fileName} — matched by the storage policy's foldername lookup against
// lawyer_applications.id.
export async function uploadLawyerCredentialDoc(
  applicationId: string,
  documentType: string,
  file: File,
): Promise<UploadCredentialResult> {
  const path = `${applicationId}/${documentType}/${file.name}`;
  const { error: uploadError } = await supabase.storage.from(LAWYER_CREDENTIALS_BUCKET).upload(path, file, { upsert: true });
  if (uploadError) return { ok: false, message: uploadError.message };
  const { error: insertError } = await supabase
    .from('lawyer_application_documents')
    .insert({ application_id: applicationId, file_path: path, document_type: documentType });
  if (insertError) return { ok: false, message: insertError.message };
  return { ok: true, path };
}

// Short-lived signed URL — the bucket is private. `download: true` sets
// Content-Disposition: attachment on the response so the browser saves the
// file instead of trying to render it inline — used by the explicit
// Download action, as distinct from the inline-preview URL used by View.
export async function getLawyerCredentialSignedUrl(path: string, download = false): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(LAWYER_CREDENTIALS_BUCKET)
    .createSignedUrl(path, 3600, download ? { download: true } : undefined);
  if (error || !data) return null;
  return data.signedUrl;
}
