export type PrintCategory = 'spanduk' | 'stiker' | 'kartu' | 'kaos' | 'poster';
export type PrintEnvironment = 'indoor' | 'outdoor';
export type PrintBudget = 'hemat' | 'standar' | 'premium';

export interface PrintGuideInput {
  category: PrintCategory;
  environment: PrintEnvironment;
  budget: PrintBudget;
}

export interface PrintMaterialRecommendation {
  material: string;
  finish: string;
  waterproof: boolean;
  durability: string;
  summary: string;
  tips: string[];
  suggestedServiceId: string;
}

export const PRINT_GUIDE_CATEGORIES: ReadonlyArray<{
  id: PrintCategory;
  label: string;
  hint: string;
}> = [
  { id: 'spanduk', label: 'Spanduk & Banner', hint: 'Promosi toko, event, umbul-umbul' },
  { id: 'stiker', label: 'Stiker & Label', hint: 'Kemasan makanan, botol, segel' },
  { id: 'kartu', label: 'Kartu Nama & Flyer', hint: 'Branding, menu, undangan' },
  { id: 'kaos', label: 'Kaos & Jersey', hint: 'Seragam komunitas, event, merchandise' },
  { id: 'poster', label: 'Poster & X-Banner', hint: 'Pajangan indoor, pameran, promo' },
];

