export interface BookItem {
  id: string;
  title: string;
  subtitle: string;
  language: string;
  languageNative: string;
  pages: number;
  price: number;
  originalPrice: number;
  fileSizeLabel: string;
  downloadUrl: string;
  downloadFilename: string;
  coverImage: string;
  previewPages: { label: string; src: string }[];
  highlights: string[];
  badge: string;
}

export const DEFAULT_BOOK_ID = 'kisan-fasal-guide';

export const NEW_PICTORIAL_BOOKS: BookItem[] = [
  {
    id: 'smart-modern-farming-en',
    title: 'Smart Modern Farming Guide',
    subtitle: 'Complete 42-Page Seed-to-Mandi Pictorial Handbook for Indian Farmers',
    language: 'English',
    languageNative: 'English Edition',
    pages: 42,
    price: 22,
    originalPrice: 499,
    fileSizeLabel: '15 MB',
    downloadUrl: '/books/01_Smart_Modern_Farming_English_42p.pdf',
    downloadFilename: '01_Smart_Modern_Farming_English_42p.pdf',
    coverImage: '/book-previews/01_Smart_Modern_Farming_English_42p_p1.png',
    previewPages: [
      { label: 'Cover (Page 1)', src: '/book-previews/01_Smart_Modern_Farming_English_42p_p1.png' },
      { label: 'Page 2', src: '/book-previews/01_Smart_Modern_Farming_English_42p_p2.png' },
      { label: 'Page 6', src: '/book-previews/01_Smart_Modern_Farming_English_42p_p6.png' },
      { label: 'Page 40', src: '/book-previews/01_Smart_Modern_Farming_English_42p_p40.png' },
    ],
    highlights: [
      'Soil Health, Quality Seed, Laser Level & Zero-Till',
      'Balanced NPK, Drip & Solar Irrigation, IPM',
      'e-NAM, FPO, Dairy, Bees & Govt Schemes',
    ],
    badge: '42 Pages • English',
  },
  {
    id: 'kheti-zameen-paani-pa',
    title: 'ਆਧੁਨਿਕ ਖੇਤੀ ਤੇ ਪਾਣੀ ਬਚਾਅ ਗਾਈਡ',
    subtitle: 'ਮਿੱਟੀ ਦੀ ਜਾਂਚ ਤੋਂ ਮੰਡੀ ਵਿਕਰੀ ਤੱਕ — 42 ਪੰਨਿਆਂ ਦੀ ਸੰਪੂਰਨ ਸਚਿੱਤਰ ਕਿਤਾਬ',
    language: 'Punjabi',
    languageNative: 'ਪੰਜਾਬੀ ਐਡੀਸ਼ਨ',
    pages: 42,
    price: 22,
    originalPrice: 499,
    fileSizeLabel: '15 MB',
    downloadUrl: '/books/02_Kheti_Zameen_Paani_Punjabi_42p.pdf',
    downloadFilename: '02_Kheti_Zameen_Paani_Punjabi_42p.pdf',
    coverImage: '/book-previews/02_Kheti_Zameen_Paani_Punjabi_42p_p1.png',
    previewPages: [
      { label: 'ਕਵਰ (ਪੰਨਾ 1)', src: '/book-previews/02_Kheti_Zameen_Paani_Punjabi_42p_p1.png' },
      { label: 'ਪੰਨਾ 2', src: '/book-previews/02_Kheti_Zameen_Paani_Punjabi_42p_p2.png' },
      { label: 'ਪੰਨਾ 6', src: '/book-previews/02_Kheti_Zameen_Paani_Punjabi_42p_p6.png' },
      { label: 'ਪੰਨਾ 40', src: '/book-previews/02_Kheti_Zameen_Paani_Punjabi_42p_p40.png' },
    ],
    highlights: [
      'ਮਿੱਟੀ ਤੇ Soil Health Card, ਚੰਗਾ ਬੀਜ ਤੇ ਬੀਜ ਸੋਧ',
      'ਝੋਨੇ ਦੀ ਸਿੱਧੀ ਬਿਜਾਈ (DSR), ਤੁਪਕਾ ਤੇ ਸੋਲਰ ਪੰਪ',
      'ਕਣਕ, ਨਰਮਾ, ਮੱਕੀ, e-NAM ਮੰਡੀ ਤੇ ਸਰਕਾਰੀ ਯੋਜਨਾਵਾਂ',
    ],
    badge: '42 ਪੰਨੇ • ਪੰਜਾਬੀ',
  },
  {
    id: 'unnat-kisan-yojana-hi',
    title: 'उन्नत किसान एवं कृषि योजना गाइड',
    subtitle: 'मिट्टी परीक्षण से प्राकृतिक खेती, अंतरवर्ती फसल और PM-KISAN / PMFBY तक संपूर्ण सचित्र मार्गदर्शिका',
    language: 'Hindi',
    languageNative: 'हिन्दी संस्करण',
    pages: 42,
    price: 22,
    originalPrice: 499,
    fileSizeLabel: '15 MB',
    downloadUrl: '/books/03_Unnat_Kisan_Yojana_Hindi_42p.pdf',
    downloadFilename: '03_Unnat_Kisan_Yojana_Hindi_42p.pdf',
    coverImage: '/book-previews/03_Unnat_Kisan_Yojana_Hindi_42p_p1.png',
    previewPages: [
      { label: 'कवर (पृष्ठ 1)', src: '/book-previews/03_Unnat_Kisan_Yojana_Hindi_42p_p1.png' },
      { label: 'पृष्ठ 2', src: '/book-previews/03_Unnat_Kisan_Yojana_Hindi_42p_p2.png' },
      { label: 'पृष्ठ 6', src: '/book-previews/03_Unnat_Kisan_Yojana_Hindi_42p_p6.png' },
      { label: 'पृष्ठ 40', src: '/book-previews/03_Unnat_Kisan_Yojana_Hindi_42p_p40.png' },
    ],
    highlights: [
      'जीवंत मिट्टी, जीवामृत, बीजामृत व वर्मीकम्पोस्ट',
      'ड्रिप, फर्टिगेशन, PM-KUSUM सौर ऊर्जा पंप',
      'किसान ड्रोन, e-NAM व AgriStack / PM-KISAN / KCC',
    ],
    badge: '42 पृष्ठ • हिन्दी',
  },
  {
    id: 'naveena-velaanmai-ta',
    title: 'நவீன வேளாண்மை & பயிர் வழிகாட்டி',
    subtitle: 'மண் பரிசோதனை முதல் உழவர் சந்தை & அரசு திட்டங்கள் வரை 42 பக்க முழு படக் கையேடு',
    language: 'Tamil',
    languageNative: 'தமிழ் பதிப்பு',
    pages: 42,
    price: 22,
    originalPrice: 499,
    fileSizeLabel: '17 MB',
    downloadUrl: '/books/04_Naveena_Velaanmai_Tamil_42p.pdf',
    downloadFilename: '04_Naveena_Velaanmai_Tamil_42p.pdf',
    coverImage: '/book-previews/04_Naveena_Velaanmai_Tamil_42p_p1.png',
    previewPages: [
      { label: 'அட்டை (பக்கம் 1)', src: '/book-previews/04_Naveena_Velaanmai_Tamil_42p_p1.png' },
      { label: 'பக்கம் 2', src: '/book-previews/04_Naveena_Velaanmai_Tamil_42p_p2.png' },
      { label: 'பக்கம் 6', src: '/book-previews/04_Naveena_Velaanmai_Tamil_42p_p6.png' },
      { label: 'பக்கம் 40', src: '/book-previews/04_Naveena_Velaanmai_Tamil_42p_p40.png' },
    ],
    highlights: [
      'மண் ஆரோக்கியம், பசுந்தாள் உரம், நெல் SRI',
      'சிறுதானியம், கரும்பு (SSI), வாழை & தென்னை',
      'சொட்டு நீர், சூரிய சக்தி பம்ப், PM-KISAN & KCC',
    ],
    badge: '42 பக்கங்கள் • தமிழ்',
  },
  {
    id: 'soil-water-agribusiness-en',
    title: 'Soil, Water & Agribusiness Atlas',
    subtitle: 'Volume 2 Pictorial Reference Atlas for Scaling Farm Income & Reducing Input Risk',
    language: 'English',
    languageNative: 'English Vol. 2 Atlas',
    pages: 42,
    price: 22,
    originalPrice: 499,
    fileSizeLabel: '16 MB',
    downloadUrl: '/books/05_Soil_Water_Agribusiness_Schemes_English_42p.pdf',
    downloadFilename: '05_Soil_Water_Agribusiness_Schemes_English_42p.pdf',
    coverImage: '/book-previews/05_Soil_Water_Agribusiness_Schemes_English_42p_p1.png',
    previewPages: [
      { label: 'Cover (Page 1)', src: '/book-previews/05_Soil_Water_Agribusiness_Schemes_English_42p_p1.png' },
      { label: 'Page 2', src: '/book-previews/05_Soil_Water_Agribusiness_Schemes_English_42p_p2.png' },
      { label: 'Page 6', src: '/book-previews/05_Soil_Water_Agribusiness_Schemes_English_42p_p6.png' },
      { label: 'Page 40', src: '/book-previews/05_Soil_Water_Agribusiness_Schemes_English_42p_p40.png' },
    ],
    highlights: [
      '17-Nutrient Leaf Symptom Atlas & pH Lockout',
      'Drip Layout, Pond Sizing & Solar Pump HP Curve',
      'Mini Dal Mill, Ghani, FPO, AIF & e-NWR Finance',
    ],
    badge: '42 Pages • Vol. 2 Atlas',
  },
];

