// Word lists for the offline extractor. Each entry lists ways people say it, including
// Ghanaian English ("hot body", "my chest is paining me", "running stomach"). Patterns are
// matched on lower-case text with word boundaries. Extend through a pull request; every new
// phrase needs a test in extract.test.ts.
export interface Term {
  key: string;
  label: string;
  says: string[]; // regex sources, matched with word boundaries
}

export const SYMPTOMS: Term[] = [
  { key: 'cough_blood', label: 'Coughing blood', says: ['cough(?:ing|s|ed)? (?:up )?blood', 'blood in (?:the |his |her )?(?:sputum|phlegm|spit)', 'ha?emoptysis', 'spit(?:s|ting)? blood'] },
  { key: 'cough', label: 'Cough', says: ['cough(?:ing|s|ed)?'] },
  { key: 'fever', label: 'Fever', says: ['fevers?', 'feverish', 'hot body', 'body (?:is |was |feels |feeling )?hot', 'pyrexi(?:a|al)', 'high temperature'] },
  { key: 'night_sweats', label: 'Night sweats', says: ['night sweats?', 'sweat(?:s|ing)? (?:a lot )?(?:at|in the) night', 'wakes? up (?:wet|sweating|soaked)'] },
  { key: 'weight_loss', label: 'Weight loss', says: ['weight loss', '(?:has |have |had )?lost (?:some |a lot of )?weight', 'losing weight', '(?:getting|becoming|become|became|grown) (?:very )?thin', 'clothes (?:are|have become) (?:loose|big)'] },
  { key: 'breathless', label: 'Difficulty breathing', says: ['short(?:ness)? of breath', 'breathless(?:ness)?', 'difficulty (?:in )?breathing', "(?:can't|cannot|can not) breathe(?: well)?", 'hard to breathe', 'dyspno?ea', 'struggling to breathe', 'breathing (?:is )?(?:fast|difficult|hard)'] },
  { key: 'chest_pain', label: 'Chest pain', says: ['chest pains?', 'pain in (?:the |his |her |my )?chest', 'chest (?:is |was )?paining'] },
  { key: 'headache', label: 'Headache', says: ['headaches?', 'head (?:is |was )?(?:paining|aching)', 'pain in (?:the |his |her |my )?head'] },
  { key: 'body_pains', label: 'Body pains', says: ['body pains?', '(?:whole )?body (?:is |was )?paining', 'body aches?', 'joint pains?'] },
  { key: 'vomiting', label: 'Vomiting', says: ['vomit(?:ing|s|ed)?', 'throwing up'] },
  { key: 'diarrhoea', label: 'Diarrhoea', says: ['diarrh?o?ea', 'running stomach', 'loose stools?', 'watery stools?'] },
  { key: 'abdominal_pain', label: 'Abdominal pain', says: ['abdominal pains?', 'stomach (?:pain|ache)s?', 'stomach (?:is |was )?paining', 'pain in (?:the |his |her |my )?(?:stomach|belly|abdomen)'] },
  { key: 'tiredness', label: 'Tiredness', says: ['tired(?:ness)?', 'fatigue', 'weak(?:ness)?', 'no strength', 'lack of energy'] },
  { key: 'poor_appetite', label: 'Poor appetite', says: ['(?:loss of|lost (?:his |her |the )?|no |poor )appetite', 'not eating(?: well)?'] },
  { key: 'dizziness', label: 'Dizziness', says: ['dizz(?:y|iness)', 'light ?headed'] },
  { key: 'blurred_vision', label: 'Blurred vision', says: ['blurr?(?:ed|y) (?:vision|eyes?)', "(?:can't|cannot) see (?:well|clearly)", 'eyes? (?:are |is )?blurr?(?:y|ed)', 'vision (?:is )?(?:poor|bad|blurr?(?:y|ed))'] },
  { key: 'frequent_urination', label: 'Passing urine often', says: ['frequent urination', 'urinat(?:es|ing) (?:a lot|often|frequently)', 'passing urine (?:a lot|often|frequently)', 'polyuria'] },
  { key: 'thirst', label: 'Very thirsty', says: ['(?:very|always|excessively) thirsty', 'excessive thirst', 'polydipsia'] },
  { key: 'swelling', label: 'Swelling', says: ['swollen (?:legs?|feet|ankles?|face)', '(?:legs?|feet|ankles?|face) (?:are |is )?swollen', 'o?edema', 'swelling'] },
  { key: 'chills', label: 'Chills', says: ['chills', 'rigou?rs', 'shivering', 'feeling cold'] },
  { key: 'convulsions', label: 'Convulsions', says: ['convulsions?', 'convulsing', 'fits', 'seizures?'] },
  { key: 'jaundice', label: 'Yellow eyes', says: ['jaundice(?:d)?', 'yellow (?:eyes|skin)', 'eyes (?:are |look )?yellow'] },
  { key: 'sore_throat', label: 'Sore throat', says: ['sore throat', 'throat (?:is )?paining'] },
  { key: 'rash', label: 'Rash', says: ['rash(?:es)?', 'skin eruption'] },
];

