export type Group = "Recent" | "Pages" | "Patients" | "Doctors" | "Clinics";

export type PaletteOption = {
  key: string;
  group: Group;
  label: string;
  detail?: string;
  href: string;
};

export type PaletteRecent = {
  href: string;
  label: string;
};

export type PaletteEntity = {
  id: string;
  name: string;
  detail?: string;
};

export type PaletteRemoteResults = {
  patients: PaletteEntity[];
  doctors: PaletteEntity[];
  clinics: PaletteEntity[];
};

export type PaletteSearchResult = {
  results: PaletteRemoteResults;
  loading: boolean;
  searching: boolean;
};
