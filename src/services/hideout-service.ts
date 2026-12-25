import { invoke } from "@tauri-apps/api/core";
import type { FirstMessage } from "../features/hideout/protocol";

const DEV_NAME: string | undefined = import.meta.env.DEV ? import.meta.env.VITE_HIDEOUT_NAME : undefined;

const DEV_SERVER: string | undefined = import.meta.env.VITE_HIDEOUT_URL;

export const getHideoutServer = async (): Promise<string> => DEV_SERVER ?? invoke("get_hideout_server");

export const getHideoutTicket = (): Promise<string> => invoke("get_hideout_ticket");

export async function helloAs(language: string, visit: string | null): Promise<FirstMessage> {
  if (DEV_NAME) return { type: "hello", name: DEV_NAME, language, visit };
  return { type: "hello", ticket: await getHideoutTicket(), language, visit };
}
