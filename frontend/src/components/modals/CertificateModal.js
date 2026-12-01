'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-toastify';
import certificateService from '@/services/certificateService';
import employeeService from '@/services/employeeService';
import { 
  XCircle, 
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
  'Employment Letter'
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

const DEFAULT_ROLES = 'to manage digital projects such as websites, web applications, software’s, by ensuring structure planning and timely delivery across all project phases. Maintained project documentation and progress tracking, ensuring alignment across teams and stakeholders.';
const DEFAULT_INTERN_TECH = 'HTML, CSS, JS, jQuery, PHP & MySQL';
const DEFAULT_EMPLOYMENT_ROLES = 'training junior professionals in Front-End Web Development, including HTML, CSS, JavaScript, and modern frameworks such as React. Her role involves preparing structured learning content, conducting hands-on coding sessions, mentoring learners, and ensuring they gain a strong foundation in front-end technologies.';

export default function CertificateModal({ 
  isOpen, 
  onClose, 
  onSuccess, 
  initialCandidate = null,
  initialDocType = null,
  allowedDocTypes = null
}) {
  const [mounted, setMounted] = useState(false);

  const activeDocTypes = allowedDocTypes && Array.isArray(allowedDocTypes) && allowedDocTypes.length > 0
    ? allowedDocTypes
    : (initialCandidate?.type === 'Intern'
        ? ['Internship Offer Letter', 'Internship Experience Letter']
        : DOCUMENT_TYPES);

  const isInternModalOnly = activeDocTypes.every(t => t.startsWith('Internship'));
  const isStaffModalOnly = !activeDocTypes.some(t => t.startsWith('Internship'));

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
  const [rolesResponsibilities, setRolesResponsibilities] = useState(DEFAULT_ROLES);

  const [employees, setEmployees] = useState([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      const activeDoc = initialDocType && activeDocTypes.includes(initialDocType)
        ? initialDocType
        : activeDocTypes[0];
      setDocumentType(activeDoc);
      
      setCandidateName(initialCandidate?.name || '');
      setCandidateEmail(initialCandidate?.email || initialCandidate?.personal_email || '');
      setCandidatePhone(initialCandidate?.phone || '');
      
      // Address
      const empAddr = initialCandidate?.address 
        ? (initialCandidate?.city ? `${initialCandidate.address}, ${initialCandidate.city}` : initialCandidate.address)
        : '60, Tandel Street North, Badrunnisa Bldg, 1st Floor, Flat No. 13, Siddhi Mohalla, Dongri, Mumbai: 400 009';
      setAddress(empAddr);

      // Domain / Designation
      const initDesig = initialCandidate?.designation || '';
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
      
      setStartDate(initialCandidate?.joining_date ? initialCandidate.joining_date.slice(0, 10) : new Date().toISOString().slice(0, 10));
      setEndDate(initialCandidate?.internship_end_date ? initialCandidate.internship_end_date.slice(0, 10) : new Date().toISOString().slice(0, 10));
      setIssueDate(new Date().toISOString().slice(0, 10));
      setPerformanceRating('Excellent (A)');
      
      const monSalary = initialCandidate?.salary_monthly || initialCandidate?.stipend_monthly || '';
      setStipend(monSalary);
      if (monSalary) {
        setAnnualCtc(String(Math.round(Number(monSalary) * 12)));
      } else {
        setAnnualCtc('720000');
      }

      setProbationMonths(initialCandidate?.probation_period_months || (activeDoc.startsWith('Internship') ? 5 : 6));
      setExperienceYears(3);
      setReportingLocation(activeDoc.startsWith('Internship') ? 'Dongri, Mumbai, India' : 'Sandhurst Road (Mumbai City), India');
      setRolesResponsibilities(
        activeDoc === 'Internship Experience Letter'
          ? DEFAULT_INTERN_TECH
          : activeDoc === 'Employment Letter'
          ? DEFAULT_EMPLOYMENT_ROLES
          : DEFAULT_ROLES
      );

      setError('');
      setSelectedEmployeeId(initialCandidate?.id ? String(initialCandidate.id) : '');

      // Load employees list
      employeeService.getEmployees().then(res => {
        setEmployees(res.data || []);
      }).catch(err => {
        console.error('Failed to load employee list in document modal:', err);
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialCandidate?.id, initialDocType]);

  // Handle document type changes with strict eligibility check
  const handleDocTypeChange = (newType) => {
    setDocumentType(newType);
    setError('');

    // Auto-switch default role/tech text when changing document category
    if (newType === 'Internship Experience Letter' && (rolesResponsibilities === DEFAULT_ROLES || rolesResponsibilities === DEFAULT_EMPLOYMENT_ROLES)) {
      setRolesResponsibilities(DEFAULT_INTERN_TECH);
    } else if (newType === 'Employment Letter' && (rolesResponsibilities === DEFAULT_ROLES || rolesResponsibilities === DEFAULT_INTERN_TECH)) {
      setRolesResponsibilities(DEFAULT_EMPLOYMENT_ROLES);
    } else if (newType === 'Offer Letter' && (rolesResponsibilities === DEFAULT_INTERN_TECH || rolesResponsibilities === DEFAULT_EMPLOYMENT_ROLES)) {
      setRolesResponsibilities(DEFAULT_ROLES);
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
      if (emp.type === 'Intern') {
        if (documentType === 'Offer Letter') {
          setDocumentType('Internship Offer Letter');
          toast.info('Auto-switched to Internship Offer Letter for Intern candidate.');
        } else if (documentType === 'Experience Letter') {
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

      if (emp.joining_date) {
        setStartDate(emp.joining_date.slice(0, 10));
      }
      if (emp.internship_end_date) {
        setEndDate(emp.internship_end_date.slice(0, 10));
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
      if (emp.probation_period_months) {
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
    if (!domainFinal.trim()) {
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

    setLoading(true);

    try {
      const payload = {
        employee_id: selectedEmployeeId || null,
        document_type: documentType,
        candidate_name: candidateName.trim(),
        candidate_email: candidateEmail.trim() || null,
        candidate_phone: candidatePhone.trim() || null,
        address: address.trim() || null,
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
        roles_responsibilities: rolesResponsibilities.trim() || (
          documentType === 'Internship Experience Letter'
            ? DEFAULT_INTERN_TECH
            : documentType === 'Employment Letter'
            ? DEFAULT_EMPLOYMENT_ROLES
            : DEFAULT_ROLES
        )
      };

      const res = await certificateService.issueCertificate(payload);
      toast.success(`${documentType} issued successfully! (${res.data?.certificate_number || ''})`);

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
    if (isStaffModalOnly || documentType === 'Offer Letter') {
      return emp.type !== 'Intern'; // Strictly staff & core team only
    }
    if (isInternModalOnly) {
      return emp.type === 'Intern'; // Strictly interns only
    }
    return true;
  });

  const modalContent = (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-2xl bg-white dark:bg-[#1E293B] rounded-xl shadow-2xl border border-[#DFEAF2] dark:border-[#334155] overflow-hidden my-auto max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-[#DFEAF2] dark:border-[#334155] bg-white dark:bg-[#1E293B]">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg ${isInternModalOnly ? 'bg-gradient-to-tr from-purple-600 to-indigo-600' : 'bg-gradient-to-tr from-[#0072BC] to-[#00AEEF]'} flex items-center justify-center text-white shadow-sm`}>
              <Award className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-[#19324D] dark:text-[#F8FAFC] tracking-tight">
                {isInternModalOnly ? 'Issue Intern Document' : isStaffModalOnly ? 'Issue Staff Official Document' : 'Issue Official Document'}
              </h3>
              <p className="text-xs text-[#71869B] dark:text-[#94A3B8] mt-0.5">
                {isInternModalOnly 
                  ? 'Generate authenticated Internship Offer Letters and Experience Certificates' 
                  : 'Generate authenticated Offer Letters, Agreements, and Certificates'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            type="button"
            className="text-[#adb5bd] dark:text-[#94A3B8] hover:text-[#71869B] dark:hover:text-[#F8FAFC] transition cursor-pointer p-0.5 rounded-full"
            aria-label="Close dialog"
          >
            <XCircle className="w-6 h-6 stroke-[1.5]" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1 bg-white dark:bg-[#1E293B]">
          {error && (
            <div className="p-3 rounded-md bg-[#FDF2F2] border border-[#F5365C]/30 text-xs text-[#F5365C] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Document Type Selector */}
          <div>
            <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
              Document Category <span className="text-[#F5365C] font-bold ml-0.5">*</span>
            </label>
            <select
              value={documentType}
              onChange={(e) => handleDocTypeChange(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] text-sm rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition cursor-pointer font-bold"
            >
              {activeDocTypes.map((dt) => (
                <option key={dt} value={dt}>{dt}</option>
              ))}
            </select>
          </div>

          {/* Eligibility & Notice Banners */}
          {documentType === 'Offer Letter' ? (
            <div className="p-3 bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200">
              <ShieldCheck className="w-4 h-4 text-[#0072BC] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Staff &amp; Core Team Only:</span> Authentic 9-page Offer Letter &amp; Employment Agreement signed by CEO Tahseen Ghatte, strictly reserved for permanent full-time staff members.
              </div>
            </div>
          ) : documentType === 'Internship Offer Letter' ? (
            <div className="p-3 bg-cyan-50/80 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-800 rounded-lg flex items-start gap-2.5 text-xs text-cyan-900 dark:text-cyan-200">
              <Award className="w-4 h-4 text-[#00AEEF] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Internship &amp; Trainee Agreement:</span> Authentic 8-page Offer cum Appointment and Internship Agreement (Clauses 1-15, Annexures I &amp; II) signed by CEO Tahseen S. Ghatte with HRI serial numbering.
              </div>
            </div>
          ) : documentType === 'Appraisal Letter' ? (
            <div className="p-3 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <Award className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Annual Appraisal &amp; CTC Revision:</span> Official increment &amp; compensation revision document for core staff members with Annexure I salary breakdown, signed by CEO Tahseen S. Ghatte.
              </div>
            </div>
          ) : documentType === 'Employment Letter' ? (
            <div className="p-3 bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-lg flex items-start gap-2.5 text-xs text-indigo-900 dark:text-indigo-200">
              <Briefcase className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Confirmation of Employment:</span> Official letter certifying active employment, roles, responsibilities, and tenure at Hertzsoft Technologies, signed by CEO Tahseen S. Ghatte.
              </div>
            </div>
          ) : documentType === 'Internship Experience Letter' ? (
            <div className="p-3 bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 rounded-lg flex items-start gap-2.5 text-xs text-teal-900 dark:text-teal-200">
              <Briefcase className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Internship Experience &amp; Relieving Certificate:</span> Authentic 2-page certificate (Page 1: Relieving Letter, Page 2: Experience Certificate) signed by CEO Tahseen S. Ghatte with official company stamp.
              </div>
            </div>
          ) : (
            <div className="p-3 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
              <Briefcase className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Staff Experience &amp; Relieving Letter:</span> Formally confirms tenure, designation, conduct, and professional contributions, signed by CEO Tahseen Ghatte.
              </div>
            </div>
          )}

          {/* Quick Auto-fill from Employee Directory */}
          {eligibleEmployees.length > 0 && (
            <div className="p-3 bg-[#F4F8FC] dark:bg-[#0F172A] border border-[#DFEAF2] dark:border-[#334155] rounded-lg">
              <label className="block text-xs font-bold text-[#0072BC] dark:text-[#5FC8D6] mb-1.5">
                Auto-fill from Employee Directory ({isInternModalOnly ? 'Interns Only' : isStaffModalOnly ? 'Staff Only' : 'All'})
              </label>
              <select
                value={selectedEmployeeId}
                onChange={(e) => handleSelectEmployee(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none cursor-pointer"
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
          <div>
            <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
              Candidate / Employee Full Name <span className="text-[#F5365C] font-bold ml-0.5">*</span>
            </label>
            <input
              type="text"
              required
              value={candidateName}
              onChange={(e) => setCandidateName(e.target.value)}
              placeholder="e.g. FAIZAN FAROOK KAZI"
              className="w-full px-3.5 py-2.5 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] placeholder-[#adb5bd] text-sm rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition font-semibold"
            />
          </div>

          {/* Candidate Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                value={candidateEmail}
                onChange={(e) => setCandidateEmail(e.target.value)}
                placeholder="candidate@example.com"
                className="w-full px-3.5 py-2.5 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] placeholder-[#adb5bd] text-sm rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                value={candidatePhone}
                onChange={(e) => setCandidatePhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] placeholder-[#adb5bd] text-sm rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition font-mono"
              />
            </div>
          </div>

          {/* Residential Address (Crucial for Offer, Appraisal, & Experience Letters) */}
          {['Offer Letter', 'Internship Offer Letter', 'Appraisal Letter', 'Experience Letter', 'Internship Experience Letter'].includes(documentType) && (
            <div>
              <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
                Residential Address (Printed on Document Header)
              </label>
              <textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. 60, Tandel Street North, Badrunnisa Bldg, 1st Floor, Flat No. 13, Siddhi Mohalla, Dongri, Mumbai: 400 009"
                className="w-full px-3.5 py-2 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] placeholder-[#adb5bd] text-xs rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition"
              />
            </div>
          )}

          {/* Domain / Role */}
          <div>
            <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
              Designation / Role Title <span className="text-[#F5365C] font-bold ml-0.5">*</span>
            </label>
            <div className="space-y-2">
              <select
                value={courseOrDomain}
                onChange={(e) => setCourseOrDomain(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] text-sm rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition cursor-pointer font-medium"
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
                  className="w-full px-3.5 py-2 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] placeholder-[#adb5bd] text-sm rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition font-semibold"
                />
              )}
            </div>
          </div>

          {/* Specific Compensation & Tenure Grid by Document Type */}
          {documentType === 'Offer Letter' ? (
            <div className="p-3.5 bg-slate-50 dark:bg-[#0F172A]/70 border border-slate-200 dark:border-slate-700/80 rounded-lg space-y-3">
              <div className="text-xs font-bold text-[#0072BC] dark:text-[#5FC8D6] flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5" />
                <span>Compensation &amp; Service Terms (Annexure I Breakdown)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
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
                    className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs font-bold font-mono rounded border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    Gross: ₹{Math.round(Number(annualCtc || 0) / 12).toLocaleString('en-IN')}/mo
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
                    Probation Period (Months)
                  </label>
                  <input
                    type="number"
                    value={probationMonths}
                    onChange={(e) => setProbationMonths(e.target.value)}
                    placeholder="6"
                    className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
                    Relevant Exp Considered (Yrs)
                  </label>
                  <input
                    type="number"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                    placeholder="3"
                    className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
                  Reporting Office Location
                </label>
                <input
                  type="text"
                  value={reportingLocation}
                  onChange={(e) => setReportingLocation(e.target.value)}
                  placeholder="Sandhurst Road (Mumbai City), India"
                  className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
                  Roles &amp; Responsibilities Clause
                </label>
                <textarea
                  rows={2}
                  value={rolesResponsibilities}
                  onChange={(e) => setRolesResponsibilities(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none"
                />
              </div>
            </div>
          ) : documentType === 'Internship Offer Letter' ? (
            /* Internship Offer Specific Terms */
            <div className="p-3.5 bg-cyan-50/70 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-800 rounded-lg space-y-3">
              <div className="text-xs font-bold text-[#0072BC] dark:text-[#5FC8D6] flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5" />
                <span>Internship Agreement Terms &amp; Duration</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
                    Internship Duration (Months)
                  </label>
                  <input
                    type="number"
                    value={probationMonths || 5}
                    onChange={(e) => setProbationMonths(e.target.value)}
                    placeholder="e.g. 5"
                    className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none font-bold"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    e.g. FIVE MONTHS (June 11, 2025 to October 31, 2025)
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
                    Monthly Stipend (₹) <span className="text-slate-400 font-normal">(Leave 0 if Unpaid)</span>
                  </label>
                  <input
                    type="number"
                    value={stipend}
                    onChange={(e) => setStipend(e.target.value)}
                    placeholder="0 for Unpaid or e.g. 15000"
                    className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none font-bold font-mono"
                  />
                  <span className="text-[10px] text-slate-500 mt-0.5 block">
                    {stipend && Number(stipend) > 0 ? `Paid: ₹${Number(stipend).toLocaleString('en-IN')}/month` : 'Unpaid skill development learning experience'}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
                  Reporting Office Location
                </label>
                <input
                  type="text"
                  value={reportingLocation}
                  onChange={(e) => setReportingLocation(e.target.value)}
                  placeholder="Dongri, Mumbai, India"
                  className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none"
                />
              </div>
            </div>
          ) : documentType === 'Appraisal Letter' ? (
            /* Appraisal Letter Compensation Breakdown */
            <div className="p-3.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg space-y-2">
              <div className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5" />
                <span>Revised Compensation (Annexure I Breakdown)</span>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
                  Annual Revised Total CTC (₹) <span className="text-[#F5365C] font-bold">*</span>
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
                  className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs font-bold font-mono rounded border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none"
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Gross Monthly: ₹{Math.round(Number(annualCtc || 0) / 12).toLocaleString('en-IN')}/mo
                </span>
              </div>
            </div>
          ) : documentType === 'Employment Letter' ? (
            /* Employment Letter Details */
            <div className="p-3.5 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-lg space-y-2">
              <div>
                <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
                  Roles &amp; Responsibilities Clause
                </label>
                <textarea
                  rows={3}
                  value={rolesResponsibilities}
                  onChange={(e) => setRolesResponsibilities(e.target.value)}
                  placeholder="training junior professionals in Front-End Web Development, including HTML, CSS, JavaScript, and modern frameworks such as React..."
                  className="w-full px-3.5 py-2 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] placeholder-[#adb5bd] text-xs rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition"
                />
              </div>
            </div>
          ) : documentType === 'Internship Experience Letter' ? (
            /* Internship Experience Letter Details */
            <div className="p-3.5 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 rounded-lg space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
                    Internship Duration (Months)
                  </label>
                  <input
                    type="number"
                    value={probationMonths || 4}
                    onChange={(e) => setProbationMonths(e.target.value)}
                    placeholder="4"
                    className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none font-bold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
                    Performance Evaluation
                  </label>
                  <select
                    value={performanceRating}
                    onChange={(e) => setPerformanceRating(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition cursor-pointer"
                  >
                    {PERFORMANCE_RATINGS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1">
                  Technologies Worked On (Printed on Page 2)
                </label>
                <input
                  type="text"
                  value={rolesResponsibilities}
                  onChange={(e) => setRolesResponsibilities(e.target.value)}
                  placeholder="e.g. HTML, CSS, JS, jQuery, PHP & MySQL"
                  className="w-full px-3 py-2 bg-white dark:bg-[#1E293B] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none"
                />
              </div>
            </div>
          ) : (
            /* Standard Stipend / Evaluation for Staff Experience Letter & Others */
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
                  Monthly Stipend / Compensation
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#71869B]">
                    <IndianRupee className="w-4 h-4" />
                  </div>
                  <input
                    type="number"
                    value={stipend}
                    onChange={(e) => setStipend(e.target.value)}
                    placeholder="e.g. 15000"
                    className="w-full pl-9 pr-3.5 py-2.5 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] placeholder-[#adb5bd] text-sm rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
                  Performance Evaluation
                </label>
                <select
                  value={performanceRating}
                  onChange={(e) => setPerformanceRating(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] text-sm rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition cursor-pointer"
                >
                  {PERFORMANCE_RATINGS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Dates Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
                {documentType === 'Offer Letter' || documentType === 'Internship Offer Letter'
                  ? 'Expected Joining Date' 
                  : documentType === 'Appraisal Letter'
                  ? 'Effective Appraisal Date'
                  : documentType === 'Employment Letter'
                  ? 'Employed Since Date'
                  : 'Tenure Start Date'}
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition font-medium"
              />
            </div>

            {['Experience Letter', 'Internship Experience Letter', 'Internship Offer Letter'].includes(documentType) && (
              <div>
                <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
                  {documentType === 'Internship Offer Letter' ? 'Internship End Date' : 'Relieving / Last Working Date'}
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition font-medium"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#71869B] dark:text-[#94A3B8] mb-1.5">
                Issue / Execution Date <span className="text-[#F5365C] font-bold ml-0.5">*</span>
              </label>
              <input
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-[#0F172A] text-[#19324D] dark:text-[#F8FAFC] text-xs rounded-md border border-[#DFEAF2] dark:border-[#334155] focus:border-[#0072BC] outline-none transition font-medium"
              />
            </div>
          </div>

          {/* Dual-Button Modal Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#DFEAF2] dark:border-[#334155]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded border border-[#DFEAF2] dark:border-[#334155] bg-white dark:bg-[#1E293B] text-[#71869B] dark:text-[#CBD5E1] hover:bg-[#EAF3FB] dark:hover:bg-[#253349] font-semibold text-xs tracking-wide transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded bg-gradient-to-r from-[#0072BC] via-[#0284c7] to-[#00AEEF] hover:from-[#005fa3] hover:to-[#0072BC] text-white font-bold text-xs tracking-wide shadow-md shadow-[#0072BC]/25 transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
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
                    {documentType === 'Offer Letter'
                      ? 'Generate 9-Page Staff Offer Letter'
                      : documentType === 'Internship Offer Letter'
                      ? 'Generate 8-Page Internship Offer Letter'
                      : documentType === 'Appraisal Letter'
                      ? 'Generate 2-Page Appraisal Letter'
                      : documentType === 'Employment Letter'
                      ? 'Generate Employment Letter'
                      : documentType === 'Internship Experience Letter'
                      ? 'Generate 2-Page Intern Experience Letter'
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
