export interface ClientReleaseFeature {
  id: string;
  title: string;
  text: string;
  media: string | null;
}

export interface ClientRelease {
  version: string;
  date: string;
  title: string;
  intro: string;
  cover: string | null;
  features: ClientReleaseFeature[];
}
