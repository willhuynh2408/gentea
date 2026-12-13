export type PassportProjection = {
  title: string;
  finishedLot: string;
  origins: { region: string }[];
  journey: { date: string; event: 'RECEIVED' | 'PRODUCED'; region?: string }[];
  story?: string;
  culture?: string;
  image?: { src: string; width: number; height: number; alt: string; caption: string; credit: string };
};

export type PublicPassport = PassportProjection & { publishedAt?: string; demo?: boolean };

export function publicCode(value: string) {
  const code = value.trim().toLowerCase();
  return /^[a-f0-9]{32}$/.test(code) ? code : '';
}
