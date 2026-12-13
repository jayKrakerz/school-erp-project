// Fee rules. backend/server.py (class_term_fee, student_total_due) must match:
// the server uses its copy to carry balances forward when a term closes.
export const GRADUATED = 'GRADUATED';

const number = (value) => {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const roundMoney = (value) => Math.round((number(value) + Number.EPSILON) * 100) / 100;

export const classTermFee = (feeConfig = {}, className = '') => {
  const name = (className || '').toUpperCase();
  if (name in feeConfig) return number(feeConfig[name]);
  // Otherwise the closest group fee: "BASIC 6" covers "BASIC 6 A".
  const group = Object.keys(feeConfig).filter(key => name.includes(key)).sort((a, b) => b.length - a.length)[0];
  return group ? number(feeConfig[group]) : 1000;
};

export const studentFees = (student, { feeConfig, enrollments = [], routes = [] }) => {
  if (!student) return { originalFee: 0, currentFee: 0, transportFee: 0, prevArrears: 0, totalDue: 0 };
  const graduated = student.status === 'graduated';
  const fullDiscount = student.discountType === 'full';
  const originalFee = graduated ? 0 : classTermFee(feeConfig, student.class);
  const prevArrears = number(student.prevArrears); // negative means credit brought forward
  let currentFee = fullDiscount ? 0 : originalFee;
  if (student.discountType === 'partial') currentFee = Math.max(0, originalFee - number(student.discountValue));
  const enrollment = !graduated && !fullDiscount && enrollments.find(e => e.studentId === student.id && e.status === 'active');
  const transportFee = enrollment ? number(routes.find(r => r.id === enrollment.routeId)?.fee) : 0;
  const totalDue = fullDiscount ? 0 : roundMoney(currentFee + transportFee + prevArrears);
  return { originalFee, currentFee, transportFee, prevArrears, totalDue };
};

// Payments from before terms were tracked have no termId, and neither does the school until its first new term.
export const isCurrentTermPayment = (payment, schoolInfo) => (payment?.termId || '') === (schoolInfo?.termId || '');

export const termLabel = (info) => [info?.term, info?.academicYear].filter(Boolean).join(', ');

export const nextTerm = ({ term = '', academicYear = '' } = {}) => {
  const current = parseInt(term.replace(/\D/g, ''), 10) || 1;
  if (current < 3) return { term: `TERM ${current + 1}`, academicYear };
  return { term: 'TERM 1', academicYear: academicYear.replace(/\d{4}/g, year => String(Number(year) + 1)) };
};

// "BASIC 6 A" and "NURSERY 1B" are streams of one level, so A moves up to the next level's A.
const splitClass = (name) => {
  const match = /^(.*\d)\s*([A-Z])$/.exec(name);
  return match ? { level: match[1].trim(), stream: match[2] } : { level: name, stream: '' };
};

export const suggestPromotions = (classes) => {
  const parsed = classes.map(name => ({ name, ...splitClass(name) }));
  const levels = [...new Set(parsed.map(item => item.level))];
  return Object.fromEntries(parsed.map(({ name, level, stream }) => {
    const next = levels[levels.indexOf(level) + 1];
    if (!next) return [name, GRADUATED];
    const options = parsed.filter(item => item.level === next);
    return [name, (options.find(item => item.stream === stream) || options.find(item => !item.stream) || options[0]).name];
  }));
};

export const billSection = (className = '') => {
  const name = (className || '').toUpperCase();
  if (/CRECHE|NURSERY|KG|KINDERG/.test(name)) return 'preschool';
  return /JHS|JUNIOR|BASIC [789]/.test(name) ? 'jhs' : 'primary';
};

const extras = (...amounts) => ['MAINTENANCE', 'EXAMINATION', 'P.T.A', 'SANITATION', 'I.T SERVICES']
  .map((label, index) => ({ label, amount: amounts[index] }));
// True Star's breakdown was once built into the app, so it stays its default.
const TRUE_STAR_EXTRAS = { preschool: extras(25, 55, 10, 20, 10), primary: extras(55, 75, 10, 30, 30), jhs: extras(55, 75, 10, 30, 30) };

export const isTrueStar = (schoolInfo) => /TRUE ?STAR/i.test(schoolInfo?.schoolName || '');

export const billExtras = (schoolInfo, section) =>
  schoolInfo?.billExtras?.[section] || (isTrueStar(schoolInfo) ? TRUE_STAR_EXTRAS[section] : []);

// The extras are part of the class fee, so tuition is what is left and the bill always adds up to it.
export const billLines = (classFee, items) => {
  const tuition = Math.max(0, roundMoney(classFee - items.reduce((sum, item) => sum + number(item.amount), 0)));
  return [{ label: 'TUITION FEES', amount: tuition }, ...items].map(item => ({ label: item.label, amount: number(item.amount).toFixed(2) }));
};