export const HISTORY: Term[] = [
  { key: 'diabetes', label: 'Diabetes', says: ['diabet(?:es|ic)', 'sugar (?:disease|patient)'] },
  { key: 'hypertension', label: 'High blood pressure', says: ['hypertens(?:ion|ive)', 'high blood pressure', '(?:bp|blood pressure) patient'] },
  { key: 'hiv', label: 'HIV', says: ['hiv', 'on arvs?', 'antiretrovirals?'] },
  { key: 'tb_before', label: 'TB before', says: ['(?:treated|had|has had) (?:for )?(?:tb|tuberculosis)(?: before)?', 'previous (?:tb|tuberculosis)', '(?:tb|tuberculosis) (?:in the past|before)'] },
  { key: 'tb_contact', label: 'Contact with TB', says: ['(?:someone|somebody|person|family member|brother|sister|wife|husband|mother|father|child) (?:at home |in the house )?(?:has|had|with) (?:tb|tuberculosis)', '(?:tb|tuberculosis) contact', 'household contact', 'contact with (?:a )?(?:tb|tuberculosis)'] },
  { key: 'asthma', label: 'Asthma', says: ['asthma(?:tic)?'] },
  { key: 'sickle_cell', label: 'Sickle cell', says: ['sickle ?cell', 'sickler'] },
  { key: 'pregnant', label: 'Pregnant', says: ['pregnan(?:t|cy)', 'expecting a baby'] },
  { key: 'smoking', label: 'Smoking', says: ['smok(?:es|er|ing)', 'cigarettes?'] },
  { key: 'alcohol', label: 'Alcohol', says: ['drinks? alcohol', 'alcohol(?:ic)?', 'drinks? (?:a lot|heavily)'] },
  { key: 'malaria_recent', label: 'Recent malaria', says: ['(?:treated|had|has had) (?:for )?malaria', 'malaria (?:last|recently)'] },
  { key: 'kidney', label: 'Kidney disease', says: ['kidney (?:disease|problem|failure)', 'renal (?:disease|failure)'] },
];

// Common medicines in Ghanaian primary care, for spotting names in the conversation only.
// This list never suggests a medicine; suggestions come only from the clinician-only panel.
export const MEDICINES: string[] = [
  'paracetamol', 'ibuprofen', 'diclofenac', 'aspirin', 'amoxicillin', 'augmentin', 'co-amoxiclav', 'azithromycin', 'erythromycin', 'ciprofloxacin',
  'metronidazole', 'doxycycline', 'ceftriaxone', 'cefuroxime', 'cotrimoxazole', 'septrin', 'artemether', 'lumefantrine', 'coartem', 'artesunate', 'amodiaquine',
  'metformin', 'glibenclamide', 'gliclazide', 'insulin', 'amlodipine', 'nifedipine', 'lisinopril', 'losartan', 'hydrochlorothiazide', 'atenolol', 'methyldopa',
  'salbutamol', 'prednisolone', 'beclomethasone', 'omeprazole', 'ranitidine', 'folic acid', 'ferrous sulphate', 'iron tablets', 'vitamin', 'albendazole',
  'isoniazid', 'rifampicin', 'pyrazinamide', 'ethambutol', 'tb drugs', 'tld', 'dolutegravir', 'tenofovir', 'efavirenz', 'herbal (?:medicine|mixture|drink)s?',
];
