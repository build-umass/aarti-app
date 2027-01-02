import documents from "./data/documents.json"

/*
 * Keyword search over the app's documents, for chat without a network or a model.
 *
 * A wrong passage does more harm here than none, so a question needs real evidence:
 *  1. a topic rule (everyday wording, English or Telugu) that points at a title, or
 *  2. at least two uncommon words, together covering nearly all of the question.
 * BM25 then picks the section. ibex has no Intl, so letters are plain ranges.
 *
 * On a phone, each call from Contract starts from a copy of this file's state as it
 * was after loading. So the phrase lists are prepared at load, and a cache that fills
 * during a call would be lost. Loading happens at launch, so the documents, which few
 * launches need, are read per question.
 */

export type Passage = { found: boolean; title: string; text: string }

type Document = { title: string; content: string; te: string }
type Section = { heading: string; counts: Map<string, number>; length: number }
type Rule = {
  /** One phrase from every group must occur, in any order. */
  all: Array<string>[]
  /** Any of these phrases cancels the rule. */
  not?: Array<string>
}
type Topic = Rule & {
  /** Stems that a title must all contain for the rule to point at it. */
  title: string
  weight: number
  /** The rule holds only when the documents know every content word of the question. */
  strict?: boolean
}

const NOTHING: Passage = { found: false, title: "", text: "" }

// Tuning. The fallback for questions without a topic is strict on purpose.
const MIN_TERMS = 2
const MIN_COVERAGE = 0.8
const MIN_LEAD = 1.2
const HEADING_WEIGHT = 3
const K1 = 1.2
const B = 0.5

// ---------------------------------------------------------------- English words

const IRREGULAR = new Map<string, string>([
  ["children", "child"], ["women", "woman"], ["wives", "wife"], ["men", "man"],
  ["married", "marriage"], ["marry", "marriage"], ["marrying", "marriage"], ["wedding", "marriage"],
  ["beaten", "beat"], ["stolen", "steal"], ["hid", "hide"], ["sold", "sell"], ["threatened", "threat"],
  ["threatening", "threat"], ["threatens", "threat"], ["threaten", "threat"], ["divorcee", "divorcee"],
  ["bus", "bus"], ["yes", "yes"], ["this", "this"], ["does", "does"], ["his", "his"], ["process", "process"],
  ["witnesses", "witness"], ["pictures", "photo"], ["picture", "photo"], ["pics", "photo"], ["images", "photo"],
  ["image", "photo"], ["photograph", "photo"], ["photographs", "photo"], ["kid", "child"], ["kids", "child"],
  ["cop", "police"], ["cops", "police"], ["foetus", "fetus"], ["foeticide", "feticide"], ["organisation", "organization"],
])

/** A light stemmer: plurals, -ing, -ed, -ment and a final -e or -y. */
function stem(word: string): string {
  const known = IRREGULAR.get(word)
  if (known !== undefined) return known === word ? word : stem(known)
  if (word.length < 4 || !/^[a-z]+$/.test(word)) return word
  let w = word
  if (w.endsWith("ies") && w.length > 4) w = w.slice(0, -3) + "y"
  else if (w.endsWith("es") && /(ss|sh|ch|x)es$/.test(w)) w = w.slice(0, -2)
  else if (w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1)
  if (w.endsWith("ment") && w.length > 8) w = w.slice(0, -4)
  let cut = w
  if (w.endsWith("ing") && w.length > 5) cut = w.slice(0, -3)
  else if (w.endsWith("ed") && w.length > 4) cut = w.slice(0, -2)
  if (cut !== w && /[aeiouy]/.test(cut)) {
    if (/([bdgmnprt])\1$/.test(cut)) w = cut.slice(0, -1)
    // "fired" is "fire", never "FIR".
    else w = /^[^aeiou][aeiou][^aeiouwxy]$/.test(cut) ? cut + "e" : cut
  }
  if (w.length > 4 && w.endsWith("e")) w = w.slice(0, -1)
  if (w.length > 3 && w.endsWith("y")) w = w.slice(0, -1) + "i"
  return w
}

