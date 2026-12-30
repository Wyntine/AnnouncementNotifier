import type { BilingualLabel } from "../../types/api.ts";

/**
 * Bilingual display names for the filter hierarchy. Keys are full parser
 * names (PARSER_LABELS), dash-prefix group keys that have no parser of
 * their own (GROUP_LABELS), or category sub-keys (CATEGORY_LABELS).
 * Entries are optional: a missing label falls back to the last segment of
 * the name/key, so this file can be filled in incrementally.
 */
export const GROUP_LABELS: Record<string, BilingualLabel> = {
  inst: { tr: "Enstitüler", en: "Institutes" },
  sci: { tr: "Fen Fakültesi", en: "Faculty of Science" },
  sport: { tr: "Spor Bilimleri", en: "Sports Sciences" },
};

export const PARSER_LABELS: Record<string, BilingualLabel> = {
  // Faculty of Economics and Administrative Sciences
  adminsci: {
    tr: "İktisadi ve İdari Bilimler Fakültesi",
    en: "Faculty of Economics and Administrative Sciences",
  },
  "adminsci-cons": { tr: "Tüketici Bilimleri", en: "Consumer Sciences" },
  "adminsci-econ": { tr: "İktisat", en: "Economics" },
  "adminsci-hm": { tr: "Sağlık Yönetimi", en: "Health Management" },
  "adminsci-ir": {
    tr: "Uluslararası İlişkiler",
    en: "International Relations",
  },
  "adminsci-pfin": { tr: "Maliye", en: "Public Finance" },
  "adminsci-polsci": {
    tr: "Siyaset Bilimleri ve Kamu Yönetimi",
    en: "Political Science and Public Administration",
  },
  "adminsci-sw": { tr: "Sosyal Hizmet", en: "Social Work" },

  // Faculty of Architecture
  arch: { tr: "Mimarlık Fakültesi", en: "Faculty of Architecture" },
  "arch-dept": { tr: "Mimarlık", en: "Architecture" },

  // Faculty of Fine Arts
  arts: { tr: "Güzel Sanatlar Fakültesi", en: "Faculty of Fine Arts" },
  "arts-ceram": { tr: "Seramik ve Cam", en: "Ceramics and Glass" },
  "arts-graph": { tr: "Grafik Tasarım", en: "Graphic Design" },
  "arts-iarch": {
    tr: "İç Mimarlık ve Çevre Tasarımı",
    en: "Interior Architecture and Environmental Design",
  },
  "arts-inst": {
    tr: "Güzel Sanatlar Enstitüsü",
    en: "Institute of Fine Arts",
  },
  "arts-paint": { tr: "Resim", en: "Painting" },
  "arts-sculp": { tr: "Heykel", en: "Sculpture" },

  // Computer science
  compsci: { tr: "Bilgisayar Bilimleri", en: "Computer Sciences" },
  "compsci-ai": { tr: "Yapay Zeka", en: "Artificial Intelligence" },
  "compsci-cs": { tr: "Bilgisayar Mühendisliği", en: "Computer Engineering" },

  // Standalone schools and faculties
  conservatory: {
    tr: "Devlet Konservatuvarı",
    en: "State Conservatory",
  },
  dentistry: { tr: "Diş Hekimliği", en: "Dentistry" },
  flangs: {
    tr: "Yabancı Diller Yüksekokulu",
    en: "School of Foreign Languages",
  },
  law: { tr: "Hukuk Fakültesi", en: "Faculty of Law" },
  medicine: { tr: "Tıp Fakültesi", en: "Faculty of Medicine" },
  medinfo: { tr: "Tıp Bilgi Merkezi", en: "Medical Information Center" },
  nursing: { tr: "Hemşirelik", en: "Nursing" },
  oidb: {
    tr: "Öğrenci İşleri Daire Başkanlığı",
    en: "Directorate of Student Information",
  },
  pharmacy: { tr: "Eczacılık", en: "Pharmacy" },
  ptr: {
    tr: "Fizyoterapi ve Rehabilitasyon",
    en: "Physical Therapy and Rehabilitation",
  },
  sksdb: {
    tr: "Sağlık, Kültür ve Spor Daire Başkanlığı",
    en: "Directorate of Health, Culture and Sports",
  },

  // Faculty of Education
  edu: { tr: "Eğitim Fakültesi", en: "Faculty of Education" },
  "edu-foreign": {
    tr: "Yabancı Diller Eğitimi",
    en: "Foreign Languages Teaching",
  },
  "edu-foreign-de": {
    tr: "Almanca Öğretmenliği",
    en: "German Language Teaching",
  },
  "edu-foreign-en": {
    tr: "İngilizce Öğretmenliği",
    en: "English Language Teaching",
  },
  "edu-foreign-fr": {
    tr: "Fransızca Öğretmenliği",
    en: "French Language Teaching",
  },
  "edu-mse": {
    tr: "Matematik ve Fen Bilimleri Eğitimi",
    en: "Mathematics and Science Education",
  },
  "edu-mse-bio": { tr: "Biyoloji Eğitimi", en: "Biology Education" },
  "edu-mse-chem": { tr: "Kimya Eğitimi", en: "Chemistry Education" },
  "edu-mse-mathedu": {
    tr: "Matematik Eğitimi",
    en: "Mathematics Education",
  },
  "edu-mse-mathedu-elem": {
    tr: "İlköğretim Matematik Öğretmenliği",
    en: "Primary Mathematics Teaching",
  },
  "edu-mse-mathedu-teach": {
    tr: "Ortaöğretim Matematik Öğretmenliği",
    en: "High School Mathematics Teaching",
  },
  "edu-mse-phys": { tr: "Fizik Eğitimi", en: "Physics Education" },
  "edu-mse-sciteach": {
    tr: "Fen Bilimleri Öğretmenliği",
    en: "Science Teaching",
  },
  "edu-primary": { tr: "İlköğretim", en: "Primary Education" },
  "edu-primary-class": {
    tr: "Sınıf Öğretmenliği",
    en: "Classroom Teaching",
  },
  "edu-primary-pre": {
    tr: "Okul Öncesi Öğretmenliği",
    en: "Preschool Education",
  },
  "edu-sci": { tr: "Eğitim Bilimleri", en: "Educational Sciences" },
  "edu-sci-ci": {
    tr: "Eğitim Programları ve Öğretim",
    en: "Curriculum and Instruction",
  },
  "edu-sci-ea": {
    tr: "Eğitim Yönetimi, Planlama ve Denetim",
    en: "Educational Administration, Planning and Supervision",
  },
  "edu-sci-gpc": {
    tr: "Psikolojik Danışmanlık ve Rehberlik",
    en: "Guidance and Counseling",
  },
  "edu-sci-lll": {
    tr: "Yaşam Boyu Öğrenme",
    en: "Lifelong Learning",
  },
  "edu-sci-me": {
    tr: "Ölçme ve Değerlendirme",
    en: "Measurement and Evaluation",
  },
  "edu-special": { tr: "Özel Eğitim", en: "Special Education" },
  "edu-special-asde": { tr: "Otizm", en: "Autism" },
  "edu-special-gifted": {
    tr: "Özel Yetenekliler",
    en: "Gifted Education",
  },
  "edu-special-ide": {
    tr: "Zihin Engelliler",
    en: "Intellectual Disabilities",
  },
  "edu-tsse": {
    tr: "Türk Sosyal Bilimler Eğitimi",
    en: "Turkish Social Sciences Education",
  },

  // Faculty of Engineering
  eng: { tr: "Mühendislik Fakültesi", en: "Faculty of Engineering" },
  "eng-ce": { tr: "İnşaat Mühendisliği", en: "Civil Engineering" },
  "eng-cheng": { tr: "Kimya Mühendisliği", en: "Chemical Engineering" },
  "eng-env": { tr: "Çevre Mühendisliği", en: "Environmental Engineering" },
  "eng-food": { tr: "Gıda Mühendisliği", en: "Food Engineering" },
  "eng-geo": { tr: "Geomatik Mühendisliği", en: "Geomatics Engineering" },
  "eng-me": { tr: "Makine Mühendisliği", en: "Mechanical Engineering" },
  "eng-mine": { tr: "Maden Mühendisliği", en: "Mining Engineering" },
  "eng-nuke": { tr: "Nükleer Mühendislik", en: "Nuclear Engineering" },

  // Faculty of Health Sciences
  healtsci: {
    tr: "Sağlık Bilimleri Fakültesi",
    en: "Faculty of Health Sciences",
  },
  "healtsci-audio": { tr: "Odyoloji", en: "Audiology" },
  "healtsci-cd": { tr: "Çocuk Gelişimi", en: "Child Development" },
  "healtsci-nutr": {
    tr: "Diyetetik ve Beslenme",
    en: "Dietetics and Nutrition",
  },
  "healtsci-occt": { tr: "Ergoterapi", en: "Occupational Therapy" },
  "healtsci-param": { tr: "Paramedik", en: "Paramedic" },
  "healtsci-st": {
    tr: "Dil ve Konuşma Terapisi",
    en: "Speech and Language Therapy",
  },

  // Institutes
  "inst-edsci": {
    tr: "Eğitim Bilimleri Enstitüsü",
    en: "Institute of Educational Sciences",
  },
  "inst-inf": { tr: "Bilişim Enstitüsü", en: "Institute of Informatics" },
  "inst-nucl": {
    tr: "Nükleer Bilimler Enstitüsü",
    en: "Institute of Nuclear Sciences",
  },

  // Faculty of Literature
  lit: { tr: "Edebiyat Fakültesi", en: "Faculty of Literature" },
  "lit-anthr": { tr: "Antropoloji", en: "Anthropology" },
  "lit-archaeo": { tr: "Arkeoloji", en: "Archaeology" },
  "lit-de": {
    tr: "Alman Dili ve Edebiyatı",
    en: "German Language and Literature",
  },
  "lit-en": { tr: "Amerikan Edebiyatı", en: "American Literature" },
  "lit-enling": {
    tr: "İngiliz Dili ve Edebiyatı",
    en: "English Language and Literature",
  },
  "lit-hist": { tr: "Tarih", en: "History" },
  "lit-phil": { tr: "Felsefe", en: "Philosophy" },
  "lit-psych": { tr: "Psikoloji", en: "Psychology" },
  "lit-ti": { tr: "Çeviribilim", en: "Translation and Interpreting" },
  "lit-turfolk": { tr: "Halk Bilimi", en: "Folklore" },
  "lit-turdia": {
    tr: "Türk Lehçeleri",
    en: "Turkish Dialects",
  },
  "lit-turlit": { tr: "Türk Edebiyatı", en: "Turkish Literature" },

  // Faculty of Science
  "sci-act": { tr: "Aktüerya", en: "Actuarial Sciences" },
  "sci-bio": { tr: "Biyoloji", en: "Biology" },
  "sci-chem": { tr: "Kimya", en: "Chemistry" },
  "sci-stat": { tr: "İstatistik", en: "Statistics" },

  // Sports sciences
  "sport-beo": {
    tr: "Beden Eğitimi ve Spor",
    en: "Physical Education and Sports",
  },
  "sport-esb": { tr: "Egzersiz Bilimleri", en: "Exercise Sciences" },
  "sport-rekr": { tr: "Rekreasyon", en: "Recreation" },
};

