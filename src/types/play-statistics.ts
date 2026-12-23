export interface ServerStay {
  server: string;
  joinedAt: number;
  leftAt: number;
}

export interface PlaySession {
  profileId: string;
  profileName: string | null;
  minecraftVersion: string | null;
  startedAt: number;
  endedAt: number;
  servers: ServerStay[];
}

export interface PlayedWorld {
  profileId: string;
  folder: string;
  name: string;
  jumps: number;
  deaths: number;
  mobKills: number;
  mined: Record<string, number>;
}

export interface PlayStatistics {
  sessions: PlaySession[];
  worlds: PlayedWorld[];
}
