export type PassportProjection = {
  title: string;
  finishedLot?: string;
  teaType?: string;
  origins: { region: string }[];
  journey: { date: string; event: 'RECEIVED' | 'PRODUCED'; region?: string }[];
  storyTitle?: string;
  story?: string;
  culture?: string;
  image?: { src: string; width: number; height: number; alt: string; caption: string; credit: string };
  brand?: { name: string; description?: string; website?: string };
};

export type PublicPassport = PassportProjection & { publishedAt?: string; demo?: boolean };

export function publicCode(value: string) {
  const code = value.trim().toLowerCase();
  return /^[a-f0-9]{32}$/.test(code) ? code : '';
}

export function httpsUrl(value: string) {
  if (!/^https:\/\//i.test(value) || /[\s\\]/.test(value)) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function passportOrigin(value: string) {
  const url = httpsUrl(value);
  if (!url) return '';
  const { origin, pathname, search, hash } = new URL(url);
  return pathname === '/' && !search && !hash ? origin : '';
}