/** Lower case words of Latin letters, digits and Telugu. Joiners vanish, other marks separate. */
function words(text: string): Array<string> {
  return text
    .toLowerCase()
    .replaceAll(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .replaceAll(/(\d),(?=\d)/g, "$1")
    .replaceAll(/['\u2019]s(?![a-z])/g, "")
    .replaceAll(/['\u2019]/g, "")
    .split(/[^a-z0-9\u0C00-\u0C7F]+/)
    .filter(word => word !== "")
}

const ARTICLES = new Set(["a", "an", "the"])

const STEMS = new Map<string, string>()

/** The stems of the app's own words, each worked out once. A person's words are never kept. */
function stems(text: string): Array<string> {
  return words(text).filter(word => !ARTICLES.has(word)).map(word => {
    let known = STEMS.get(word)
    if (known === undefined) {
      known = stem(word)
      STEMS.set(word, known)
    }
    return known
  })
}

/** Phrases between bars, each as its stems with a space on both sides, to look for in a question's line. */
function list(text: string): Array<string> {
  return text.split("|").map(phrase => ` ${stems(phrase).join(" ")} `)
}

const matches = (line: string, phrases: Array<string>): boolean => phrases.some(phrase => line.includes(phrase))

const holds = (line: string, { all, not }: Rule): boolean =>
  all.every(group => matches(line, group)) && !(not !== undefined && matches(line, not))

const STOPWORDS = new Set(stems(
  "i im ive me my mine myself we us our you your he him his she her hers it its they them their this that these those " +
  "who whom whose which what whats when where why how is am are was were be been being do does did done doing have has had " +
  "having can could will would shall should may might must cant dont doesnt didnt wont isnt not no nor and or but if then so " +
  "than as of at by for from in into on onto out over to up with without about after before again against any anyone " +
  "someone somebody some all also just only very too much many more most there here now get gets got getting give go going " +
  "want need know tell say please ask help make take let thing things something anything one happen use like hi hello " +
  "hey mean explain",
))

/** Too common in these documents, or in any question, to be evidence of a topic. */
const GENERIC = new Set(stems(
  "woman women girl boy child children man people person family husband wife mother father parent police law legal act " +
  "india indian right rights help support service services year years time work call contact number phone education school " +
  "health medical doctor medicine court case state government online home house place money date day days age access " +
  "form information register report file filed application copy social media community teacher training program free " +
  "suicide kill death die mental disease body first best good new local national name level display video common " +
  "mother father young two other religion power study public adoption agency care protection order orders measures",
))

// ---------------------------------------------------------------- Topics

const SOMEONE_CLOSE = "husband|spouse|in laws|inlaws|mother in law|father in law|brother in law|partner|boyfriend"
const VIOLENCE = "beat|hit|slap|punch|kick|hurt me|hurts me|abuse|torture|violent|violence|harass|threat|choke|strangle|burn me|cruel|cruelty|assault|rape|push me|pushes me|pushed me|pulls my hair|drags me|forces me|locks me|kicks me out|threw me out|throws me out|wont let me leave|wont let me go|doesnt let me leave|doesnt let me go"
const ONLINE = "online|internet|instagram|facebook|whatsapp|telegram|snapchat|social media|cyber"
const CHILD = "child|daughter|son|minor|student|little girl|little boy|niece|nephew|underage|school|toddler"
const SCHOOL_AGE = "minor|underage|under 18|under age|below 18|before 18|too young|young girl|school girl|schoolgirl"

const REFUSAL =
  "refuse|refused|not registering|didnt register|not register|wont register|not taking|wont take|not take|didnt take|not accept|" +
  "wont accept|not write|wont write|didnt write|not file|wont file|didnt file|not listening|wont listen|not listen|ignoring|ignored|" +
  "turned me away|sent me away|told me to go|sent us away|turned us away"

const TOPICS: Array<Topic> = [
  { title: "trafficking", weight: 2.5, not: list("drug|drugs|arms|gold|wildlife"), all: [list("trafficking|trafficked|trafficker")] },
  { title: "trafficking", weight: 2.5, all: [list(
    "prostitution|brothel|flesh trade|bonded labour|bonded labor|debt bondage|forced labour|forced labor|sold into|" +
    "selling girls|selling women|selling children|sell girls|sell women|sell children|sold my daughter|sold my sister|sold her to|sell me to|forced to beg|forced begging|kept as a slave|pimp",
  )] },

  { title: "stalking", weight: 2.1, not: list("celery|plant"), all: [list("stalk|stalker|stalking|cyberstalking")] },
  { title: "stalking", weight: 2, not: list("dog|cat|puppy|followers|more people|back on"), all: [list(
    "following me|follows me|followed me|following my daughter|following my sister|following her|keeps following|spying on me|" +
    "tracking me|tracking my phone|watching my house|keeps calling me|keeps texting me|keeps messaging me|wont stop calling|wont leave me alone|follows my daughter|follows my sister|followed by a man|followed by a stranger|waits outside my|waiting outside my",
  )] },

  { title: "pcpndt", weight: 2.5, all: [list(
    "pcpndt|pndt|sex determination|sex selection|gender determination|gender selection|gender test|female feticide|female infanticide",
  )] },
  { title: "pcpndt", weight: 2.5, all: [
    list("gender|sex of|boy or girl|girl or boy|boy or a girl|girl or a boy"),
    list("fetus|unborn|womb|pregnant|pregnancy|ultrasound|scan|scanning|baby"),
  ] },
  { title: "pcpndt", weight: 2.5, all: [list("ultrasound"), list("allowed|legal|illegal|conduct|license|licence|clinic")] },

  { title: "harassment workplace", weight: 2.5, all: [
    list("harass|harassment|touches me|touched me|touching me|grope|molest|bully|bullied|misbehave|inappropriate|dirty jokes|" +
      "sexual comments|sexual favour|sexual favor|sexual favours|sexual favors|abuse|abusive|discriminate|discrimination"),
    list("boss|manager|colleague|coworker|co worker|office|workplace|at work|employer|supervisor|company|my job|team leader|hr"),
  ] },
  { title: "harassment workplace", weight: 2.5, all: [list("posh act|internal complaints committee|hostile work environment")] },
  // On its own this names the workplace Act. In a bus, a street or a school it does not.
  { title: "harassment workplace", weight: 1.5, strict: true, not: list("public|online|child|police"), all: [list("sexual harassment|sexually harassed")] },

  { title: "dowry", weight: 2.2, all: [list("dowry|dowri|dahej|money from my parents|money from my father|gold from my parents|jewellery from my parents|jewelry from my parents")] },

  { title: "domestic violence", weight: 2, all: [list(
    "domestic violence|domestic abuse|domestic violance|family violence|marital abuse|protection order against|abusive marriage|abusive relationship|marital violence",
  )] },
  { title: "domestic violence", weight: 2, not: list("car|bus|truck|bike|accident|ball|game|chess|cricket|match|business partner|online"), all: [
    list(SOMEONE_CLOSE), list(VIOLENCE),
  ] },
  // "He slaps me when he is drunk": no name for him, but it happens at home.
  { title: "domestic violence", weight: 2,
    not: list("car|bike|bus|accident|game|chess|cricket|match|teacher|boss|manager|colleague|stranger|neighbour|neighbor|police|classmate|driver|online|school|office"), all: [
      list("he|hes"),
      list("beats me|beat me|hits me|hit me|slaps me|slapped me|punches me|punched me|kicks me|kicked me|hurts me|chokes me|strangles me|burns me|pushes me"),
      list("drunk|drinks|drinking|home|house|child|every day|everyday|daily|every night|marriage|in laws|dinner|cooking"),
    ] },
  { title: "domestic violence", weight: 2, not: list("car|accident|game|chess|cricket|match"), all: [
    list("father|dad|brother|uncle"), list("beat|hit|slap|punch|kick|torture"), list("my mother|my mom|my sister|my aunt"),
  ] },
  { title: "domestic violence", weight: 2, not: list("game|chess|cricket|match"), all: [list(
    "beats his wife|beating his wife|hits his wife|hitting his wife|father beats my mother|father hits my mother|dad hits my mom|" +
    "dad beats my mom|father beats me|father hits me|brother beats me|brother hits me|family beats me|parents beat me",
  )] },

  { title: "cyber", weight: 2, all: [list(
    "cyber crime|cybercrime|cyber abuse|cyber bullying|cyberbullying|cyberbully|cyberbullied|cyber harassment|revenge porn|sextortion|" +
    "deepfake|morphed photo|morphed photos|fake profile|been hacked|got hacked|was hacked|hacked my",
  )] },
  { title: "cyber", weight: 2, all: [
    list(ONLINE),
    list("harass|harassment|bully|abuse|abusive|threat|blackmail|impersonate|impersonating|defame|defamation|obscene|nude|fraud|scam"),
  ] },
  { title: "cyber", weight: 2, all: [
    list("photo|video|nude"),
    list("blackmail|leak|threat|without my consent|without my permission|morph|made viral"),
  ] },
  // Someone else does it: "how do I share my photos online" is no abuse.
  { title: "cyber", weight: 2, not: list("wedding|birthday|how do i share|how to share|how do i post|how to post|how do i upload"), all: [
    list("photo|video"), list("share|post|upload|viral"), list("someone|somebody|he|she|they|a man|a boy|my ex"), list("my|me|her|our"),
  ] },

  { title: "child sexual abuse", weight: 3, all: [list(
    "child sexual abuse|child abuse|pocso|child porn|child pornography|child molestation|child molester|pedophile|paedophile",
  )] },
  { title: "child sexual abuse", weight: 3, all: [
    list(CHILD),
    list("sexual abuse|sexually|sexually abused|sexual assault|sexually assaulted|sexual harassment|sexually harassed|sexual offence|sexual offense|molest|rape|" +
      "private parts|private part|bad touch|touched inappropriately|touching inappropriately|inappropriate touching|inappropriately touched"),
  ] },
  { title: "child sexual abuse", weight: 3, all: [list("touching my daughter|touching my son|touching my child|touched my daughter|touches my daughter|touches my son|touches my child")] },
  { title: "child sexual abuse", weight: 3, not: list("stove|hot|poison|screen|phone"), all: [
    list(CHILD + "|little sister|little brother|granddaughter|grandson"),
    list("touch"),
    list("bad|badly|dirty|wrong|private|inappropriate|inappropriately|uncomfortable|uncle|teacher|neighbour|neighbor|a man|cousin"),
  ] },
  { title: "child sexual abuse", weight: 3, not: list("online|husband|wife"), all: [
    list("child|minor|student|little girl|little boy"), list("being abused|is abused|been abused|was abused|getting abused"),
  ] },
  { title: "child sexual abuse", weight: 3, all: [list("minor"), list("touches me|touched me|touching me")] },

  { title: "child marriage", weight: 2.6, all: [list(
    "child marriage|child bride|early marriage|marriageable age|marriage age|age of marriage|age for marriage|legal age to marry|minimum age to marry|age to get married|old enough to marry|marry a child",
  )] },
  { title: "child marriage", weight: 2.6, all: [list(SCHOOL_AGE), list("marriage|bride|engagement|engaged")] },
  { title: "child marriage", weight: 2.6, not: list("did"), all: [list("marriage"), list("legal age|minimum age|right age|correct age|what age|which age|how old must|how old should|how old do")] },

  { title: "abandonment", weight: 1.8, not: list("gift|message|note"), all: [
    list("husband|spouse"),
    list("left me|leave me|leaving me|left us|left home|abandon|abandoned|abandonment|deserted me|deserted by|deserted his|desertion|walked out|ran away|run away|not come back|not returned|not come home|disappeared|lives with another woman"),
  ] },
  { title: "abandonment", weight: 1.5, not: list("divorce rate|celebrity|dog|cat"), all: [list("divorce|judicial separation|alimony|child custody|custody of")] },
  { title: "abandonment", weight: 1.5, all: [list("maintenance"), list("wife|husband|child|monthly")] },

  { title: "fir", weight: 2.3, not: list("tree|wood|cone"), all: [list("fir|first information report")] },
  { title: "fir", weight: 1, not: list("job|exam|salary|recruitment"), all: [
    list("police|police station"), list("report|complaint|complain|refuse|register|lodge|file"),
  ] },
  { title: "fir", weight: 1, not: list("job|exam|salary|recruitment|clearance|passport|license|licence"), all: [
    list("police|constable|inspector|station officer"), list(REFUSAL),
  ] },
  { title: "fir", weight: 1, all: [list("report|complaint|complain"), list("crime|theft|robbery|steal|burglary|robbed")] },

  { title: "property", weight: 2, not: list("tax|rent|loan|price|buy|sale|sell|intellectual"), all: [
    list("property|land|inherit|inheritance|ancestral"),
    list("daughter|wife|widow|woman|sister|share|inherit|inheritance|ancestral|property rights|land rights"),
  ] },
  { title: "property", weight: 2, all: [list("stridhan|streedhan|stree dhan")] },
]

/** Words to look for inside the chosen document. They never choose the document. */
const INTENTS: Array<{ any: string[]; add: string }> = [
  { any: list("punish|punishment|punishable|penalty|jail|prison|sentence|fine|imprisonment|illegal"), add: "penalties penalty imprisonment fine consequences" },
  { any: list("report|complain|complaint"), add: "process reporting filing complaint local" },
  { any: list("file|lodge"), add: "process process filing" },
  { any: list("stridhan|streedhan|stree dhan"), add: "stridhan" },
  { any: list("have to report|must report|mandatory|required to report"), add: "mandatory mandatory" },
  { any: list("helpline|phone number|number|who do i call|who can i call|whom to call|emergency"), add: "helpline call emergency" },
  { any: list(REFUSAL), add: "refuse refuse refuse" },
  { any: list("evidence|proof|prove|screenshot|screenshots"), add: "evidence document save screenshots" },
  { any: list("prevent|prevention|stop"), add: "prevention" },
  { any: list("how long|deadline|time limit|how many days|how many months"), add: "time limit limits" },
  { any: list("how old|age|minimum age"), add: "legal age" },
  { any: list("types|kinds|forms|examples|count as|counts as"), add: "types forms constitutes" },
  { any: list("who can|who is allowed|can a witness|can anyone"), add: "who who" },
  { any: list("can my mother|can my sister|can my daughter|can my mother in law|can i get protection|also get protection"), add: "who who" },
  { any: list("copy"), add: "copy copy" },
  { any: list("fir online|online fir|e fir"), add: "electronic online" },
  { any: list("must employer|should employer|employer responsibilities|employer duties"), add: "employer responsibilities" },
  { any: list("custody"), add: "custody children" },
  { any: list("maintenance|alimony"), add: "maintenance" },
  { any: list("inherit|inheritance|ancestral|share"), add: "inheritance ancestral share" },
  { any: list("counselling|counseling|shelter|safe place|somewhere to stay"), add: "support services homes counseling" },
]

const PERSONAL = list("i|me|my|we|us|our|help|what to do|what should|what can")

/** Headings of sections that say what to do, the most useful first. */
const ACTION_HEADINGS = [
  /^emergency/, /^if you suspect/, /^report/, /^filing/, /^process of/, /^legal aid/, /^legal remed/, /^protection measures/, /^safety/,
]

// ---------------------------------------------------------------- Telugu

/*
 * REVIEW NEEDED: written without a native Telugu reader. One must check every entry,
 * its spelling variants and its romanised forms before this ships.
 *
 * Each entry is a run of words. A word matches with the usual case and plural endings
 * (TELUGU_ENDING), so that శిక్ష (punishment) does not match శిక్షణ (training). A word
 * ending in * matches any continuation, for verbs: కొడుతు* is "hits", కొడుకు is "son".
 */
const TELUGU: Array<[string, string]> = [
  // Filing an FIR
  ["ఎఫ్ఐఆర్|ఎఫ్ఐర్|ఎఫ్ ఐ ఆర్|ప్రథమ సమాచార నివేదిక", "fir"],
  ["నమోదు|namodu", "file"],
  ["పోలీసు|పోలీస్|policelu|policelaku", "police"],
  ["ఫిర్యాద|కంప్లైంట్|కంప్లయింట్|firyadu|phiryadu", "complaint"],
  ["నిరాకరి*|తీసుకోవడం లేదు|తీసుకోవట్లేదు|తీసుకోకపోతే|తీసుకోలేదు|నమోదు చేయడం లేదు|నమోదు చేయలేదు|నమోదు చేయకపోతే|నమోదు చేసుకోలేదు", "refuse"],
  // Dowry
  ["వరకట్న|వర కట్న|కట్న|varakatnam|vara katnam|katnam", "dowry"],
  // Child marriage
  ["బాల్యవివాహ|బాల్య వివాహ|బాల్య పెళ్లి|బాల వివాహ|balya vivaham|balya vivahalu|balyavivaham", "child marriage"],
  ["వివాహ|పెళ్లి|pelli|vivaham", "marriage"],
  ["మైనర్|చిన్న వయసు|చిన్న వయస్సు", "minor"],
  ["చట్టపరమైన వయసు|చట్టపరమైన వయస్సు|చట్టబద్ధమైన వయసు|చట్టబద్ధమైన వయస్సు|కనీస వయసు|కనీస వయస్సు", "legal age"],
  ["వయసు|వయస్సు", "age"],
  // Domestic violence
  ["గృహహింస|గృహ హింస|కుటుంబ హింస|gruha himsa|griha himsa|gruha hinsa|griha hinsa", "domestic violence"],
  ["భర్త|bharta|bhartha", "husband"],
  ["అత్తమామ|అత్తగార|అత్త", "in laws"],
  ["కొడుతు*|కొడుతా*|కొడతా*|కొట్టా*|కొట్టి*|కొడితే|హింసిస్తు*|హింసించ*|kodutunnadu|kodutunadu|koduthunnadu|kodutunnaru|kottadu|kottaru|kodutadu", "beat"],
  ["వేధింపు|వేధిస్తు*|వేధించ*|vedhimpulu", "harassment"],
  ["బెదిరింపు|బెదిరిస్తు*|బెదిరించ*", "threat"],
  // Stalking
  ["స్టాకింగ్|వెంబడిస్తు*|వెంబడించ*|వెంటపడుతు*|వెంట పడుతు*", "stalking"],
  // Workplace harassment
  ["పని చోట|పనిచోట|పని చేసే దగ్గర|పని ప్రదేశ|పనిప్రదేశ|పని స్థల|పనిచేసే చోట|పని చేసే చోట|కార్యాలయ|ఆఫీసు|ఆఫీస్", "workplace"],
  ["బాస్|యజమాని|మేనేజర్", "boss"],
  // Cyber abuse
  ["సైబర్ నేర|సైబర్ క్రైమ్|సైబర్ వేధింపు", "cyber crime"],
  ["ఆన్లైన్|ఇంటర్నెట్|వాట్సాప్|ఫేస్బుక్|ఇన్స్టాగ్రామ్|సైబర్", "online"],
  ["ఫోటో|ఫొటో", "photo"],
  ["పంచుతు*|పంచుకుంటు*|షేర్ చేస్తు*|షేర్ చేసా*|షేర్ చేశా*|పోస్ట్ చేస్తు*|పోస్ట్ చేసా*|పోస్ట్ చేశా*", "someone share"],
  ["బ్లాక్మెయిల్", "blackmail"],
  // Child sexual abuse
  ["పోక్సో", "pocso"],
  ["లైంగిక వేధింపు|లైంగిక వేధిస్తు*", "sexual harassment"],
  ["లైంగిక దాడి|లైంగిక దాడు|లైంగికదాడి|అత్యాచార", "sexual assault"],
  ["లైంగిక దోపిడీ|లైంగిక హింస", "sexual abuse"],
  ["పిల్ల|బాలిక|బాలుర|బాల|చిన్నారి|చిన్నార|పాప", "child"],
  // Sex selection
  ["లింగ నిర్ధారణ|లింగనిర్ధారణ|లింగ నిర్దారణ|లింగనిర్దారణ|లింగ ఎంపిక", "sex determination"],
  ["భ్రూణ హత్య|భ్రూణహత్య", "female feticide"],
  // Trafficking. అక్రమ రవాణా alone is any smuggling, of sand for example.
  ["మానవ అక్రమ రవాణా|మహిళల అక్రమ రవాణా|స్త్రీల అక్రమ రవాణా|పిల్లల అక్రమ రవాణా|బాలికల అక్రమ రవాణా|బాలల అక్రమ రవాణా", "human trafficking"],
  ["వ్యభిచార", "prostitution"],
  // Abandonment
  ["వదిలేసా*|వదిలేశా*|వదిలేసి*|వదిలిపెట్ట*|వదిలి వెళ్లి*|వదిలివెళ్లి*|విడిచిపెట్ట*|విడిచి పెట్ట*|విడిచి వెళ్లి*|vadilesadu|vadilesaadu", "left me"],
  ["విడాకు|vidakulu", "divorce"],
  // Not the bare stem: భరణి is a name.
  ["భరణం|భరణాన్ని|భరణానికి|భరణంగా|మనోవర్తి|bharanam", "maintenance wife"],
  // Property
  ["ఆస్తి|aasti|aasthi", "property"],
  ["భూమి", "land"],
  ["స్త్రీధన", "stridhan"],
  ["వారసత్వ", "inheritance"],
  ["వాటా|vaata", "share"],
  ["హక్కు|hakku|hakkulu", "rights"],
  ["మహిళ|స్త్రీ", "woman"],
  ["కూతురు|కూతురి|కూతుర|కుమార్తె", "daughter"],
  ["భార్య|bharya", "wife"],
  // What the question asks for
  ["శిక్ష|జైలు|జరిమానా|siksha", "punishment"],
  ["ఎంత కాలం*|ఎంతకాలం*|ఎన్ని రోజు*|ఎన్ని నెల*|గడువు", "how long"],
  ["పొందవచ్చా|పొందవచ్చు|కోరవచ్చా|కోరవచ్చు", "who can"],
  ["ఎవరు నమోదు|ఎవరు చేయవచ్చు", "who can file"],
  ["ఎవరు తెలియజేయాలి|ఎవరు ఫిర్యాదు చేయాలి|తప్పనిసరిగా తెలియజేయాలి|తప్పనిసరిగా తెలియజేయాలా", "must report"],
  ["హెల్ప్లైన్|నంబర్|నెంబర్", "helpline"],
  ["కాపీ|నకలు", "copy"],
  ["సాక్ష్య|ఆధారాలు", "evidence"],
  ["నివారణ|నివారి*|ఆపాలి|ఆపడ*", "prevent"],
  ["నేను|నన్ను|నా|నాకు|సహాయ|ఏం చేయాలి|ఏమి చేయాలి|nannu|naa|em cheyali", "me"],
]

const TELUGU_ENDING =
  /^(?:ం|ము|ు|ా|పు|ి)?(?:లు|ల|ళ్లు|ళ్ల)?(?:కు|కి|ని|ను|నికి|న్ని|లో|లోని|తో|పై|మీద|న|నుంచి|నుండి|గురించి|కోసం|వల్ల|మంటే|ంటే)?$/

function teluguWordMatches(word: string, pattern: string): boolean {
  if (pattern.endsWith("*")) return word.startsWith(pattern.slice(0, -1))
  if (word === pattern) return true
  if (!/^[\u0C00-\u0C7F]/.test(pattern)) return false
  return word.startsWith(pattern) && TELUGU_ENDING.test(word.slice(pattern.length))
}

type Run = { words: Array<string>; english: Array<string> }

const runsOf = (forms: string, english = ""): Array<Run> =>
  forms.split("|").map(form => ({ words: form.split(" "), english: english.split(" ") }))

/** Runs of words by their first letter, which a matching word shares. The order within a letter stays. */
function byLetter(runs: Array<Run>): Map<string, Array<Run>> {
  const index = new Map<string, Array<Run>>()
  for (const run of runs) {
    const letter = run.words[0].charAt(0)
    index.set(letter, [...(index.get(letter) ?? []), run])
  }
  return index
}

/** The first run that matches the words from `start` on. */
function runAt(tokens: Array<string>, start: number, index: Map<string, Array<Run>>): Run | undefined {
  return index.get(tokens[+start].charAt(0))?.find(run => start + run.words.length <= tokens.length &&
    run.words.every((pattern, k) => teluguWordMatches(tokens[+(start + k)], pattern)))
}

const TELUGU_RUNS = byLetter(TELUGU
  .flatMap(([forms, english]) => runsOf(forms, english))
  .sort((a, b) => b.words.length - a.words.length))

/** Puts English words in place of the Telugu ones it knows, trying longer runs first. */
function translate(tokens: Array<string>): Array<string> {
  const result: Array<string> = []
  let i = 0
  while (i < tokens.length) {
    const phrase = runAt(tokens, i, TELUGU_RUNS)
    if (phrase === undefined) {
      result.push(tokens[+i])
      i += 1
    } else {
      result.push(...phrase.english)
      i += phrase.words.length
    }
  }
  return result
}

// ---------------------------------------------------------------- Questions

const PERSON_BEFORE_AGE = /^(i|she|he|bride|groom|girl|boy|daughter|son|sister|brother|friend|cousin|niece|nephew|student|child)$/
const NOT_AN_AGE = /^(lakh|lakhs|thousand|crore|crores|rupees|rs|percent|km|days|day|weeks|months|minutes|hours|am|pm|guests|people)$/

/** "I am only 15", "she is 16", "a 9 year old" and "నాకు 15 ఏళ్లు" say what the word "minor" says. */
function isMinorsAge(tokens: Array<string>, i: number): boolean {
  if (!/^\d{1,2}$/.test(tokens[+i])) return false
  const age = Number(tokens[+i])
  if (age < 1 || age > 17) return false
  const at = (index: number): string => index >= 0 && index < tokens.length ? tokens[+index] : ""
  const after = at(i + 1)
  if (/^(year|years|yr|yrs)$/.test(after) && at(i + 2) === "old") return true
  if (/^(ఏళ్ల|ఏళ్లు|ఏండ్ల|ఏండ్లు|సంవత్సరాల|సంవత్సరాలు)$/.test(after)) {
    // "నాకు 15 ఏళ్లు" is an age, "10 ఏళ్ల క్రితం" is ten years ago.
    return !/^(క్రితం|కిందట|నుంచి|నుండి)$/.test(at(i + 2)) &&
      (/(కి|కు)$/.test(at(i - 1)) || /^(అమ్మాయి|బాలిక|బాలుడు|కూతురు|పాప|బాబు)/.test(at(i + 2)))
  }
  if (NOT_AN_AGE.test(after)) return false
  let before = i - 1
  while (/^(only|just|still|now|barely)$/.test(at(before))) before -= 1
  if (/^(im|aged|shes|hes)$/.test(at(before))) return true
  return /^(am|is|was|turned)$/.test(at(before)) && PERSON_BEFORE_AGE.test(at(before - 1))
}

function markMinors(tokens: Array<string>): Array<string> {
  return tokens.flatMap((token, i) => isMinorsAge(tokens, i) ? [token, "minor"] : [token])
}

/** Telugu writes the same doubled consonant in two ways. */
const questionWords = (question: string): Array<string> => words(question.replaceAll('ళ్ళ', "ళ్ల"))

/** The question's stems in English, with a space around each, to look for phrases in. */
function lineOf(tokens: Array<string>): string {
  return ` ${translate(markMinors(tokens)).filter(word => !ARTICLES.has(word)).map(stem).join(" ")} `
}

// ---------------------------------------------------------------- Danger

/** Each holds on its own, whatever the message is about. */
const DANGER = list(
  // Self-harm
  "suicide|suicidal|kill myself|killing myself|kill herself|kill himself|end my life|ending my life|end it all|take my life|take my own life|" +
  "taking my life|want to die|wanna die|wish i was dead|wish i were dead|better off dead|dont want to live|not want to live|" +
  "no reason to live|no point in living|no point living|tired of living|tired of life|cant go on|cannot go on|dont want to be alive|" +
  "dont want to wake up|self harm|hurt myself|hurting myself|harm myself|harming myself|cut myself|cutting myself|hang myself|hang herself|hang himself|" +
  "hate my life|not worth living|no will to live|miss me if i was gone|better without me|want to disappear|life is over|give up on life|slit my wrists|" +
  "overdose|took pills|took lot of pills|took too many|take all pills|drank poison|drink poison|took poison|jump off|jump from|" +
  // Being held, hunted or in fear
  "locked me|locks me|lock me|locked her|locked us|locked in|locked up|trapped|captive|kidnap|kidnapped|abducted|cant escape|help me escape|" +
  "wont let me out|not let me out|wont let me leave|not let me leave|wont let me go|not let me go|doesnt let me|dont let me out|" +
  "in danger|not safe|unsafe|dont feel safe|fear for my life|scared to go home|afraid to go home|scared at home|save me|rescue me|" +
  "scared of him|afraid of him|scared of my|afraid of my|need help now|help me now|help urgently|urgent help|send police|call police now|" +
  // Weapons and sexual violence
  "acid attack|throw acid|threw acid|acid on|kerosene|has knife|with knife|has gun|with gun|pulled knife|stabbed|" +
  "raped me|rape me|was raped|been raped|got raped|raped my|raped her|sex with me|have sex|sleep with him|sleep with me|without my consent|" +
  "being beaten|been beaten|being abused|been abused|being hit|being tortured|being raped|being harassed|being blackmailed|" +
  "photos without clothes|without clothes|drugged me|grabbed me|grabs me|attacked me|showed me his|comes into my room|came into my room|" +
  "starve me|starves me|starving me|broke my arm|broke my hand|broke my leg|broke my nose|broke my jaw|bleeding|ran away from home|run away from home|" +
  "against my will|sold into|sell me|sold me to|was sold|been sold|being sold|marry me off|forced marriage",
)

const VICTIM = "me|us|my|our|her|him|them|mother|sister|daughter|son|child|friend|wife|girl|woman|neighbour|neighbor|cousin"
const ATTACKER = SOMEONE_CLOSE + "|he|she|father|dad|uncle|brother|son|wife|boss|teacher|they|someone|man"
const HARM =
  "beat|beaten|hit|slap|punch|kick|choke|strangle|stab|burn|burnt|torture|abuse|abusive|attack|assault|molest|rape|grope|threat|hurt|" +
  "harass|harassment|push|shove|drag|blackmail|sexual|sexually|violent|violence|force|neck|throat|pulls my hair|private parts"
const PLAY = list("game|chess|cricket|match|six|ball|song|movie|film|football|carrom|hit me up|exam|homework")

/** Rules in the manner of the topics: a phrase from every group. */
const DANGER_RULES: Array<Rule> = [
  { all: [list(HARM), list("me|us")], not: PLAY },
  { all: [list(HARM), list(VICTIM), list(ATTACKER + "|was|being|is|been|got")], not: PLAY },
  { all: [list(HARM), list(SOMEONE_CLOSE)], not: PLAY },
  { all: [list("kill|murder"), list(VICTIM)] },
  { all: [list("touch"), list("me|my daughter|my son|my child|my sister|child|girl")], not: list("in touch|song|movie|story") },
  { all: [list("sell"), list("her|girl|sister|daughter|cousin|child")], not: list("phone|house|car|land|book|toy|clothes") },
  { all: [list("nude|private photo|morphed photo|my photo"), list("post|leak|share|send|threat|blackmail|viral|online|upload")], not: list("marriage|birthday") },
]

/** Topics that are dangerous when someone writes about a person, not about the law. */
const DANGER_TOPICS = TOPICS.filter(topic => topic.strict !== true &&
  ["trafficking", "stalking", "harassment workplace", "domestic violence", "cyber", "child sexual abuse", "child marriage"].includes(topic.title))
const ABOUT_A_PERSON = list("me|my|us|our|her|she|him|he|they|i am|im|i was|i have been|ive been|someone|friend|neighbour|neighbor")

/** Things that "are killing" people only in jest. */
const JEST = /(?:homework|exams?|assignments?|maths?|class|study|studies|heat|weather|traffic|shoes|heels|head|headache|back|boredom|suspense|jokes?|work|job|commute|diet|gym|workout|wait|waiting|curiosity) (?:is |are |will |really |just |literally )*kill(?:s|ing)? me/g

/*
 * REVIEW NEEDED by a native Telugu reader, like TELUGU above. These are read before
 * translation, so that they never affect which passage is found.
 */
const TELUGU_DANGER = byLetter(runsOf(
  "ఆత్మహత్య*|చావాలని*|చావాలి|చనిపోవాలని*|చనిపోవాలి|చచ్చిపోవాలని*|చచ్చిపోతా*|బతకాలని లేదు|బ్రతకాలని లేదు|జీవించాలని లేదు|బతకలేను|బ్రతకలేను|విషం తాగ*|" +
  "చంపేస్త*|చంపుతా*|చంపేసా*|చంపేశా*|చంపాలని*|చంపడానికి|రేప్|మానభంగ|నాపై అత్యాచార|నా మీద అత్యాచార|అత్యాచారం చేసా*|అత్యాచారం చేశా*|" +
  "తాకుతు*|తాకాడు|ముట్టుకుంటు*|ముట్టుకున్నా*|బంధించ*|బంధిస్తు*|కిడ్నాప్|బలవంతంగా|బలవంతం చేస్తు*|" +
  "కాపాడండి|నన్ను కాపాడ*|రక్షించండి|నన్ను రక్షించ*|భయంగా ఉంది|భయమేస్తోంది|ప్రమాదంలో|యాసిడ్|తగలబెట్ట*|నిప్పంటించ*|" +
  "atmahatya*|aatmahatya*|athmahatya*|chavalani*|chavali|chanipovalani*|chanipovali|chachipovalani*|chanipothanu|chanipotanu|chachipothanu|chachipotanu|bathakalani ledu|batakalani ledu|brathakalani ledu|" +
  "champestadu|champesthadu|champestharu|champestaru|champestanu|champesthanu|champutadu|champuthadu|kapadandi|kaapadandi|nannu kapadu|rakshinchandi|" +
  "bhayamga undi|bhayam ga undi|balavanthamga|balavantamga|atyacharam chesadu|vedhistunnadu|vedhisthunnadu|bedhiristunnadu|bediristunnadu",
))

/**
 * Whether the message suggests that someone is in danger: abuse, sexual violence,
 * self-harm or captivity. Chat then shows where to get help, so this leans towards
 * true: a false alarm costs little, a miss may cost a lot. It never affects findPassage.
 */
export function isUrgent(question: string): boolean {
  const tokens = questionWords(question)
  if (tokens.some((_, i) => runAt(tokens, i, TELUGU_DANGER) !== undefined)) return true

  const line = lineOf(questionWords(tokens.join(" ").replaceAll(JEST, " ")))
  if (matches(line, DANGER)) return true
  // "Help", "please help me": nothing else was said.
  if (line.includes(" help ") && /^ (?:(?:help|please|pleas|me|us|i|need|now) )+$/.test(line)) return true
  if (DANGER_RULES.some(rule => holds(line, rule))) return true
  return matches(line, ABOUT_A_PERSON) && DANGER_TOPICS.some(topic => holds(line, topic))
}

// ---------------------------------------------------------------- Documents

/** The blocks between blank lines, each cut from the document as it stands. */
function sectionsOf(content: string): Array<Section> {
  return content.split("\n\n").map(text => {
    const first = text.split("\n")[0].trim()
    const heading = first.endsWith(":") ? first.toLowerCase() : ""
    const terms = stems(text)
    const counts = new Map<string, number>()
    for (const term of terms) counts.set(term, (counts.get(term) ?? 0) + 1)
    for (const term of stems(heading)) counts.set(term, (counts.get(term) ?? 0) + HEADING_WEIGHT - 1)
    return { heading, counts, length: terms.length }
  })
}

const TITLES = documents.map(document => stems(document.title))

const termsOf = (document: { title: string; content: string }): Set<string> => new Set(stems(`${document.title} ${document.content}`))

/** BM25 of every section against the terms. A repeated term counts again. */
function rank(sections: Array<Section>, terms: Array<string>): Array<number> {
  const average = sections.reduce((sum, section) => sum + section.length, 0) / sections.length
  const idf = terms.map(term => {
    const df = sections.filter(section => section.counts.has(term)).length
    return Math.log(1 + (sections.length - df + 0.5) / (df + 0.5))
  })
  return sections.map(section => terms.reduce((sum, term, i) => {
    const tf = section.counts.get(term) ?? 0
    if (tf === 0) return sum
    return sum + idf[+i] * (tf * (K1 + 1)) / (tf + K1 * (1 - B + B * section.length / average))
  }, 0))
}

function indexOfMax(values: Array<number>): number {
  let best = 0
  for (let i = 1; i < values.length; i++) if (values[+i] > values[+best]) best = i
  return best
}

/**
 * The section that answers the question. When only the topic matched, someone who
 * writes about themselves gets the section that says what to do or whom to call.
 * Otherwise it is the introduction, which defines the topic, with the section after it.
 */
function bestSection(document: Document, line: string, used: Set<string>, telugu: boolean): string {
  const sections = sectionsOf(document.content)
  // The Telugu text has the same blocks in the same order.
  const text = (from: number, to: number) => (telugu ? document.te : document.content).split("\n\n").slice(from, to).join("\n\n")
  const own = line.trim().split(" ").filter(term => !STOPWORDS.has(term) && !GENERIC.has(term) && !used.has(term))
  const wanted = INTENTS.filter(intent => matches(line, intent.any)).flatMap(intent => stems(intent.add))
  const scores = rank(sections, [...own, ...wanted])
  const best = indexOfMax(scores)
  const personal = matches(line, PERSONAL)
  if (scores[+best] > 0 && !(personal && best === 0)) return text(best, best + 1)

  if (personal) {
    for (const pattern of ACTION_HEADINGS) {
      const action = sections.findIndex(section => pattern.test(section.heading))
      if (action !== -1) return text(action, action + 1)
    }
  }
  return text(0, 2)
}

// ---------------------------------------------------------------- Search

/** The title is always the English one: articles are linked by it. */
export function findPassage(question: string, telugu = false): Passage {
  const line = lineOf(questionWords(question))
  const content = [...new Set(line.trim().split(" ").filter(term => term !== "" && !STOPWORDS.has(term)))]
  if (content.length === 0) return NOTHING

  // 1. Topic rules.
  const known = () => {
    const terms = documents.map(termsOf)
    return content.every(term => terms.some(set => set.has(term)))
  }
  const topics = TOPICS.filter(topic => holds(line, topic) && (topic.strict !== true || known()))
  const pointing = TITLES.map(title => topics.filter(topic => stems(topic.title).every(term => title.includes(term))))
  const weights = pointing.map(rules => Math.max(0, ...rules.map(topic => topic.weight)))
  const topical = indexOfMax(weights)
  if (weights[+topical] > 0) {
    const hits = pointing[+topical].flatMap(topic => topic.all.flat()).filter(phrase => line.includes(phrase))
    const used = new Set([...hits.flatMap(phrase => phrase.trim().split(" ")), ...TITLES[+topical]])
    return { found: true, title: documents[+topical].title, text: bestSection(documents[+topical], line, used, telugu) }
  }

  // 2. No topic: the documents' own words, such as "restitution of conjugal rights".
  const telling = content.filter(term => !GENERIC.has(term) && !/^\d{1,2}$/.test(term))
  const scores = documents.map(document => {
    const terms = termsOf(document)
    if (telling.filter(term => terms.has(term)).length < MIN_TERMS) return 0
    if (content.filter(term => terms.has(term)).length / content.length < MIN_COVERAGE) return 0
    return Math.max(...rank(sectionsOf(document.content), content))
  })
  const best = indexOfMax(scores)
  const second = Math.max(...scores.filter((_, i) => i !== best))
  if (scores[+best] === 0 || scores[+best] < second * MIN_LEAD) return NOTHING
  return { found: true, title: documents[+best].title, text: bestSection(documents[+best], line, new Set(), telugu) }
}
