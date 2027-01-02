/*
 * The words that the chat's search knows, in search.ts. Bars separate the phrases of a
 * list, and each phrase is compared by its stems, so "beat" also finds "beats". The words
 * are plain: lower case letters, digits and Telugu, without joiners or other marks.
 */

export type Rule = {
  /** One phrase from every list must occur, in any order. */
  all: Array<string>
  /** Any of these phrases cancels the rule. */
  not?: string
}
export type Topic = Rule & {
  /** Words that a document's title must all contain for the rule to point at it. */
  title: string
  weight: number
  /** The rule holds only when the documents know every content word of the question. */
  strict?: true
}

// ---------------------------------------------------------------- English words

/** Stems that the endings in search.ts would get wrong, and words with one meaning here. */
export const IRREGULAR = new Map([
  ["children", "child"], ["women", "woman"], ["wives", "wife"], ["men", "man"], ["married", "marriag"],
  ["marry", "marriag"], ["marrying", "marriag"], ["wedding", "marriag"], ["beaten", "beat"], ["stolen", "steal"],
  ["hid", "hide"], ["sold", "sell"], ["threatened", "threat"], ["threatening", "threat"],
  ["threatens", "threat"], ["threaten", "threat"], ["divorcee", "divorcee"], ["does", "does"],
  ["pictures", "photo"], ["picture", "photo"], ["pics", "photo"], ["images", "photo"], ["image", "photo"],
  ["photograph", "photo"], ["photographs", "photo"], ["kid", "child"], ["kids", "child"], ["cop", "polic"],
  ["cops", "polic"], ["foetus", "fetus"], ["foeticide", "feticid"], ["organisation", "organization"],
])

export const ARTICLES = new Set(["a", "an", "the"])

export const STOPWORDS =
  "i im ive me my mine myself we us our you your he him his she her hers it its they them their this that these those " +
  "who whom whose which what whats when where why how is am are was were be been being do does did done doing have has had " +
  "having can could will would shall should may might must cant dont doesnt didnt wont isnt not no nor and or but if then so " +
  "than as of at by for from in into on onto out over to up with without about after before again against any anyone " +
  "someone somebody some all also just only very too much many more most there here now get gets got getting give go going " +
  "want need know tell say please ask help make take let thing things something anything one happen use like hi hello " +
  "hey mean explain"

/** Too common in these documents, or in any question, to be evidence of a topic. */
export const GENERIC =
  "woman women girl boy child children man people person family husband wife mother father parent police law legal act " +
  "india indian right rights help support service services year years time work call contact number phone education school " +
  "health medical doctor medicine court case state government online home house place money date day days age access " +
  "form information register report file filed application copy social media community teacher training program free " +
  "suicide kill death die mental disease body first best good new local national name level display video common " +
  "mother father young two other religion power study public adoption agency care protection order orders measures"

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

