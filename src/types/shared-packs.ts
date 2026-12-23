export interface SharedPackMember {
  uuid: string;
  name: string;
  accepted: boolean;
  owner: boolean;
}

export interface SharedPack {
  id: string;
  name: string;
  gameVersion: string;
  loader: string;
  mods: { projectId: string }[];
  members: SharedPackMember[];
  joined: boolean;
  profileId: string | null;
  otherVersion: boolean;
  localMods: number;
}

export interface SharedPackSync {
  packs: SharedPack[];
  updated: { profileId: string; name: string; changes: number }[];
}
