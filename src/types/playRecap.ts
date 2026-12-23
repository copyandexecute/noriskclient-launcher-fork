export interface ServerPlaytime {
  server: string;
  seconds: number;
}

export interface PlayRecap {
  seconds: number;
  starts: number;
  servers: ServerPlaytime[];
  first_session_at: number | null;
}
