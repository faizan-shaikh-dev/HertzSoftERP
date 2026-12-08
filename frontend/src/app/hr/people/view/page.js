'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'react-toastify';
import AppLayout from '@/components/AppLayout';
import employeeService from '@/services/employeeService';
import certificateService from '@/services/certificateService';
import { CertificateModal, CertificatePreviewModal } from '@/components/modals';
import {
  ArrowLeft, Award, CalendarDays, Clock3, Eye, FilePlus2, FileText,
  GraduationCap, Loader2, Mail, MapPin, Pencil, Phone, RefreshCw, UserRound
} from 'lucide-react';

const dateLabel = (value) => {
  if (!value) return '—';
  const date = new Date(String(value).slice(0, 10));
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
};

const money = (value) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0
}).format(Number(value) || 0);

function ProfileField({ label, value, icon: Icon }) {
  return (
    <div className="rounded-xl border border-[#DFEAF2] bg-white p-3.5 min-w-0">
      <span className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-[#71869B]">{label}</span>
      <div className="mt-1 flex items-start gap-2 text-sm font-semibold text-[#19324D] break-words">
        {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#4689C8]" />}
        <span>{value || '—'}</span>
      </div>
    </div>
  );
}

function PersonnelProfileContent() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get('id');
  const [person, setPerson] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [editingCertificate, setEditingCertificate] = useState(null);
  const [previewDocument, setPreviewDocument] = useState(null);
  const isIntern = person?.type === 'Intern';

  const loadProfile = useCallback(async (manual = false) => {
    if (!id) {
      setLoading(false);
      return;
    }
    try {
      if (manual) setRefreshing(true);
      else setLoading(true);
      const [personResponse, documentResponse] = await Promise.all([
        employeeService.getEmployeeById(id),
        certificateService.getCertificates({ employee_id: id })
      ]);
      setPerson(personResponse?.data || null);
      setDocuments(documentResponse?.data || []);
      if (manual) toast.success('Profile and document records refreshed.');
    } catch (error) {
      toast.error(error?.response?.data?.error?.message || error?.message || 'Could not load this profile.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  // Load the selected person when the profile page opens or its ID changes.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadProfile(); }, [loadProfile]);

  const statusText = person?.qualification_status === 'Pursuing'
    ? 'Currently pursuing'
    : person?.qualification_status;

  return (
    <AppLayout title={isIntern ? 'Intern Profile' : 'Staff Profile'}>
      <div className="space-y-5">
        {loading ? (
          <div className="rounded-xl border border-[#DFEAF2] bg-white p-16 text-center">
            <Loader2 className="mx-auto mb-2 h-8 w-8 animate-spin text-[#0077B6]" />
            <p className="text-sm text-[#71869B]">Loading personnel profile…</p>
          </div>
        ) : !person ? (
          <div className="rounded-xl border border-rose-200 bg-white p-10 text-center">
            <h2 className="text-lg font-bold text-[#19324D]">Profile not found</h2>
            <p className="mt-1 text-sm text-[#71869B]">This staff or intern record may have been removed.</p>
            <Link href={id ? '/hr/interns' : '/hr'} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0077B6] px-4 py-2 text-sm font-bold text-white">
              <ArrowLeft className="h-4 w-4" /> Back to HR
            </Link>
          </div>
        ) : (
          <>
            <section className="overflow-hidden rounded-xl border border-[#DFEAF2] bg-white shadow-sm">
              <div className={`flex flex-col gap-4 border-b border-[#DFEAF2] px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between ${isIntern ? 'bg-gradient-to-r from-purple-50 to-indigo-50' : 'bg-[#F4F8FC]'}`}>
                <div className="flex min-w-0 items-start gap-3">
                  <button onClick={() => router.back()} className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DFEAF2] bg-white text-[#19324D] hover:bg-[#EAF3FB]" aria-label="Go back">
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white ${isIntern ? 'bg-gradient-to-tr from-purple-600 to-indigo-500' : 'bg-gradient-to-tr from-[#0077B6] to-[#5FC8D6]'}`}>
                    {isIntern ? <GraduationCap className="h-6 w-6" /> : <UserRound className="h-6 w-6" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="m-0 text-xl font-bold text-[#19324D] sm:text-2xl">{person.name}</h1>
                      <span className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${isIntern ? 'bg-purple-100 text-purple-700' : 'bg-[#EAF3FB] text-[#0077B6]'}`}>{person.employee_code}</span>
                      <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">{person.status}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#71869B] sm:text-sm">{person.designation} · {person.department}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-12 md:pl-0">
                  <button onClick={() => loadProfile(true)} disabled={refreshing} className="inline-flex items-center gap-2 rounded-lg border border-[#DFEAF2] bg-white px-3 py-2 text-xs font-bold text-[#19324D] disabled:opacity-60">
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                  <button onClick={() => setIssueOpen(true)} className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold text-white ${isIntern ? 'bg-purple-600 hover:bg-purple-700' : 'bg-[#0077B6] hover:bg-[#005f92]'}`}>
                    <FilePlus2 className="h-3.5 w-3.5" /> Assign / Issue Document
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-[#F8FAFD] p-4 sm:grid-cols-3 sm:p-5 lg:grid-cols-4">
                <ProfileField label="Primary Phone" value={person.phone} icon={Phone} />
                <ProfileField label="Work Email" value={person.email} icon={Mail} />
                <ProfileField label="Personal Email" value={person.personal_email} icon={Mail} />
                <ProfileField label="Location" value={person.city} icon={MapPin} />
                <ProfileField label="Date of Joining" value={dateLabel(person.joining_date)} icon={CalendarDays} />
                <ProfileField label="Work Mode" value={person.work_mode} />
                <ProfileField label="Gender" value={person.gender} />
                <ProfileField label="Date of Birth" value={dateLabel(person.date_of_birth)} />
                <ProfileField label="PAN Number" value={person.pan_number} />
                <ProfileField label="Aadhaar Number" value={person.aadhaar_number} />
                <ProfileField label="Qualification / Degree" value={person.degree} icon={GraduationCap} />
                {isIntern && <ProfileField label="Study Status" value={statusText === 'Not specified' ? '—' : statusText} />}
                <ProfileField label="College / Institute" value={person.college_name} />
                <ProfileField label="University / Board" value={person.university_name} />
                <ProfileField label={isIntern && person.qualification_status === 'Pursuing' ? 'Expected Passing Year' : 'Passing Year'} value={person.passing_year} />
                {isIntern ? (
                  <>
                    <ProfileField label="Internship Tenure" value={person.internship_duration} icon={Clock3} />
                    <ProfileField label="Completion / End Date" value={dateLabel(person.internship_end_date)} icon={CalendarDays} />
                    <ProfileField label="Assigned Mentor" value={person.mentor_name} icon={UserRound} />
                    <ProfileField label="Stipend" value={person.is_paid ? `${money(person.stipend_monthly)} / month` : 'Academic / Unpaid'} />
                  </>
                ) : (
                  <>
                    <ProfileField label="Monthly Salary" value={money(person.salary_monthly)} />
                    <ProfileField label="Probation" value={`${person.probation_period_months || 3} Months`} />
                  </>
                )}
                {person.address && <ProfileField label="Address" value={person.address} />}
                {person.notes && <ProfileField label="HR Notes" value={person.notes} />}
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-[#DFEAF2] bg-white shadow-sm">
              <div className="flex flex-col gap-2 border-b border-[#DFEAF2] bg-[#F4F8FC] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <h2 className="m-0 flex items-center gap-2 text-base font-bold text-[#19324D]">
                    <Award className={`h-4 w-4 ${isIntern ? 'text-purple-600' : 'text-[#0077B6]'}`} /> Assigned Documents
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs text-[#71869B]">{documents.length}</span>
                  </h2>
                  <p className="mb-0 mt-1 text-xs text-[#71869B]">Offer letters, experience letters, memos and other documents issued to this person.</p>
                </div>
              </div>
              {documents.length === 0 ? (
                <div className="px-4 py-12 text-center">
                  <FileText className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                  <p className="m-0 text-sm font-semibold text-[#19324D]">No documents assigned yet</p>
                  <p className="mb-0 mt-1 text-xs text-[#71869B]">Use “Assign / Issue Document” to create the first record.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                    <thead className="bg-[#F8FAFD] text-[10px] uppercase tracking-wide text-[#71869B]">
                      <tr>
                        <th className="px-4 py-3">Document</th>
                        <th className="px-4 py-3">Document Number</th>
                        <th className="px-4 py-3">Issued On</th>
                        <th className="px-4 py-3">Period</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DFEAF2]">
                      {documents.map((document) => (
                        <tr key={document.id} className="hover:bg-[#F8FAFD]">
                          <td className="px-4 py-3 font-bold text-[#19324D]">{document.document_type}</td>
                          <td className="px-4 py-3 font-mono text-[#4689C8]">{document.certificate_number}</td>
                          <td className="px-4 py-3 text-[#19324D]">{dateLabel(document.issue_date || document.created_at)}</td>
                          <td className="px-4 py-3 text-[#71869B]">{document.start_date || document.end_date ? `${dateLabel(document.start_date)} – ${dateLabel(document.end_date)}` : '—'}</td>
                          <td className="px-4 py-3"><span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">{document.status || 'Issued'}</span></td>
                          <td className="px-4 py-3 text-right">
                            <button type="button" onClick={() => setEditingCertificate(document)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFEAF2] bg-white px-2.5 py-1.5 font-bold text-[#19324D] hover:bg-[#F4F8FC]">
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button type="button" onClick={() => setPreviewDocument(document)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFEAF2] bg-white px-2.5 py-1.5 font-bold text-[#0077B6] hover:bg-[#EAF3FB]">
                              <Eye className="h-3.5 w-3.5" /> Preview
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <CertificateModal
        isOpen={issueOpen || Boolean(editingCertificate)}
        editingCertificate={editingCertificate}
        onClose={() => {
          setIssueOpen(false);
          setEditingCertificate(null);
        }}
        initialCandidate={person}
        initialDocType={editingCertificate?.document_type || (isIntern ? 'Internship Offer Letter' : 'Offer Letter')}
        allowedDocTypes={isIntern
          ? ['Internship Offer Letter', 'Internship Experience Letter', 'Memo', 'Appreciation Letter', 'Termination Letter']
          : ['Offer Letter', 'Experience Letter', 'Appraisal Letter', 'Employment Letter', 'Salary Slip', 'Memo', 'Appreciation Letter', 'Termination Letter']}
        onSuccess={(newDocument) => {
          loadProfile();
          if (newDocument) setPreviewDocument(newDocument);
        }}
      />
      <CertificatePreviewModal
        isOpen={!!previewDocument}
        onClose={() => setPreviewDocument(null)}
        certificate={previewDocument}
      />
    </AppLayout>
  );
}

export default function PersonnelProfilePage() {
  return <Suspense fallback={<AppLayout><div className="p-10 text-center text-sm text-[#71869B]">Loading personnel profile…</div></AppLayout>}><PersonnelProfileContent /></Suspense>;
}
