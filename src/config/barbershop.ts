export interface ServiceItem {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  price: number | null;
  category: "barber" | "tattoo";
}

export interface ProfessionalItem {
  value: string;
  label: string;
  category: "barber" | "tattoo";
}

export interface ReviewItem {
  authorName: string;
  rating: number;
  text: string;
  relativeTime?: string | null;
  publishDate?: string | null;
}

export const BARBERSHOP = {
  name: "Mano Barbershop",
  displayName: "Mano Barber Shop",
  since: "Desde 2018",
  city: "Esteio, RS",
  slogan: "Onde estilo e amizade se encontram.",
  eyebrow: "Estilo • Confiança • Respeito",
  siteUrl: "https://mano-barbershop-seven.vercel.app",
  addressShort: "Rua Caxias, 54 · Centro",
  addressFull: "Rua Caxias, 54 — Centro, Esteio – RS, CEP 93260-050",
  whatsappNumber: "5551985353015",
  whatsappDisplay: "(51) 98535-3015",
  whatsappDisplayFull: "+55 51 98535-3015",
  whatsappUrl: "https://wa.me/5551985353015",
  instagramHandle: "@manobarber_oficial",
  instagramUrl: "https://www.instagram.com/manobarber_oficial?cnvx=N3N4cDhud3hzbnQx",
  googleMapsUrl: "https://maps.app.goo.gl/rQvK6eYVbVnEfx7bA?g_st=ac",
  googleMapsEmbedUrl:
    "https://www.google.com/maps?q=Mano+Barbershop,+Rua+Caxias,+54+-+Centro,+Esteio+-+RS,+93260-050&output=embed",
  wazeUrl: "https://waze.com/ul?q=Rua%20Caxias%2C%2054%2C%20Centro%2C%20Esteio%20-%20RS&navigate=yes",
  timezone: "America/Sao_Paulo",
  rating: 5.0,
  reviewCount: 350,
  timeSlots: [
    "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
    "12:00", "12:30", "13:00", "13:30", "14:00", "14:30",
    "15:00", "15:30", "16:00", "16:30", "17:00", "17:30",
    "18:00", "18:30", "19:00", "19:30", "20:00", "20:30"
  ]
} as const;

export const PROFESSIONALS: ProfessionalItem[] = [
  { value: "Ederson Mirapalhete (Mano)", label: "Ederson Mirapalhete (Mano) — Barbeiro", category: "barber" },
  { value: "Handerson", label: "Handerson — Barbeiro", category: "barber" },
  { value: "Luis Rosales", label: "Luis Rosales — Barbeiro", category: "barber" },
  { value: "Sem preferência", label: "Sem preferência — Barbearia", category: "barber" },
  { value: "Fernando Martins (Tatuador)", label: "Fernando Martins — Tatuador", category: "tattoo" }
];

export const SERVICES: ServiceItem[] = [
  { id: "corte-masculino", name: "Corte Masculino", description: "Corte tradicional ou degradê com acabamento na navalha.", durationMinutes: 40, price: null, category: "barber" },
  { id: "barba-completa", name: "Barba Completa na Navalha", description: "Modelagem, toalha quente e acabamento na navalha.", durationMinutes: 30, price: null, category: "barber" },
  { id: "combo-corte-barba", name: "Combo Corte + Barba", description: "Corte masculino completo + barba na navalha.", durationMinutes: 60, price: null, category: "barber" },
  { id: "corte-infantil", name: "Corte Infantil", description: "Atendimento paciente e cuidadoso para crianças.", durationMinutes: 30, price: null, category: "barber" },
  { id: "pezinho-sobrancelha", name: "Pezinho & Sobrancelha", description: "Acabamento de contorno e design de sobrancelha na navalha.", durationMinutes: 20, price: null, category: "barber" },
  { id: "pigmentacao-luzes", name: "Pigmentação / Luzes", description: "Realce de contornos ou luzes sob medida.", durationMinutes: 60, price: null, category: "barber" },
  { id: "tatuagem-orcamento", name: "Tatuagem — Orçamento / Avaliação", description: "Conversa e orçamento no estúdio parceiro com o tatuador Fernando Martins.", durationMinutes: 30, price: null, category: "tattoo" },
  { id: "tatuagem-sessao", name: "Tatuagem — Sessão", description: "Agendamento de sessão de tatuagem com o tatuador Fernando Martins.", durationMinutes: 60, price: null, category: "tattoo" }
];