export function recommendPrintMaterial(input: PrintGuideInput): PrintMaterialRecommendation {
  const { category, environment, budget } = input;

  if (category === 'spanduk') {
    if (environment === 'outdoor' && budget === 'premium') {
      return {
        material: 'Flexi Korea 440 gsm',
        finish: 'Lipat kelim + mata ayam setiap 50 cm',
        waterproof: true,
        durability: '12–18 bulan outdoor',
        summary: 'Paling tebal, warna solid, dan tahan angin kencang serta hujan tropis.',
        tips: [
          'Tambahkan selongsong bila dipasang dengan tali atau pipa besi.',
          'Gunakan mode warna CMYK dan resolusi minimal 100 dpi pada ukuran asli.',
        ],
        suggestedServiceId: 'spanduk-flexi',
      };
    }
    if (environment === 'outdoor' || budget === 'standar') {
      return {
        material: 'Flexi China 340 gsm',
        finish: 'Lipat kelim + mata ayam standar',
        waterproof: true,
        durability: '6–12 bulan outdoor',
        summary: 'Pilihan seimbang untuk spanduk toko, event mingguan, dan baliho ukuran sedang.',
        tips: [
          'Hindari teks penting terlalu dekat tepi (beri jarak aman minimal 4 cm dari mata ayam).',
        ],
        suggestedServiceId: 'spanduk-flexi',
      };
    }
    return {
      material: 'Flexi Frontlite 280 gsm',
      finish: 'Potong rapi / mata ayam sudut',
      waterproof: true,
      durability: '3–6 bulan indoor/promo singkat',
      summary: 'Paling ekonomis untuk event 1–7 hari, bazar, atau spanduk sekali pakai.',
      tips: [
        'Cocok untuk penggunaan singkat; untuk luar ruang berangin disarankan naik ke 340 gsm.',
      ],
      suggestedServiceId: 'spanduk-flexi',
    };
  }

  if (category === 'stiker') {
    if (environment === 'outdoor' || budget === 'premium') {
      return {
        material: budget === 'premium' ? 'Vinyl Matte + Laminasi Doft' : 'Vinyl Putih Glossy',
        finish: 'Kiss-cut siap kupas (sheet A3+)',
        waterproof: true,
        durability: '12+ bulan (tahan air & minyak)',
        summary: 'Tidak sobek, aman untuk botol dingin, frozen food, dan tempelan luar ruang.',
        tips: [
          'Gunakan laminasi doft agar warna tidak silau dan lebih tahan gores.',
          'Pastikan garis potong (cut contour) berupa vektor terpisah.',
        ],
        suggestedServiceId: 'stiker-vinyl',
      };
    }
    if (budget === 'standar') {
      return {
        material: 'Vinyl Standar (Tanpa Laminasi)',
        finish: 'Kiss-cut lembaran A3+',
        waterproof: true,
        durability: '6–12 bulan indoor',
        summary: 'Tahan cipratan air dengan harga ramah untuk label skincare, cup minuman, dan kemasan.',
        tips: [
          'Bersihkan permukaan dari minyak/debu sebelum menempel agar daya rekat maksimal.',
        ],
        suggestedServiceId: 'stiker-vinyl',
      };
    }
    return {
      material: 'Stiker Chromo (Berbasis Kertas)',
      finish: 'Potong kotak / kiss-cut A3+',
      waterproof: false,
      durability: 'Indoor kering',
      summary: 'Solusi paling hemat untuk dus makanan kering, label pengiriman, dan segel kotak.',
      tips: [
        'Hindari kontak langsung dengan air atau freezer karena bahan berbasis kertas.',
      ],
      suggestedServiceId: 'stiker-vinyl',
    };
  }

  if (category === 'kartu') {
    if (budget === 'premium') {
      return {
        material: 'Art Carton 310 gsm + Laminasi Doft 2 Sisi',
        finish: 'Potong presisi / sudut membulat opsional',
        waterproof: true,
        durability: 'Tebal, kaku, anti sidik jari',
        summary: 'Memberikan kesan profesional & eksklusif untuk kartu nama eksekutif dan katalog tipis.',
        tips: [
          'Sisakan bleed 2–3 mm di setiap sisi agar hasil potong rapi tanpa tepi putih.',
        ],
        suggestedServiceId: 'kartu-nama',
      };
    }
    if (budget === 'standar') {
      return {
        material: 'Art Carton 260 gsm',
        finish: 'Cetak 1 atau 2 sisi + laminasi opsional',
        waterproof: false,
        durability: 'Standar studio',
        summary: 'Standar populer untuk kartu nama, hang tag, dan voucher promosi.',
        tips: [
          'Tambahkan laminasi doft/glossy bila kartu sering dipegang atau disimpan di dompet.',
        ],
        suggestedServiceId: 'kartu-nama',
      };
    }
    return {
      material: 'Art Paper 150 gsm',
      finish: 'Potong lurus rapi',
      waterproof: false,
      durability: 'Ringan & mudah dibagi',
      summary: 'Ekonomis untuk brosur, flyer promosi masif, dan sisipan paket belanja.',
      tips: [
        'Ideal untuk cetak jumlah banyak agar biaya per lembar sangat hemat.',
      ],
      suggestedServiceId: 'kartu-nama',
    };
  }

  if (category === 'kaos') {
    if (budget === 'premium' || environment === 'outdoor') {
      return {
        material: 'Cotton Combed 24s + Sablon DTF Premium',
        finish: 'Press suhu tinggi + curing halus',
        waterproof: true,
        durability: 'Tahan cuci berulang, warna tajam',
        summary: 'Adem dipakai di luar ruangan dengan detail warna penuh & gradasi tajam.',
        tips: [
          'Kirim file PNG transparan minimal 300 dpi agar tepi sablon bersih.',
          'Balik kaos saat menyetrika bagian sablon.',
        ],
        suggestedServiceId: 'kaos-dtf',
      };
    }
    return {
      material: 'Cotton Combed 30s + Sablon DTF Standar',
      finish: 'Press standar studio',
      waterproof: true,
      durability: 'Nyaman untuk harian & event',
      summary: 'Lebih ringan dan ekonomis untuk kaos panitia, komunitas, atau merchandise.',
      tips: [
        'Pastikan rincian ukuran (S/M/L/XL) dicek ulang sebelum masuk produksi.',
      ],
      suggestedServiceId: 'kaos-dtf',
    };
  }

  // poster
  if (environment === 'outdoor' || budget === 'premium') {
    return {
      material: 'Albatros / Luster + Laminasi Doft',
      finish: 'Stand X-Banner / Roll-Up siap pasang',
      waterproof: true,
      durability: '12+ bulan pajangan',
      summary: 'Permukaan halus tidak memantulkan lampu ruangan, tajam untuk pameran & lobby.',
      tips: [
        'Gunakan ukuran standar 60×160 cm atau 80×200 cm agar mudah dipasang di rangka.',
      ],
      suggestedServiceId: 'spanduk-flexi',
    };
  }
  return {
    material: 'Art Carton 260 gsm / Poster A3+',
    finish: 'Potong rapi siap tempel',
    waterproof: false,
    durability: 'Indoor 6–12 bulan',
    summary: 'Cepat, tajam, dan hemat untuk poster promo kafe, pengumuman, dan dekorasi dinding.',
    tips: [
      'Tambahkan frame atau laminasi agar kertas tidak melengkung di ruangan lembap.',
    ],
    suggestedServiceId: 'spanduk-flexi',
  };
}