export const DEFAULT_BOOK: BookItem = {
  id: DEFAULT_BOOK_ID,
  title: 'ਕਿਸਾਨ ਦੀ ਫਸਲ ਗਾਈਡ (40 ਪੰਨੇ ਸੰਪੂਰਨ ਕਿਤਾਬ)',
  subtitle: 'ਵੱਧ ਝਾੜ • ਘੱਟ ਖਰਚਾ • ਸਿਹਤਮੰਦ ਫਸਲ — ਬੀਜ ਤੋਂ ਮੰਡੀ ਤੱਕ ਸੰਪੂਰਨ ਹੈਂਡਬੁੱਕ',
  language: 'Punjabi',
  languageNative: 'ਪੰਜਾਬੀ ਮਾਸਟਰ ਗਾਈਡ',
  pages: 40,
  price: 22,
  originalPrice: 499,
  fileSizeLabel: '53 MB',
  downloadUrl: '/book/Kisan_Di_Fasal_Guide_Pages_1-40.pdf',
  downloadFilename: 'ਕਿਸਾਨ_ਦੀ_ਫਸਲ_ਗਾਈਡ_Kisan_Di_Fasal_Guide.pdf',
  coverImage: '/images/book_cover.jpg',
  previewPages: [
    { label: 'Cover', src: '/previews/page_01.jpg' },
    { label: 'Page 2', src: '/previews/page_02.jpg' },
  ],
  highlights: [],
  badge: '40 ਪੰਨੇ • ਪੰਜਾਬੀ',
};

export const ALL_BOOKS: BookItem[] = [DEFAULT_BOOK, ...NEW_PICTORIAL_BOOKS];

export function getBookById(bookId?: string | null): BookItem {
  if (!bookId) return DEFAULT_BOOK;
  return ALL_BOOKS.find((b) => b.id === bookId) || DEFAULT_BOOK;
}
