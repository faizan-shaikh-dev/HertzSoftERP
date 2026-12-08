'use client';

import { useState, useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-toastify';
import certificateService from '@/services/certificateService';
import employeeService from '@/services/employeeService';
import { 
  X, 
  Award,
  IndianRupee, 
  Loader2, 
  CheckCircle2,
  AlertCircle,
  UserCheck,
  MapPin,
  Briefcase,
  Calendar,
  Clock,
  ShieldCheck,
  ShieldAlert
} from 'lucide-react';

const DOCUMENT_TYPES = [
  'Offer Letter',
  'Internship Offer Letter',
  'Experience Letter',
  'Internship Experience Letter',
  'Appraisal Letter',
  'Employment Letter',
  'Memo',
  'Appreciation Letter',
  'Termination Letter',
  'Salary Slip'
];

const DOMAIN_OPTIONS = [
  'Senior Software Developer',
  'Project Manager',
  'FullStack Software Engineer',
  'Backend Developer (Node.js/Python)',
  'Frontend Developer (React/Next.js)',
  'Cloud & DevOps Engineer',
  'Mobile App Developer (Flutter/React Native)',
  'UI/UX Product Designer',
  'QA & Automation Test Engineer',
  'Digital Marketing Lead'
];

const PERFORMANCE_RATINGS = [
  'Outstanding (A+)',
  'Excellent (A)',
  'Very Good (B+)',
  'Good (B)'
];

const MEMO_CATEGORIES = [
  'Advisory Notice',
  'First Formal Warning',
  'Final Written Warning',
  'Show Cause Notice',
  'Policy Reminder'
];

const APPRECIATION_CATEGORIES = [
  'Outstanding (A+)',
  'Excellent (A)',
  'Star Performer',
  'Best Intern Award',
  'Project Excellence'
];

const TERMINATION_CATEGORIES = [
  'Misconduct / Policy Violation',
  'Unsatisfactory Performance',
  'Unauthorized Absenteeism',
  'Probation / Internship Non-Confirmation',
  'Breach of Confidentiality'
];

const getCalendarMonthDuration = (startDate, endDate) => {
  if (!startDate || !endDate) return 0;
  const [startYear, startMonth, startDay] = String(startDate).slice(0, 10).split('-').map(Number);
  const [endYear, endMonth, endDay] = String(endDate).slice(0, 10).split('-').map(Number);
  if (![startYear, startMonth, startDay, endYear, endMonth, endDay].every(Number.isFinite)) return 0;
  let months = (endYear - startYear) * 12 + endMonth - startMonth;
  if (endDay < startDay) months -= 1;
  return Math.max(1, months);
};

const getCandidateInternshipMonths = (candidate) => {
  const fromDates = getCalendarMonthDuration(candidate?.joining_date, candidate?.internship_end_date);
  if (fromDates) return fromDates;
  const duration = String(candidate?.internship_duration || '').match(/\d+/)?.[0];
  return duration ? Number(duration) : 5;
};

const subscribeToNothing = () => () => {};
const getClientMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

export default function CertificateModal({ 
  isOpen, 
  onClose, 
  onSuccess, 
  initialCandidate = null,
  initialDocType = null,
  allowedDocTypes = null,
  editingCertificate = null
}) {
  const mounted = useSyncExternalStore(
    subscribeToNothing,
    getClientMountedSnapshot,
    getServerMountedSnapshot
  );

  const editingIntern = Boolean(editingCertificate && (
    editingCertificate.employee_type === 'Intern'
    || editingCertificate.document_type?.startsWith('Internship')
    || editingCertificate.certificate_number?.startsWith('HRI')
  ));
  const activeDocTypes = allowedDocTypes && Array.isArray(allowedDocTypes) && allowedDocTypes.length > 0
    ? allowedDocTypes
    : (initialCandidate?.type === 'Intern' || editingIntern
        ? ['Internship Offer Letter', 'Internship Experience Letter', 'Memo', 'Appreciation Letter', 'Termination Letter']
        : DOCUMENT_TYPES);

  const isInternModalOnly = initialCandidate?.type === 'Intern' || editingIntern || (activeDocTypes.some(t => t.startsWith('Internship')) && !activeDocTypes.includes('Offer Letter'));
  const isStaffModalOnly = !isInternModalOnly && !activeDocTypes.some(t => t.startsWith('Internship'));

  const [documentType, setDocumentType] = useState(initialDocType && activeDocTypes.includes(initialDocType) ? initialDocType : activeDocTypes[0]);
  const [candidateName, setCandidateName] = useState('');
  const [candidateEmail, setCandidateEmail] = useState('');
  const [candidatePhone, setCandidatePhone] = useState('');
  const [address, setAddress] = useState('');
  const [courseOrDomain, setCourseOrDomain] = useState(DOMAIN_OPTIONS[0]);
  const [customDomain, setCustomDomain] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [performanceRating, setPerformanceRating] = useState('Excellent (A)');
  const [stipend, setStipend] = useState('');
  
  // Offer Letter Specific Fields
  const [annualCtc, setAnnualCtc] = useState('720000');
  const [probationMonths, setProbationMonths] = useState(6);
  const [experienceYears, setExperienceYears] = useState(3);
  const [reportingLocation, setReportingLocation] = useState('Sandhurst Road (Mumbai City), India');
  const [subject, setSubject] = useState('');
  const [observation, setObservation] = useState('');
  const [rolesResponsibilities, setRolesResponsibilities] = useState('');
  const [salaryPeriod, setSalaryPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [paidDays, setPaidDays] = useState('30');
  const [lopDays, setLopDays] = useState('0');
  const [salaryComponents, setSalaryComponents] = useState({ basic: '', da: '', hra: '', medical: '', professional_tax: '200' });

  const [employees, setEmployees] = useState([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      const activeDoc = editingCertificate?.document_type && activeDocTypes.includes(editingCertificate.document_type)
        ? editingCertificate.document_type
        : initialDocType && activeDocTypes.includes(initialDocType)
        ? initialDocType
        : activeDocTypes[0];
      // Reset the form when the modal opens or its selected employee/document changes.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDocumentType(activeDoc);
      
      setCandidateName(editingCertificate?.candidate_name ?? initialCandidate?.name ?? '');
      setCandidateEmail(editingCertificate?.candidate_email ?? initialCandidate?.email ?? initialCandidate?.personal_email ?? '');
      setCandidatePhone(editingCertificate?.candidate_phone ?? initialCandidate?.phone ?? '');
      
      // Address
      const empAddr = editingCertificate
        ? (editingCertificate.address || '')
        : initialCandidate?.address
          ? (initialCandidate?.city ? `${initialCandidate.address}, ${initialCandidate.city}` : initialCandidate.address)
          : '60, Tandel Street North, Badrunnisa Bldg, 1st Floor, Flat No. 13, Siddhi Mohalla, Dongri, Mumbai: 400 009';
      setAddress(empAddr);

      // Domain / Designation
      const initDesig = editingCertificate?.course_or_domain || initialCandidate?.designation || '';
      if (initDesig && DOMAIN_OPTIONS.includes(initDesig)) {
        setCourseOrDomain(initDesig);
        setCustomDomain('');
      } else if (initDesig) {
        setCourseOrDomain('Custom');
        setCustomDomain(initDesig);
      } else {
        setCourseOrDomain(DOMAIN_OPTIONS[0]);
        setCustomDomain('');
      }
      
      setStartDate(editingCertificate
        ? (editingCertificate.start_date?.slice(0, 10) || '')
        : (initialCandidate?.joining_date?.slice(0, 10) || new Date().toISOString().slice(0, 10)));
      setEndDate(editingCertificate
        ? (editingCertificate.end_date?.slice(0, 10) || '')
        : (initialCandidate?.internship_end_date?.slice(0, 10) || (activeDoc === 'Memo' ? '' : new Date().toISOString().slice(0, 10))));
      setIssueDate(editingCertificate?.issue_date?.slice(0, 10) || new Date().toISOString().slice(0, 10));
      setPerformanceRating(
        editingCertificate?.performance_rating || (activeDoc === 'Memo'
          ? MEMO_CATEGORIES[0]
          : activeDoc === 'Appreciation Letter'
          ? APPRECIATION_CATEGORIES[0]
          : activeDoc === 'Termination Letter'
          ? TERMINATION_CATEGORIES[0]
          : 'Excellent (A)')
      );
      
      const monSalary = editingCertificate
        ? (editingCertificate.stipend ?? '')
        : (initialCandidate?.salary_monthly ?? initialCandidate?.stipend_monthly ?? '');
      setStipend(monSalary);
      if (editingCertificate) {
        setAnnualCtc(editingCertificate.annual_ctc == null ? '' : String(editingCertificate.annual_ctc));
      } else if (monSalary) {
        setAnnualCtc(String(Math.round(Number(monSalary) * 12)));
      } else {
        setAnnualCtc('720000');
      }

      setProbationMonths(editingCertificate?.probation_months ?? (activeDoc.startsWith('Internship')
        ? getCandidateInternshipMonths(initialCandidate)
        : (initialCandidate?.probation_period_months || 6)));
      setExperienceYears(editingCertificate?.experience_years ?? 3);
      setReportingLocation(editingCertificate?.reporting_location || (activeDoc.startsWith('Internship') ? 'Dongri, Mumbai, India' : 'Sandhurst Road (Mumbai City), India'));
      setSubject(editingCertificate?.subject || '');
      setObservation(editingCertificate?.observation || '');
      setRolesResponsibilities(editingCertificate?.roles_responsibilities || '');

      let savedSalary = editingCertificate?.salary_slip_data || null;
      if (typeof savedSalary === 'string') {
        try { savedSalary = JSON.parse(savedSalary); } catch { savedSalary = null; }
      }
      const monthlySalary = Number(editingCertificate?.salary_monthly ?? initialCandidate?.salary_monthly ?? 0);
      const splitMonthlySalary = monthlySalary > 0 ? {
        basic: Math.round(monthlySalary * 35000 / 60000),
        da: Math.round(monthlySalary * 5280 / 60000),
        hra: Math.round(monthlySalary * 15824 / 60000),
        medical: 0,
        professional_tax: 200
      } : { basic: '', da: '', hra: '', medical: '', professional_tax: '200' };
      if (monthlySalary > 0) {
        splitMonthlySalary.medical = Math.max(0, Math.round(monthlySalary) - splitMonthlySalary.basic - splitMonthlySalary.da - splitMonthlySalary.hra);
      }
      setSalaryComponents(savedSalary ? {
        basic: String(savedSalary.basic ?? ''), da: String(savedSalary.da ?? ''), hra: String(savedSalary.hra ?? ''),
        medical: String(savedSalary.medical ?? ''), professional_tax: String(savedSalary.professional_tax ?? 0)
      } : splitMonthlySalary);
      setSalaryPeriod(savedSalary?.salary_period || new Date().toISOString().slice(0, 7));
      setPaidDays(String(savedSalary?.paid_days ?? 30));
      setLopDays(String(savedSalary?.lop_days ?? 0));

      setError('');
      setSelectedEmployeeId(editingCertificate
        ? (editingCertificate.employee_id ? String(editingCertificate.employee_id) : '')
        : (initialCandidate?.id ? String(initialCandidate.id) : ''));

      // Load employees list
      employeeService.getEmployees().then(res => {
        setEmployees(res.data || []);
      }).catch(err => {
        console.error('Failed to load employee list in document modal:', err);
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialCandidate?.id, initialDocType, editingCertificate?.id]);

  // Handle document type changes with strict eligibility check
  const handleDocTypeChange = (newType) => {
    setDocumentType(newType);
    setError('');
    setSubject('');
    setObservation('');

    if (newType === 'Memo') {
      setPerformanceRating(MEMO_CATEGORIES[0]);
      setEndDate('');
    } else if (newType === 'Appreciation Letter') {
      setPerformanceRating(APPRECIATION_CATEGORIES[0]);
    } else if (newType === 'Termination Letter') {
      const todayIso = new Date().toISOString().slice(0, 10);
      setPerformanceRating(TERMINATION_CATEGORIES[0]);
      setStartDate(todayIso);
      setEndDate(todayIso);
    } else {
      setPerformanceRating('Excellent (A)');
      if (newType.startsWith('Internship')) {
        setProbationMonths(getCalendarMonthDuration(startDate, endDate) || getCandidateInternshipMonths(initialCandidate));
      }
    }

    // If switching to Staff Offer Letter, verify selected candidate is not an intern
    if (newType === 'Offer Letter' && selectedEmployeeId) {
      const selectedEmp = employees.find(e => String(e.id) === String(selectedEmployeeId));
      if (selectedEmp && selectedEmp.type === 'Intern') {
        setSelectedEmployeeId('');
        setCandidateName('');
        setCandidateEmail('');
        setCandidatePhone('');
        toast.warning('Trainees / Interns are not eligible for Staff Offer Letters. Please select an Internship Offer Letter instead.');
      }
    }
  };

  const handleSelectEmployee = (empId) => {
    setSelectedEmployeeId(empId);
    if (!empId) return;
    const emp = employees.find(e => String(e.id) === String(empId));
    if (emp) {
      let nextDocType = documentType;
      if (emp.type === 'Intern') {
        if (documentType === 'Offer Letter') {
          nextDocType = 'Internship Offer Letter';
          setDocumentType('Internship Offer Letter');
          toast.info('Auto-switched to Internship Offer Letter for Intern candidate.');
        } else if (documentType === 'Experience Letter') {
          nextDocType = 'Internship Experience Letter';
          setDocumentType('Internship Experience Letter');
          toast.info('Auto-switched to Internship Experience Letter for Intern candidate.');
        }
      }

      setCandidateName(emp.name || '');
      setCandidateEmail(emp.email || emp.personal_email || '');
      setCandidatePhone(emp.phone || '');
      
      const empAddr = emp.address 
        ? (emp.city ? `${emp.address}, ${emp.city}` : emp.address)
        : address;
      setAddress(empAddr);

      if (emp.joining_date && nextDocType !== 'Termination Letter') {
        setStartDate(emp.joining_date.slice(0, 10));
      }
      if (emp.internship_end_date && nextDocType !== 'Termination Letter') {
        setEndDate(emp.internship_end_date.slice(0, 10));
      }
      if (emp.type === 'Intern' && nextDocType.startsWith('Internship')) {
        setProbationMonths(getCandidateInternshipMonths(emp));
      }
      if (emp.designation) {
        if (DOMAIN_OPTIONS.includes(emp.designation)) {
          setCourseOrDomain(emp.designation);
          setCustomDomain('');
        } else {
          setCourseOrDomain('Custom');
          setCustomDomain(emp.designation);
        }
      }
      if (emp.salary_monthly) {
        setStipend(emp.salary_monthly);
        setAnnualCtc(String(Math.round(Number(emp.salary_monthly) * 12)));
      } else if (emp.stipend_monthly) {
        setStipend(emp.stipend_monthly);
        setAnnualCtc(String(Math.round(Number(emp.stipend_monthly) * 12)));
      }
      if (documentType === 'Salary Slip') {
        const monthly = Number(emp.salary_monthly || 0);
        const basic = Math.round(monthly * 35000 / 60000);
        const da = Math.round(monthly * 5280 / 60000);
        const hra = Math.round(monthly * 15824 / 60000);
        setSalaryComponents({ basic: monthly ? String(basic) : '', da: monthly ? String(da) : '', hra: monthly ? String(hra) : '', medical: monthly ? String(Math.max(0, Math.round(monthly) - basic - da - hra)) : '', professional_tax: '200' });
      }
      if (emp.type !== 'Intern' && emp.probation_period_months) {
        setProbationMonths(emp.probation_period_months);
      }

      toast.info(`Auto-filled details for ${emp.name} (${emp.employee_code})`);
    }
  };

  if (!isOpen || !mounted) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!candidateName.trim()) {
      setError('Please provide candidate / employee full name.');
      return;
    }

    const domainFinal = customDomain.trim() || courseOrDomain;
    if (documentType !== 'Salary Slip' && !domainFinal.trim()) {
      setError('Role or specialization domain is required.');
      return;
    }

    // Strict validation: Offer letter only for staff
    if (documentType === 'Offer Letter' && selectedEmployeeId) {
      const selectedEmp = employees.find(e => String(e.id) === String(selectedEmployeeId));
      if (selectedEmp && selectedEmp.type === 'Intern') {
        setError('Strict Eligibility Rule: Offer Letters can only be issued to Full-time Staff & Core Team members, not Interns or Trainees.');
        return;
      }
    }

    if (documentType === 'Salary Slip') {
      const selectedEmp = employees.find(e => String(e.id) === String(selectedEmployeeId));
      if (!selectedEmp || selectedEmp.type !== 'Full-time') {
        setError('Select a full-time core employee from the employee directory to issue a salary slip.');
        return;
      }
      const amounts = Object.values(salaryComponents).map(Number);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(salaryPeriod) || amounts.some(value => !Number.isFinite(value) || value < 0) || !Number.isFinite(Number(paidDays)) || Number(paidDays) < 0 || Number(paidDays) > 31 || !Number.isFinite(Number(lopDays)) || Number(lopDays) < 0 || Number(lopDays) > 31) {
        setError('Enter a valid salary month, paid days, LOP days (0–31), and non-negative salary amounts.');
        return;
      }
    }

    setLoading(true);

    try {
      const selectedEmp = selectedEmployeeId
        ? employees.find(e => String(e.id) === String(selectedEmployeeId))
        : null;
      const recipientType = (selectedEmp?.type === 'Intern' || isInternModalOnly || documentType.startsWith('Internship'))
        ? 'Intern'
        : 'Employee';

      const payload = {
        employee_id: selectedEmployeeId || null,
        recipient_type: recipientType,
        document_type: documentType,
        candidate_name: candidateName.trim(),
        candidate_email: candidateEmail.trim() || null,
        candidate_phone: candidatePhone.trim() || null,
        address: address.trim() || null,
        subject: subject.trim() || null,
        observation: observation.trim() || null,
        course_or_domain: domainFinal,
        start_date: startDate || null,
        end_date: endDate || null,
        issue_date: issueDate,
        performance_rating: performanceRating,
        stipend: stipend ? Number(stipend) : null,
        annual_ctc: annualCtc ? Number(annualCtc) : null,
        probation_months: probationMonths ? Number(probationMonths) : 6,
        experience_years: experienceYears ? Number(experienceYears) : 3,
        reporting_location: reportingLocation.trim() || 'Sandhurst Road (Mumbai City), India',
        roles_responsibilities: rolesResponsibilities.trim() || null
      };
      if (documentType === 'Salary Slip') {
        payload.salary_slip_data = {
          salary_period: salaryPeriod,
          paid_days: Number(paidDays),
          lop_days: Number(lopDays),
          basic: Number(salaryComponents.basic), da: Number(salaryComponents.da),
          hra: Number(salaryComponents.hra), medical: Number(salaryComponents.medical),
          professional_tax: Number(salaryComponents.professional_tax)
        };
        payload.course_or_domain = selectedEmp?.designation || domainFinal || 'Employee';
        payload.issue_date = issueDate;
        payload.start_date = selectedEmp?.joining_date?.slice(0, 10) || startDate || null;
      }

      const res = editingCertificate
        ? await certificateService.updateCertificate(editingCertificate.id, payload)
        : await certificateService.issueCertificate(payload);
      toast.success(editingCertificate
        ? `${documentType} details updated successfully.`
        : `${documentType} issued successfully! (${res.data?.certificate_number || ''})`);

      if (onSuccess) onSuccess(res.data);
      onClose();
    } catch (err) {
      console.error('Error issuing document:', err);
      const msg = err.response?.data?.error?.message || err.message || 'Failed to issue document.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  // Filter employee list based on Document Type & activeDocTypes
  const eligibleEmployees = employees.filter(emp => {
    if (isStaffModalOnly || documentType === 'Offer Letter' || documentType === 'Salary Slip') {
      return emp.type !== 'Intern'; // Strictly staff & core team only
    }
    if (isInternModalOnly) {
      return emp.type === 'Intern'; // Strictly interns only
    }
    return true;
  });

  const modalContent = (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-2xl bg-white rounded-2xl erp-modal-panel border border-border overflow-hidden my-auto max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="erp-modal-header flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl ${isInternModalOnly ? 'bg-linear-to-tr from-purple-600 to-indigo-600 shadow-purple-500/25' : 'bg-linear-to-tr from-[#0072bc] to-[#00aeef] shadow-[#0072bc]/25'} flex items-center justify-center text-white shadow-sm shrink-0`}>
              <Award className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-text-primary tracking-tight m-0">
                {editingCertificate
                  ? 'Edit Issued Document'
                  : isInternModalOnly ? 'Issue Intern Document' : isStaffModalOnly ? 'Issue Staff Official Document' : 'Issue Official Document'}
              </h3>
              <p className="text-xs text-text-secondary mt-0.5">
                {editingCertificate
                  ? `Update ${editingCertificate.document_type} details without changing its verification number.`
                  : isInternModalOnly
                  ? 'Generate Internship Offer, Experience, Memo, Appreciation & Termination notices' 
                  : 'Generate authenticated Offer Letters, Agreements, Memos & Certificates'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            type="button"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-primary-soft transition cursor-pointer shrink-0"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1 bg-white">
          {error && (
            <div className="p-3 rounded-md bg-[#fdf2f2] border border-[#f5365c]/30 text-xs text-[#f5365c] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Document Type Selector */}
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Document Category <span className="text-[#f5365c] font-bold ml-0.5">*</span>
            </label>
            <select
              value={documentType}
              onChange={(e) => handleDocTypeChange(e.target.value)}
              disabled={Boolean(editingCertificate)}
              className="w-full px-3.5 py-2.5 bg-white text-text-primary text-sm rounded-md border border-border focus:border-[#0072bc] outline-hidden transition cursor-pointer font-bold"
            >
              {activeDocTypes.map((dt) => (
                <option key={dt} value={dt}>{dt}</option>
              ))}
            </select>
          </div>

          {/* Eligibility & Notice Banners */}
          {documentType === 'Salary Slip' ? (
            <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-lg flex items-start gap-2.5 text-xs text-emerald-900">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div><span className="font-bold">Core Employees Only:</span> Salary slips are linked to a full-time employee record. Monthly salary components are prefilled from the employee profile and can be adjusted before issue.</div>
            </div>
          ) : documentType === 'Offer Letter' ? (
            <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-lg flex items-start gap-2.5 text-xs text-blue-900">
              <ShieldCheck className="w-4 h-4 text-[#0072bc] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Staff &amp; Core Team Only:</span> Authentic 9-page Offer Letter &amp; Employment Agreement signed by CEO Tahseen Ghatte, strictly reserved for permanent full-time staff members.
              </div>
            </div>
          ) : documentType === 'Internship Offer Letter' ? (
            <div className="p-3 bg-cyan-50/80 border border-cyan-200 rounded-lg flex items-start gap-2.5 text-xs text-cyan-900">
              <Award className="w-4 h-4 text-[#00aeef] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Internship &amp; Trainee Agreement:</span> Authentic 8-page Offer cum Appointment and Internship Agreement (Clauses 1-15, Annexures I &amp; II) signed by CEO Tahseen S. Ghatte with HRI serial numbering.
              </div>
            </div>
          ) : documentType === 'Appraisal Letter' ? (
            <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-lg flex items-start gap-2.5 text-xs text-amber-900">
              <Award className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Annual Appraisal &amp; CTC Revision:</span> Official increment &amp; compensation revision document for core staff members with Annexure I salary breakdown, signed by CEO Tahseen S. Ghatte.
              </div>
            </div>
          ) : documentType === 'Employment Letter' ? (
            <div className="p-3 bg-indigo-50/80 border border-indigo-200 rounded-lg flex items-start gap-2.5 text-xs text-indigo-900">
              <Briefcase className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Confirmation of Employment:</span> Official letter certifying active employment, roles, responsibilities, and tenure at Hertzsoft Technologies, signed by CEO Tahseen S. Ghatte.
              </div>
            </div>
          ) : documentType === 'Internship Experience Letter' ? (
            <div className="p-3 bg-teal-50/80 border border-teal-200 rounded-lg flex items-start gap-2.5 text-xs text-teal-900">
              <Briefcase className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Internship Experience &amp; Relieving Certificate:</span> Authentic 2-page certificate (Page 1: Relieving Letter, Page 2: Experience Certificate) signed by CEO Tahseen S. Ghatte with official company stamp.
              </div>
            </div>
          ) : documentType === 'Memo' ? (
            <div className="p-3 bg-orange-50/80 border border-orange-200 rounded-lg flex items-start gap-2.5 text-xs text-orange-900">
              <ShieldAlert className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Official Memorandum (Employee / Intern):</span> Formal advisory, warning, or policy compliance memo with receiver acknowledgement on official Hertzsoft letterhead.
              </div>
            </div>
          ) : documentType === 'Appreciation Letter' ? (
            <div className="p-3 bg-lime-50/80 border border-lime-200 rounded-lg flex items-start gap-2.5 text-xs text-lime-900">
              <Award className="w-4 h-4 text-lime-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Appreciation Letter (Employee / Intern):</span> Official recognition letter celebrating outstanding performance, milestones, and valuable contributions.
              </div>
            </div>
          ) : documentType === 'Termination Letter' ? (
            <div className="p-3 bg-rose-50/80 border border-rose-200 rounded-lg flex items-start gap-2.5 text-xs text-rose-900">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Termination Notice (Employee / Intern):</span> Formal notice ending employment or internship tenure with effective date, asset handover, NDA reminder, and receipt acknowledgement.
              </div>
            </div>
          ) : (
            <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-lg flex items-start gap-2.5 text-xs text-emerald-900">
              <Briefcase className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Staff Experience &amp; Relieving Letter:</span> Formally confirms tenure, designation, conduct, and professional contributions, signed by CEO Tahseen Ghatte.
              </div>
            </div>
          )}

          {/* Quick Auto-fill from Employee Directory */}
          {eligibleEmployees.length > 0 && (
            <div className="p-3 bg-background border border-border rounded-lg">
              <label className="block text-xs font-bold text-[#0072bc] mb-1.5">
                Auto-fill from Employee Directory ({isInternModalOnly ? 'Interns Only' : isStaffModalOnly ? 'Staff Only' : 'All'})
              </label>
              <select
                value={selectedEmployeeId}
                onChange={(e) => handleSelectEmployee(e.target.value)}
                className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded-md border border-border focus:border-[#0072bc] outline-hidden cursor-pointer"
              >
                <option value="">-- Choose employee to pre-fill details --</option>
                {!isInternModalOnly && (
                  <optgroup label="Staff & Core Team">
                    {eligibleEmployees.filter(e => e.type !== 'Intern').map(emp => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employee_code}) - {emp.designation || emp.department}
                      </option>
                    ))}
                  </optgroup>
                )}
                {!isStaffModalOnly && (
                  <optgroup label="Trainees & Interns">
                    {eligibleEmployees.filter(e => e.type === 'Intern').map(intern => (
                      <option key={intern.id} value={intern.id}>
                        {intern.name} ({intern.employee_code}) - {intern.degree || intern.department}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          )}

          {/* Candidate Name */}
          {documentType !== 'Salary Slip' && <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Candidate / Employee Full Name <span className="text-[#f5365c] font-bold ml-0.5">*</span>
            </label>
            <input
              type="text"
              required
              value={candidateName}
              onChange={(e) => setCandidateName(e.target.value)}
              placeholder="e.g. FAIZAN FAROOK KAZI"
              className="w-full px-3.5 py-2.5 bg-white text-text-primary placeholder-[#adb5bd] text-sm rounded-md border border-border focus:border-[#0072bc] outline-hidden transition font-semibold"
            />
          </div>}

          {/* Candidate Contact */}
          {documentType !== 'Salary Slip' && <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                value={candidateEmail}
                onChange={(e) => setCandidateEmail(e.target.value)}
                placeholder="candidate@example.com"
                className="w-full px-3.5 py-2.5 bg-white text-text-primary placeholder-[#adb5bd] text-sm rounded-md border border-border focus:border-[#0072bc] outline-hidden transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                value={candidatePhone}
                onChange={(e) => setCandidatePhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 bg-white text-text-primary placeholder-[#adb5bd] text-sm rounded-md border border-border focus:border-[#0072bc] outline-hidden transition font-mono"
              />
            </div>
          </div>}

          {/* Residential Address (Crucial for Offer, Appraisal, Experience, Memo, Appreciation, & Termination Letters) */}
          {['Offer Letter', 'Internship Offer Letter', 'Appraisal Letter', 'Experience Letter', 'Internship Experience Letter', 'Memo', 'Appreciation Letter', 'Termination Letter'].includes(documentType) && (
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Residential Address (Printed on Document Header)
              </label>
              <textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. 60, Tandel Street North, Badrunnisa Bldg, 1st Floor, Flat No. 13, Siddhi Mohalla, Dongri, Mumbai: 400 009"
                className="w-full px-3.5 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded-md border border-border focus:border-[#0072bc] outline-hidden transition"
              />
            </div>
          )}

          {/* Domain / Role */}
          {documentType !== 'Salary Slip' && <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Designation / Role Title <span className="text-[#f5365c] font-bold ml-0.5">*</span>
            </label>
            <div className="space-y-2">
              <select
                value={courseOrDomain}
                onChange={(e) => setCourseOrDomain(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white text-text-primary text-sm rounded-md border border-border focus:border-[#0072bc] outline-hidden transition cursor-pointer font-medium"
              >
                {DOMAIN_OPTIONS.map((dm) => (
                  <option key={dm} value={dm}>{dm}</option>
                ))}
                <option value="Custom">Custom / Specific Job Title...</option>
              </select>

              {(courseOrDomain === 'Custom' || customDomain) && (
                <input
                  type="text"
                  required
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  placeholder="Enter exact role (e.g. Project Manager, Senior Software Developer)..."
                  className="w-full px-3.5 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-sm rounded-md border border-border focus:border-[#0072bc] outline-hidden transition font-semibold"
                />
              )}
            </div>
          </div>}

          {/* Specific Compensation & Tenure Grid by Document Type */}
          {documentType === 'Salary Slip' ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0072bc]"><IndianRupee className="w-4 h-4" />Monthly Payroll Details</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="block text-xs font-semibold text-text-secondary">Salary Month *
                  <input type="month" required value={salaryPeriod} onChange={e => setSalaryPeriod(e.target.value)} className="mt-1 w-full px-3 py-2.5 bg-white text-text-primary text-sm rounded-md border border-border" />
                </label>
                <label className="block text-xs font-semibold text-text-secondary">Paid Days *
                  <input type="number" required min="0" max="31" step="0.5" value={paidDays} onChange={e => setPaidDays(e.target.value)} className="mt-1 w-full px-3 py-2.5 bg-white text-text-primary text-sm rounded-md border border-border" />
                </label>
                <label className="block text-xs font-semibold text-text-secondary">LOP Days
                  <input type="number" min="0" max="31" step="0.5" value={lopDays} onChange={e => setLopDays(e.target.value)} className="mt-1 w-full px-3 py-2.5 bg-white text-text-primary text-sm rounded-md border border-border" />
                </label>
                <label className="block text-xs font-semibold text-text-secondary">Pay Date *
                  <input type="date" required value={issueDate} onChange={e => setIssueDate(e.target.value)} className="mt-1 w-full px-3 py-2.5 bg-white text-text-primary text-sm rounded-md border border-border" />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  ['basic', 'Basic'], ['da', 'Dearness Allowance (DA)'], ['hra', 'House Rent Allowance (HRA)'],
                  ['medical', 'Medical Allowance'], ['professional_tax', 'Professional Tax']
                ].map(([key, label]) => (
                  <label key={key} className="block text-xs font-semibold text-text-secondary">{label} (₹)
                    <input type="number" min="0" step="0.01" required value={salaryComponents[key]} onChange={e => setSalaryComponents(current => ({ ...current, [key]: e.target.value }))} className="mt-1 w-full px-3 py-2.5 bg-white text-text-primary text-sm rounded-md border border-border" />
                  </label>
                ))}
              </div>
              {(() => {
                const gross = ['basic', 'da', 'hra', 'medical'].reduce((sum, key) => sum + (Number(salaryComponents[key]) || 0), 0);
                const deductions = Number(salaryComponents.professional_tax) || 0;
                return <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm space-y-1">
                  <div className="flex justify-between"><span>Gross Earnings</span><strong>₹{gross.toLocaleString('en-IN')}</strong></div>
                  <div className="flex justify-between"><span>Total Deductions</span><strong>₹{deductions.toLocaleString('en-IN')}</strong></div>
                  <div className="flex justify-between border-t border-sky-200 pt-2 text-[#0072bc]"><span className="font-bold">Net Payable</span><strong>₹{(gross - deductions).toLocaleString('en-IN')}</strong></div>
                </div>;
              })()}
            </div>
          ) : documentType === 'Offer Letter' ? (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <div className="text-xs font-bold text-[#0072bc] flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5" />
                <span>Compensation &amp; Service Terms (Annexure I Breakdown)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Annual Total CTC (₹)
                  </label>
                  <input
                    type="number"
                    required
                    value={annualCtc}
                    onChange={(e) => {
                      setAnnualCtc(e.target.value);
                      if (e.target.value) {
                        setStipend(String(Math.round(Number(e.target.value) / 12)));
                      }
                    }}
                    placeholder="e.g. 720000"
                    className="w-full px-3 py-2 bg-white text-text-primary text-xs font-bold font-mono rounded border border-border focus:border-[#0072bc] outline-hidden"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    Gross: ₹{Math.round(Number(annualCtc || 0) / 12).toLocaleString('en-IN')}/mo
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Probation Period (Months)
                  </label>
                  <input
                    type="number"
                    value={probationMonths}
                    onChange={(e) => setProbationMonths(e.target.value)}
                    placeholder="6"
                    className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Relevant Exp Considered (Yrs)
                  </label>
                  <input
                    type="number"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                    placeholder="3"
                    className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Reporting Office Location
                </label>
                <input
                  type="text"
                  value={reportingLocation}
                  onChange={(e) => setReportingLocation(e.target.value)}
                  placeholder="Sandhurst Road (Mumbai City), India"
                  className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Roles &amp; Responsibilities (Leave blank for default, or type custom / one point per line)
                </label>
                <textarea
                  rows={4}
                  value={rolesResponsibilities}
                  onChange={(e) => setRolesResponsibilities(e.target.value)}
                  placeholder="Type roles & responsibilities for this employee's domain/stack (e.g. managing SEO campaigns, social media strategy, and analytics; or one bullet point per line)..."
                  className="w-full px-3 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
              </div>
            </div>
          ) : documentType === 'Internship Offer Letter' ? (
            /* Internship Offer Specific Terms */
            <div className="p-3.5 bg-cyan-50/70 border border-cyan-200 rounded-lg space-y-3">
              <div className="text-xs font-bold text-[#0072bc] flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5" />
                <span>Internship Agreement Terms &amp; Duration</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Internship Duration (Months)
                  </label>
                  <input
                    type="number"
                    value={probationMonths || 5}
                    onChange={(e) => setProbationMonths(e.target.value)}
                    placeholder="e.g. 5"
                    className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded border border-border focus:border-[#0072bc] outline-hidden font-bold"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    e.g. FIVE MONTHS (June 11, 2025 to October 31, 2025)
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Monthly Stipend (₹) <span className="text-slate-400 font-normal">(Leave 0 if Unpaid)</span>
                  </label>
                  <input
                    type="number"
                    value={stipend}
                    onChange={(e) => setStipend(e.target.value)}
                    placeholder="0 for Unpaid or e.g. 15000"
                    className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded border border-border focus:border-[#0072bc] outline-hidden font-bold font-mono"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    {stipend && Number(stipend) > 0 ? `Paid: ₹${Number(stipend).toLocaleString('en-IN')}/month` : 'Unpaid skill development learning experience'}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Reporting Office Location
                </label>
                <input
                  type="text"
                  value={reportingLocation}
                  onChange={(e) => setReportingLocation(e.target.value)}
                  placeholder="Dongri, Mumbai, India"
                  className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Roles &amp; Responsibilities (Leave blank for default, or one bullet point per line)
                </label>
                <textarea
                  rows={4}
                  value={rolesResponsibilities}
                  onChange={(e) => setRolesResponsibilities(e.target.value)}
                  placeholder="Type responsibilities for this intern's domain (each line becomes a bullet point in Clause 5, e.g. Assisting in SEO & social media campaigns)..."
                  className="w-full px-3 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
              </div>
            </div>
          ) : documentType === 'Appraisal Letter' ? (
            /* Appraisal Letter Compensation Breakdown */
            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-lg space-y-2">
              <div className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5" />
                <span>Revised Compensation (Annexure I Breakdown)</span>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Annual Revised Total CTC (₹) <span className="text-[#f5365c] font-bold">*</span>
                </label>
                <input
                  type="number"
                  required
                  value={annualCtc}
                  onChange={(e) => {
                    setAnnualCtc(e.target.value);
                    if (e.target.value) {
                      setStipend(String(Math.round(Number(e.target.value) / 12)));
                    }
                  }}
                  placeholder="e.g. 720000"
                  className="w-full px-3 py-2 bg-white text-text-primary text-xs font-bold font-mono rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Gross Monthly: ₹{Math.round(Number(annualCtc || 0) / 12).toLocaleString('en-IN')}/mo
                </span>
              </div>
            </div>
          ) : documentType === 'Employment Letter' ? (
            /* Employment Letter Details */
            <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-lg space-y-2">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                  Roles &amp; Responsibilities (Leave blank for default, or describe domain/stack)
                </label>
                <textarea
                  rows={4}
                  value={rolesResponsibilities}
                  onChange={(e) => setRolesResponsibilities(e.target.value)}
                  placeholder="Type employee's responsibilities for their role (e.g. managing full-stack web apps in React & Node.js, or executing SEO & performance marketing campaigns)..."
                  className="w-full px-3.5 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded-md border border-border focus:border-[#0072bc] outline-hidden transition"
                />
              </div>
            </div>
          ) : documentType === 'Internship Experience Letter' ? (
            /* Internship Experience Letter Details */
            <div className="p-3.5 bg-teal-50/70 border border-teal-200 rounded-lg space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Internship Duration (Months)
                  </label>
                  <input
                    type="number"
                    value={probationMonths || 4}
                    onChange={(e) => setProbationMonths(e.target.value)}
                    placeholder="4"
                    className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded border border-border focus:border-[#0072bc] outline-hidden font-bold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Performance Evaluation
                  </label>
                  <select
                    value={performanceRating}
                    onChange={(e) => setPerformanceRating(e.target.value)}
                    className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded-md border border-border focus:border-[#0072bc] outline-hidden transition cursor-pointer"
                  >
                    {PERFORMANCE_RATINGS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Tools / Technologies / Skills Worked On (Printed on Page 2)
                </label>
                <input
                  type="text"
                  value={rolesResponsibilities}
                  onChange={(e) => setRolesResponsibilities(e.target.value)}
                  placeholder="Leave blank for general wording, or enter skills/stack (e.g. SEO, Meta Ads & Google Analytics or React & Node.js)"
                  className="w-full px-3 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
              </div>
            </div>
          ) : documentType === 'Memo' ? (
            /* Office Memorandum Specific Fields */
            <div className="p-3.5 bg-orange-50/70 border border-orange-200 rounded-lg space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Memo Subject (Sub:) <span className="text-slate-400 font-normal">(Leave blank for Late Reporting warning)</span>
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Official Warning Regarding Repeated Late Reporting to Office"
                  className="w-full px-3 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Observation Paragraph <span className="text-slate-400 font-normal">(Leave blank for default late reporting text)</span>
                </label>
                <textarea
                  rows={3}
                  value={observation}
                  onChange={(e) => setObservation(e.target.value)}
                  placeholder="It has been observed by the management that you have repeatedly failed to report to the office..."
                  className="w-full px-3 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Instructions (&quot;You are hereby instructed to:&quot; — One bullet per line, leave blank for default)
                </label>
                <textarea
                  rows={4}
                  value={rolesResponsibilities}
                  onChange={(e) => setRolesResponsibilities(e.target.value)}
                  placeholder="Leave blank for default 4 instructions, or type custom points (one per line)..."
                  className="w-full px-3 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
              </div>
            </div>
          ) : documentType === 'Appreciation Letter' ? (
            /* Appreciation Letter Specific Fields */
            <div className="p-3.5 bg-lime-50/70 border border-lime-200 rounded-lg space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Appreciation Subject (Sub:) <span className="text-slate-400 font-normal">(Leave blank for default subject)</span>
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Appreciation for Outstanding Performance and Contribution"
                  className="w-full px-3 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Key Achievements / Additional Note <span className="text-slate-400 font-normal">(Optional — paragraph or one bullet per line)</span>
                </label>
                <textarea
                  rows={3}
                  value={rolesResponsibilities}
                  onChange={(e) => setRolesResponsibilities(e.target.value)}
                  placeholder="Leave blank for the standard appreciation letter, or add specific achievements / project highlights..."
                  className="w-full px-3 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
              </div>
            </div>
          ) : documentType === 'Termination Letter' ? (
            /* Termination Letter Specific Fields */
            <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-lg space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Default Reason Category
                  </label>
                  <select
                    value={performanceRating}
                    onChange={(e) => setPerformanceRating(e.target.value)}
                    className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded-md border border-border focus:border-[#0072bc] outline-hidden transition cursor-pointer font-medium"
                  >
                    {TERMINATION_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Custom Notice Subject <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Termination of employment / internship at Hertzsoft..."
                    className="w-full px-3 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Reason for Termination <span className="text-slate-400 font-normal">(&quot;...on account of [Reason for Termination]&quot;)</span>
                </label>
                <textarea
                  rows={3}
                  value={rolesResponsibilities}
                  onChange={(e) => setRolesResponsibilities(e.target.value)}
                  placeholder="Type exact reason (e.g. repeated violation of company attendance policy), or leave blank to use the selected category above..."
                  className="w-full px-3 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded border border-border focus:border-[#0072bc] outline-hidden"
                />
              </div>
            </div>
          ) : (
            /* Staff Experience Letter & Others */
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                    Monthly Stipend / Compensation
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-text-secondary">
                      <IndianRupee className="w-4 h-4" />
                    </div>
                    <input
                      type="number"
                      value={stipend}
                      onChange={(e) => setStipend(e.target.value)}
                      placeholder="e.g. 15000"
                      className="w-full pl-9 pr-3.5 py-2.5 bg-white text-text-primary placeholder-[#adb5bd] text-sm rounded-md border border-border focus:border-[#0072bc] outline-hidden transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                    Performance Evaluation
                  </label>
                  <select
                    value={performanceRating}
                    onChange={(e) => setPerformanceRating(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white text-text-primary text-sm rounded-md border border-border focus:border-[#0072bc] outline-hidden transition cursor-pointer"
                  >
                    {PERFORMANCE_RATINGS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                  Key Responsibilities / Skills Handled <span className="text-slate-400 font-normal">(Optional - Printed on Page 2)</span>
                </label>
                <textarea
                  rows={3}
                  value={rolesResponsibilities}
                  onChange={(e) => setRolesResponsibilities(e.target.value)}
                  placeholder="Leave blank for standard experience wording, or describe key responsibilities / skills handled (one point per line for bullets)..."
                  className="w-full px-3.5 py-2 bg-white text-text-primary placeholder-[#adb5bd] text-xs rounded-md border border-border focus:border-[#0072bc] outline-hidden transition"
                />
              </div>
            </div>
          )}

          {/* Dates Grid */}
          {documentType !== 'Salary Slip' && <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {!['Memo', 'Appreciation Letter'].includes(documentType) && (
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                  {documentType === 'Offer Letter' || documentType === 'Internship Offer Letter'
                    ? 'Expected Joining Date' 
                    : documentType === 'Appraisal Letter'
                    ? 'Effective Appraisal Date'
                    : documentType === 'Employment Letter'
                    ? 'Employed Since Date'
                    : documentType === 'Termination Letter'
                    ? 'Effective Date'
                    : 'Tenure Start Date'}
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const nextStartDate = e.target.value;
                    setStartDate(nextStartDate);
                    if (documentType.startsWith('Internship')) {
                      setProbationMonths(getCalendarMonthDuration(nextStartDate, endDate) || probationMonths);
                    }
                  }}
                  className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded-md border border-border focus:border-[#0072bc] outline-hidden transition font-medium"
                />
              </div>
            )}

            {['Experience Letter', 'Internship Experience Letter', 'Internship Offer Letter', 'Termination Letter'].includes(documentType) && (
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                  {documentType === 'Internship Offer Letter'
                    ? 'Internship End Date'
                    : documentType === 'Termination Letter'
                    ? 'Last Working Date'
                    : 'Relieving / Last Working Date'}
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    const nextEndDate = e.target.value;
                    setEndDate(nextEndDate);
                    if (documentType.startsWith('Internship')) {
                      setProbationMonths(getCalendarMonthDuration(startDate, nextEndDate) || probationMonths);
                    }
                  }}
                  className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded-md border border-border focus:border-[#0072bc] outline-hidden transition font-medium"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Issue / Execution Date <span className="text-[#f5365c] font-bold ml-0.5">*</span>
              </label>
              <input
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 bg-white text-text-primary text-xs rounded-md border border-border focus:border-[#0072bc] outline-hidden transition font-medium"
              />
            </div>
          </div>}

          {/* Dual-Button Modal Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-border bg-white text-text-secondary hover:text-text-primary hover:bg-background font-semibold text-xs sm:text-sm shadow-xs tracking-wide transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-lg bg-linear-to-r from-[#0072bc] via-[#0284c7] to-[#00aeef] hover:from-[#005fa3] hover:to-[#0072bc] text-white font-bold text-xs sm:text-sm tracking-wide shadow-md shadow-[#0072bc]/25 transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Issuing Document...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {editingCertificate
                      ? 'Save Document Changes'
                      : documentType === 'Offer Letter'
                      ? 'Generate 9-Page Staff Offer Letter'
                      : documentType === 'Internship Offer Letter'
                      ? 'Generate 8-Page Internship Offer Letter'
                      : documentType === 'Appraisal Letter'
                      ? 'Generate 2-Page Appraisal Letter'
                      : documentType === 'Employment Letter'
                      ? 'Generate Employment Letter'
                      : documentType === 'Internship Experience Letter'
                      ? 'Generate 2-Page Intern Experience Letter'
                      : documentType === 'Memo'
                      ? 'Generate Official Memo'
                      : documentType === 'Appreciation Letter'
                      ? 'Generate Appreciation Letter'
                      : documentType === 'Termination Letter'
                      ? 'Generate Termination Letter'
                      : 'Generate 2-Page Staff Experience Letter'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