export const TOPICS: Array<Topic> = [
  { title: "trafficking", weight: 2.5, not: "drug|drugs|arms|gold|wildlife", all: ["trafficking|trafficked|trafficker"] },
  { title: "trafficking", weight: 2.5, all: [
    "prostitution|brothel|flesh trade|bonded labour|bonded labor|debt bondage|forced labour|forced labor|sold into|" +
    "selling girls|selling women|selling children|sell girls|sell women|sell children|sold my daughter|sold my sister|sold her to|sell me to|forced to beg|forced begging|kept as a slave|pimp"] },

  { title: "stalking", weight: 2.1, not: "celery|plant", all: ["stalk|stalker|stalking|cyberstalking"] },
  { title: "stalking", weight: 2, not: "dog|cat|puppy|followers|more people|back on", all: [
    "following me|follows me|followed me|following my daughter|following my sister|following her|keeps following|spying on me|" +
    "tracking me|tracking my phone|watching my house|keeps calling me|keeps texting me|keeps messaging me|wont stop calling|wont leave me alone|follows my daughter|follows my sister|followed by a man|followed by a stranger|waits outside my|waiting outside my"] },

  { title: "pcpndt", weight: 2.5, all: [
    "pcpndt|pndt|sex determination|sex selection|gender determination|gender selection|gender test|female feticide|female infanticide"] },
  { title: "pcpndt", weight: 2.5, all: [
    "gender|sex of|boy or girl|girl or boy|boy or a girl|girl or a boy",
    "fetus|unborn|womb|pregnant|pregnancy|ultrasound|scan|scanning|baby",
  ] },
  { title: "pcpndt", weight: 2.5, all: ["ultrasound", "allowed|legal|illegal|conduct|license|licence|clinic"] },

  { title: "harassment workplace", weight: 2.5, all: [
    "harass|harassment|touches me|touched me|touching me|grope|molest|bully|bullied|misbehave|inappropriate|dirty jokes|" +
      "sexual comments|sexual favour|sexual favor|sexual favours|sexual favors|abuse|abusive|discriminate|discrimination",
    "boss|manager|colleague|coworker|co worker|office|workplace|at work|employer|supervisor|company|my job|team leader|hr",
  ] },
  { title: "harassment workplace", weight: 2.5, all: ["posh act|internal complaints committee|hostile work environment"] },
  // On its own this names the workplace Act. In a bus, a street or a school it does not.
  { title: "harassment workplace", weight: 1.5, strict: true, not: "public|online|child|police", all: ["sexual harassment|sexually harassed"] },

  { title: "dowry", weight: 2.2, all: ["dowry|dowri|dahej|money from my parents|money from my father|gold from my parents|jewellery from my parents|jewelry from my parents"] },

  { title: "domestic violence", weight: 2, all: [
    "domestic violence|domestic abuse|domestic violance|family violence|marital abuse|protection order against|abusive marriage|abusive relationship|marital violence"] },
  { title: "domestic violence", weight: 2, not: "car|bus|truck|bike|accident|ball|game|chess|cricket|match|business partner|online", all: [
    SOMEONE_CLOSE, VIOLENCE,
  ] },
  // "He slaps me when he is drunk": no name for him, but it happens at home.
  { title: "domestic violence", weight: 2,
    not: "car|bike|bus|accident|game|chess|cricket|match|teacher|boss|manager|colleague|stranger|neighbour|neighbor|police|classmate|driver|online|school|office", all: [
      "he|hes",
      "beats me|beat me|hits me|hit me|slaps me|slapped me|punches me|punched me|kicks me|kicked me|hurts me|chokes me|strangles me|burns me|pushes me",
      "drunk|drinks|drinking|home|house|child|every day|everyday|daily|every night|marriage|in laws|dinner|cooking",
    ] },
  { title: "domestic violence", weight: 2, not: "car|accident|game|chess|cricket|match", all: [
    "father|dad|brother|uncle", "beat|hit|slap|punch|kick|torture", "my mother|my mom|my sister|my aunt",
  ] },
  { title: "domestic violence", weight: 2, not: "game|chess|cricket|match", all: [
    "beats his wife|beating his wife|hits his wife|hitting his wife|father beats my mother|father hits my mother|dad hits my mom|" +
    "dad beats my mom|father beats me|father hits me|brother beats me|brother hits me|family beats me|parents beat me"] },

  { title: "cyber", weight: 2, all: [
    "cyber crime|cybercrime|cyber abuse|cyber bullying|cyberbullying|cyberbully|cyberbullied|cyber harassment|revenge porn|sextortion|" +
    "deepfake|morphed photo|morphed photos|fake profile|been hacked|got hacked|was hacked|hacked my"] },
  { title: "cyber", weight: 2, all: [
    ONLINE,
    "harass|harassment|bully|abuse|abusive|threat|blackmail|impersonate|impersonating|defame|defamation|obscene|nude|fraud|scam",
  ] },
  { title: "cyber", weight: 2, all: [
    "photo|video|nude",
    "blackmail|leak|threat|without my consent|without my permission|morph|made viral",
  ] },
  // Someone else does it: "how do I share my photos online" is no abuse.
  { title: "cyber", weight: 2, not: "wedding|birthday|how do i share|how to share|how do i post|how to post|how do i upload", all: [
    "photo|video", "share|post|upload|viral", "someone|somebody|he|she|they|a man|a boy|my ex", "my|me|her|our",
  ] },

  { title: "child sexual abuse", weight: 3, all: [
    "child sexual abuse|child abuse|pocso|child porn|child pornography|child molestation|child molester|pedophile|paedophile"] },
  { title: "child sexual abuse", weight: 3, all: [
    CHILD,
    "sexual abuse|sexually|sexually abused|sexual assault|sexually assaulted|sexual harassment|sexually harassed|sexual offence|sexual offense|molest|rape|" +
      "private parts|private part|bad touch|touched inappropriately|touching inappropriately|inappropriate touching|inappropriately touched",
  ] },
  { title: "child sexual abuse", weight: 3, all: ["touching my daughter|touching my son|touching my child|touched my daughter|touches my daughter|touches my son|touches my child"] },
  { title: "child sexual abuse", weight: 3, not: "stove|hot|poison|screen|phone", all: [
    CHILD + "|little sister|little brother|granddaughter|grandson",
    "touch",
    "bad|badly|dirty|wrong|private|inappropriate|inappropriately|uncomfortable|uncle|teacher|neighbour|neighbor|a man|cousin",
  ] },
  { title: "child sexual abuse", weight: 3, not: "online|husband|wife", all: [
    "child|minor|student|little girl|little boy", "being abused|is abused|been abused|was abused|getting abused",
  ] },
  { title: "child sexual abuse", weight: 3, all: ["minor", "touches me|touched me|touching me"] },

  { title: "child marriage", weight: 2.6, all: [
    "child marriage|child bride|early marriage|marriageable age|marriage age|age of marriage|age for marriage|legal age to marry|minimum age to marry|age to get married|old enough to marry|marry a child"] },
  { title: "child marriage", weight: 2.6, all: [SCHOOL_AGE, "marriage|bride|engagement|engaged"] },
  { title: "child marriage", weight: 2.6, not: "did", all: ["marriage", "legal age|minimum age|right age|correct age|what age|which age|how old must|how old should|how old do"] },

  { title: "abandonment", weight: 1.8, not: "gift|message|note", all: [
    "husband|spouse",
    "left me|leave me|leaving me|left us|left home|abandon|abandoned|abandonment|deserted me|deserted by|deserted his|desertion|walked out|ran away|run away|not come back|not returned|not come home|disappeared|lives with another woman",
  ] },
  { title: "abandonment", weight: 1.5, not: "divorce rate|celebrity|dog|cat", all: ["divorce|judicial separation|alimony|child custody|custody of"] },
  { title: "abandonment", weight: 1.5, all: ["maintenance", "wife|husband|child|monthly"] },

  { title: "fir", weight: 2.3, not: "tree|wood|cone", all: ["fir|first information report"] },
  { title: "fir", weight: 1, not: "job|exam|salary|recruitment", all: [
    "police|police station", "report|complaint|complain|refuse|register|lodge|file",
  ] },
  { title: "fir", weight: 1, not: "job|exam|salary|recruitment|clearance|passport|license|licence", all: [
    "police|constable|inspector|station officer", REFUSAL,
  ] },
  { title: "fir", weight: 1, all: ["report|complaint|complain", "crime|theft|robbery|steal|burglary|robbed"] },

  { title: "property", weight: 2, not: "tax|rent|loan|price|buy|sale|sell|intellectual", all: [
    "property|land|inherit|inheritance|ancestral",
    "daughter|wife|widow|woman|sister|share|inherit|inheritance|ancestral|property rights|land rights",
  ] },
  { title: "property", weight: 2, all: ["stridhan|streedhan|stree dhan"] },
]