export const SPACE_HIGHLIGHTS = [
  {
    image: "/assets/interior.jpg",
    alt: "Interior da Mano Barbershop com cadeiras vintage e espelhos de madeira",
    title: "Ambiente Climatizado & Familiar",
    description: "Conforto em todas as estações com atendimento acolhedor para todas as idades."
  },
  {
    image: "/assets/espera.jpg",
    alt: "Área de espera da Mano Barbershop com sofá Chesterfield, poltronas e espaço para café",
    title: "Área de Espera, Café & Música Boa",
    description: "Sente-se confortável, tome um café e curta uma música boa enquanto aguarda seu atendimento."
  },
  {
    image: "/assets/bar.jpg",
    alt: "Bar e espaço de convivência na Mano Barbershop",
    title: "Bar & Bebidas Geladas",
    description: "Bebidas sempre geladas disponíveis no local para acompanhar seu atendimento."
  },
  {
    image: "/assets/tattoo.jpg",
    alt: "Barbearia e estúdio de tattoo parceiro com Fernando Martins no mesmo lugar",
    title: "Estúdio de Tattoo — Fernando Martins",
    description: "Estúdio de tatuagem parceiro no espaço com o tatuador Fernando Martins, além de entrada e banheiro acessíveis para cadeirantes."
  }
];

export const FALLBACK_INSTAGRAM_POSTS = [
  { image: "/assets/insta-1.jpg", alt: "Cadeiras vintage e tapete oficial Mano Barber Shop" },
  { image: "/assets/insta-2.jpg", alt: "Comece a semana com estilo — Mano Barber Shop" },
  { image: "/assets/insta-3.jpg", alt: "Alinhamento de barba na navalha na Mano Barber Shop" },
  { image: "/assets/insta-4.jpg", alt: "Barbearia e estúdio de tatuagem parceiro na Mano Barber Shop" }
];

export const VERIFIED_GOOGLE_REVIEWS: ReviewItem[] = [
  {
    authorName: "Douglas Bloedow",
    rating: 5,
    text: "Melhor barbearia da região! Profissional extremamente competente, pontual e detalhista. Sou cliente fiel e recomendo muito."
  },
  {
    authorName: "Alan Brock",
    rating: 5,
    text: "Fantástico! Lugar top! Ambiente agradável e descontraído, se você procura um lugar para ser muito bem atendido e dar boas risadas, é aqui!"
  },
  {
    authorName: "Maico Macedo Oliveira",
    rating: 5,
    text: "Excelente atendimento, ambiente de primeira na região, super recomendo."
  },
  {
    authorName: "Eduardo Albuquerque Moreira",
    rating: 5,
    text: "Eu sou suspeito pra falar dessa barbearia, corto na mano Barber ha 08 anos, e não me arrependo, excelente atendimento, todos os barbeiros, fazem um corte de qualidade, e atendimento top, sempre oferecendo o melhor para o cliente, sem mais."
  },
  {
    authorName: "andrigo fank",
    rating: 5,
    text: "Sensacional!! Atendimento Top! Ambiente diferenciado!! Mais de 8 anos cortando com o Ederson!! Top demais!! Pode ir sem medo que será muito bem atendido!"
  },
  {
    authorName: "Fabrício Evaldt",
    rating: 5,
    text: "Excelente atendimento! 👏💈 Profissionais atenciosos, ambiente organizado e corte de qualidade. Dá pra ver o cuidado e a dedicação em cada detalhe. Recomendo a Mano Barber para quem procura um ótimo atendimento e sai satisfeito com o resultado. Sucesso, manos! 🔥✂️"
  },
  {
    authorName: "Fábio",
    rating: 5,
    text: "Experiência simplesmente fantástica na Mano Barber! Desde a chegada até o final do atendimento, tudo é diferenciado. Ambiente impecável, atendimento excepcional e uma equipe que demonstra muito profissionalismo, atenção e cuidado em cada detalhe. Recomendo ! 👏💈"
  },
  {
    authorName: "kevin Alves dona",
    rating: 5,
    text: "Ótima barbearia! Atendimento muito bom, ambiente agradável e os profissionais são muito caprichosos. O corte ficou exatamente do jeito que eu queria, com bastante atenção aos detalhes. Com certeza vou voltar e recomendo para quem procura um bom lugar para cortar o cabelo em Esteio."
  },
  {
    authorName: "Thomas Ericssom",
    rating: 5,
    text: "Excelente barbearia! Ambiente agradável, atendimento de qualidade e profissionais muito competentes. Gosto muito daqui, sempre sou bem atendido e saio satisfeito com o resultado."
  }
];