export const CATEGORY_LABELS: Record<string, BilingualLabel> = {
  activities: { tr: "Faaliyetler", en: "Activities" },
  achievements: { tr: "Başarılar", en: "Achievements" },
  celebration: { tr: "Kutlamalar", en: "Celebrations" },
  competitions: { tr: "Yarışmalar", en: "Competitions" },
  conference: { tr: "Konferanslar", en: "Conferences" },
  consultancy: { tr: "Danışmanlık", en: "Advising" },
  courseReg: { tr: "Ders Kayıt", en: "Course Registration" },
  courses: { tr: "Dersler", en: "Courses" },
  construction: { tr: "İnşaat", en: "Construction" },
  concerts: { tr: "Konserler", en: "Concerts" },
  competition: { tr: "Yarışma", en: "Competition" },
  current: { tr: "Güncel", en: "Current" },
  de: { tr: "Almanca", en: "German" },
  distLearn: { tr: "Uzaktan Öğretim", en: "Distance Learning" },
  doubleMajor: { tr: "Çift Anadal", en: "Double Major" },
  drama: { tr: "Tiyatro", en: "Drama" },
  eduPrograms: { tr: "Eğitim Programları", en: "Education Programs" },
  en: { tr: "İngilizce", en: "English" },
  erasmus: { tr: "Erasmus", en: "Erasmus" },
  events: { tr: "Etkinlikler", en: "Events" },
  exams: { tr: "Sınavlar", en: "Exams" },
  exchange: { tr: "Değişim", en: "Exchange" },
  farabi: { tr: "Farabi", en: "Farabi" },
  fr: { tr: "Fransızca", en: "French" },
  fromdepartment: {
    tr: "Bölümden Duyurular",
    en: "From the Department",
  },
  general: { tr: "Genel", en: "General" },
  graduation: { tr: "Meziyet", en: "Graduation" },
  internship: { tr: "Staj", en: "Internship" },
  jobs: { tr: "İş İlanları", en: "Job Announcements" },
  masterClasses: { tr: "Master Sınıflar", en: "Master Classes" },
  meetings: { tr: "Toplantılar", en: "Meetings" },
  ml: { tr: "Mandarin", en: "Mandarin" },
  news: { tr: "Haberler", en: "News" },
  newcomers: { tr: "Yeni Öğrenciler", en: "New Students" },
  other: { tr: "Diğer", en: "Other" },
  postGrad: { tr: "Yüksek Lisans", en: "Graduate" },
  postgrad: { tr: "Lisansüstü", en: "Graduate" },
  postgraduate: { tr: "Yüksek Lisans", en: "Graduate" },
  performingArts: { tr: "Performans Sanatları", en: "Performing Arts" },
  schedule: { tr: "Ders Programı", en: "Course Schedule" },
  seminars: { tr: "Seminerler", en: "Seminars" },
  staff: { tr: "Personel", en: "Staff" },
  student: { tr: "Öğrenci", en: "Student" },
  talk: { tr: "Söyleşiler", en: "Talks" },
  undergraduate: { tr: "Lisans", en: "Undergraduate" },
  undergrad: { tr: "Lisans", en: "Undergraduate" },
  webinar: { tr: "Webinar", en: "Webinar" },
};