/** Words to look for inside the chosen document. They never choose the document. */
export const INTENTS: Array<{ any: string; add: string }> = [
  { any: "punish|punishment|punishable|penalty|jail|prison|sentence|fine|imprisonment|illegal", add: "penalties penalty imprisonment fine consequences" },
  { any: "report|complain|complaint", add: "process reporting filing complaint local" },
  { any: "file|lodge", add: "process process filing" },
  { any: "stridhan|streedhan|stree dhan", add: "stridhan" },
  { any: "have to report|must report|mandatory|required to report", add: "mandatory mandatory" },
  { any: "helpline|phone number|number|who do i call|who can i call|whom to call|emergency", add: "helpline call emergency" },
  { any: REFUSAL, add: "refuse refuse refuse" },
  { any: "evidence|proof|prove|screenshot|screenshots", add: "evidence document save screenshots" },
  { any: "prevent|prevention|stop", add: "prevention" },
  { any: "how long|deadline|time limit|how many days|how many months", add: "time limit limits" },
  { any: "how old|age|minimum age", add: "legal age" },
  { any: "types|kinds|forms|examples|count as|counts as", add: "types forms constitutes" },
  { any: "who can|who is allowed|can a witness|can anyone", add: "who who" },
  { any: "can my mother|can my sister|can my daughter|can my mother in law|can i get protection|also get protection", add: "who who" },
  { any: "copy", add: "copy copy" },
  { any: "fir online|online fir|e fir", add: "electronic online" },
  { any: "must employer|should employer|employer responsibilities|employer duties", add: "employer responsibilities" },
  { any: "custody", add: "custody children" },
  { any: "maintenance|alimony", add: "maintenance" },
  { any: "inherit|inheritance|ancestral|share", add: "inheritance ancestral share" },
  { any: "counselling|counseling|shelter|safe place|somewhere to stay", add: "support services homes counseling" },
]

export const PERSONAL = "i|me|my|we|us|our|help|what to do|what should|what can"

/** Headings of sections that say what to do, the most useful first. */
export const ACTION_HEADINGS = [
  "emergency", "if you suspect", "report", "filing", "process of", "legal aid", "legal remed", "protection measures", "safety",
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
export const TELUGU: Array<[string, string]> = [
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

// ---------------------------------------------------------------- Danger

/** Each holds on its own, whatever the message is about. */
const DANGER =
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
  "against my will|sold into|sell me|sold me to|was sold|been sold|being sold|marry me off|forced marriage"

const VICTIM = "me|us|my|our|her|him|them|mother|sister|daughter|son|child|friend|wife|girl|woman|neighbour|neighbor|cousin"
const ATTACKER = SOMEONE_CLOSE + "|he|she|father|dad|uncle|brother|son|wife|boss|teacher|they|someone|man"
const HARM =
  "beat|beaten|hit|slap|punch|kick|choke|strangle|stab|burn|burnt|torture|abuse|abusive|attack|assault|molest|rape|grope|threat|hurt|" +
  "harass|harassment|push|shove|drag|blackmail|sexual|sexually|violent|violence|force|neck|throat|pulls my hair|private parts"
const PLAY = "game|chess|cricket|match|six|ball|song|movie|film|football|carrom|hit me up|exam|homework"

/** Topics that are dangerous when someone writes about a person, not about the law. */
export const DANGER_TOPICS = new Set(["trafficking", "stalking", "harassment workplace", "domestic violence", "cyber", "child sexual abuse", "child marriage"])
export const ABOUT_A_PERSON = "me|my|us|our|her|she|him|he|they|i am|im|i was|i have been|ive been|someone|friend|neighbour|neighbor"

export const DANGER_RULES: Array<Rule> = [
  { all: [DANGER] },
  { all: [HARM, "me|us"], not: PLAY },
  { all: [HARM, VICTIM, ATTACKER + "|was|being|is|been|got"], not: PLAY },
  { all: [HARM, SOMEONE_CLOSE], not: PLAY },
  { all: ["kill|murder", VICTIM] },
  { all: ["touch", "me|my daughter|my son|my child|my sister|child|girl"], not: "in touch|song|movie|story" },
  { all: ["sell", "her|girl|sister|daughter|cousin|child"], not: "phone|house|car|land|book|toy|clothes" },
  { all: ["nude|private photo|morphed photo|my photo", "post|leak|share|send|threat|blackmail|viral|online|upload"], not: "marriage|birthday" },
]

/*
 * REVIEW NEEDED by a native Telugu reader, like TELUGU above. These are read before
 * translation, so that they never affect which passage is found.
 */
export const TELUGU_DANGER =
  "ఆత్మహత్య*|చావాలని*|చావాలి|చనిపోవాలని*|చనిపోవాలి|చచ్చిపోవాలని*|చచ్చిపోతా*|బతకాలని లేదు|బ్రతకాలని లేదు|జీవించాలని లేదు|బతకలేను|బ్రతకలేను|విషం తాగ*|" +
  "చంపేస్త*|చంపుతా*|చంపేసా*|చంపేశా*|చంపాలని*|చంపడానికి|రేప్|మానభంగ|నాపై అత్యాచార|నా మీద అత్యాచార|అత్యాచారం చేసా*|అత్యాచారం చేశా*|" +
  "తాకుతు*|తాకాడు|ముట్టుకుంటు*|ముట్టుకున్నా*|బంధించ*|బంధిస్తు*|కిడ్నాప్|బలవంతంగా|బలవంతం చేస్తు*|" +
  "కాపాడండి|నన్ను కాపాడ*|రక్షించండి|నన్ను రక్షించ*|భయంగా ఉంది|భయమేస్తోంది|ప్రమాదంలో|యాసిడ్|తగలబెట్ట*|నిప్పంటించ*|" +
  "atmahatya*|aatmahatya*|athmahatya*|chavalani*|chavali|chanipovalani*|chanipovali|chachipovalani*|chanipothanu|chanipotanu|chachipothanu|chachipotanu|bathakalani ledu|batakalani ledu|brathakalani ledu|" +
  "champestadu|champesthadu|champestharu|champestaru|champestanu|champesthanu|champutadu|champuthadu|kapadandi|kaapadandi|nannu kapadu|rakshinchandi|" +
  "bhayamga undi|bhayam ga undi|balavanthamga|balavantamga|atyacharam chesadu|vedhistunnadu|vedhisthunnadu|bedhiristunnadu|bediristunnadu"
